import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { PrismaClient, IdentityType, UserRole, UserStatus, EmployerType } from '@prisma/client';
import * as argon2 from 'argon2';

function normalizeCnic(value: string): string {
  return value.replace(/[\s-]/g, '');
}

async function seedMarketplaceUsers(): Promise<void> {
  const password = process.env.ADMIN_PASSWORD;
  const configuredCnic = process.env.ADMIN_CNIC ? normalizeCnic(process.env.ADMIN_CNIC) : '';
  if (configuredCnic && !/^\d{13}$/.test(configuredCnic)) {
    console.error('ADMIN_CNIC must contain exactly 13 digits. No accounts were created.');
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();
  try {
    const admins = await prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(configuredCnic ? { cnic: configuredCnic } : { cnic: { not: null } }),
        roleAssignments: { some: { role: { code: UserRole.ADMIN } } },
      },
      select: {
        cnic: true,
        displayName: true,
        identities: { where: { identityType: IdentityType.CNIC }, select: { passwordHash: true }, take: 1 },
      },
      take: 2,
    });
    if (admins.length !== 1 || !admins[0].cnic || !/^\d{13}$/.test(admins[0].cnic)) {
      console.error('Could not identify exactly one administrator with a valid CNIC. Set ADMIN_CNIC to select the existing admin account. No accounts were created.');
      process.exitCode = 1;
      return;
    }
    const baseCnic = admins[0].cnic;
    const adminName = process.env.ADMIN_NAME?.trim() || admins[0].displayName || 'LabourLens Administrator';
    const existingPasswordHash = admins[0].identities[0]?.passwordHash;
    if (!password && !existingPasswordHash) {
      console.error('The existing administrator has no CNIC password hash. Set ADMIN_PASSWORD to seed accounts.');
      process.exitCode = 1;
      return;
    }

    const accounts = [
      { role: UserRole.EMPLOYER, cnic: `${baseCnic.slice(0, 12)}8`, name: process.env.SEED_EMPLOYER_NAME?.trim() || `${adminName} Employer` },
      { role: UserRole.WORKER, cnic: `${baseCnic.slice(0, 12)}9`, name: process.env.SEED_WORKER_NAME?.trim() || `${adminName} Worker` },
      { role: UserRole.MODERATOR, cnic: `${baseCnic.slice(0, 12)}6`, name: process.env.SEED_MODERATOR_NAME?.trim() || `${adminName} Moderator` },
    ];
    if (accounts.some((account) => !account.name || account.name.length > 120)) {
      console.error('Seed account names must contain between 1 and 120 characters. No accounts were created.');
      process.exitCode = 1;
      return;
    }

    const accountsToCreate = [];
    for (const account of accounts) {
      const existingUser = await prisma.user.findUnique({ where: { cnic: account.cnic }, select: { id: true } });
      const existingIdentity = await prisma.userIdentity.findUnique({ where: { normalizedValue: account.cnic }, select: { id: true } });
      if (existingUser || existingIdentity) {
        console.log(`Skipped existing or occupied ${account.role.toLowerCase()} account without changing it.`);
        continue;
      }
      accountsToCreate.push(account);
    }
    if (accountsToCreate.length === 0) {
      console.log('No new accounts needed; existing records were left unchanged.');
      return;
    }

    const roleRecords = new Map<UserRole, string>();
    for (const account of accountsToCreate) {
      const roleName = account.role === UserRole.EMPLOYER ? 'Employer' : account.role === UserRole.WORKER ? 'Worker' : 'Trust & Safety Moderator';
      const role = await prisma.role.upsert({
        where: { code: account.role },
        update: {},
        create: {
          code: account.role,
          name: roleName,
          description: account.role === UserRole.EMPLOYER ? 'Marketplace employer account' : account.role === UserRole.WORKER ? 'Marketplace worker account' : 'Trust and safety moderation account',
        },
      });
      roleRecords.set(account.role, role.id);
    }

    await prisma.$transaction(async (tx) => {
      for (const account of accountsToCreate) {
        const passwordHash = password
          ? await argon2.hash(password, {
              type: argon2.argon2id,
              memoryCost: 65536,
              timeCost: 3,
              parallelism: 4,
            })
          : existingPasswordHash!;

        const user = await tx.user.create({
          data: {
            cnic: account.cnic,
            displayName: account.name,
            status: UserStatus.ACTIVE,
            preferredLocale: 'ur-PK',
          },
        });
        await tx.userIdentity.create({
          data: {
            userId: user.id,
            identityType: IdentityType.CNIC,
            normalizedValue: account.cnic,
            passwordHash,
            isPrimary: true,
          },
        });
        const roleId = roleRecords.get(account.role);
        if (!roleId) throw new Error('Seed role was not prepared.');
        await tx.userRoleAssignment.create({ data: { userId: user.id, roleId } });

        if (account.role === UserRole.EMPLOYER) {
          await tx.employerProfile.create({
            data: { userId: user.id, displayName: account.name, employerType: EmployerType.INDIVIDUAL_HOUSEHOLD },
          });
        } else if (account.role === UserRole.WORKER) {
          await tx.workerProfile.create({ data: { userId: user.id, displayName: account.name } });
        }
      }
    });

    console.log('Missing test accounts were created. They use the existing administrator password; profile evidence remains unverified.');
  } catch (error: unknown) {
    const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : 'UNKNOWN';
    const errorType = error instanceof Error ? error.name : 'UnknownError';
    console.error(`Marketplace account seeding failed (${errorType}, code: ${code}). No CNIC or password details were logged.`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void seedMarketplaceUsers();
