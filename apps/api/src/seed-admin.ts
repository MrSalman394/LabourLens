import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as readline from 'readline';
import { stdin, stdout } from 'process';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { PrismaClient, IdentityType, UserRole, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';

function normalizeCnic(value: string): string {
  return value.replace(/[\s-]/g, '');
}

function promptLine(question: string): Promise<string> {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    rl.question(question, answer => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: stdin, output: stdout, terminal: true });
    const onData = (character: Buffer) => {
      const value = character.toString('utf8');
      if (value === '\n' || value === '\r' || value === '\u0004') return;
      readline.cursorTo(stdout, 0);
      readline.clearLine(stdout, 0);
      stdout.write(question + '*'.repeat(Math.max(0, passwordLength)));
    };
    let passwordLength = 0;
    const onKeypress = (_character: string, key: readline.Key) => {
      if (key.name === 'backspace') passwordLength = Math.max(0, passwordLength - 1);
      else if (key.name !== 'return' && key.name !== 'enter' && !key.ctrl && !key.meta) passwordLength += 1;
    };
    stdin.setRawMode?.(true);
    readline.emitKeypressEvents(stdin);
    stdin.on('keypress', onKeypress);
    stdin.on('data', onData);
    rl.question(question, answer => {
      stdin.off('keypress', onKeypress);
      stdin.off('data', onData);
      stdin.setRawMode?.(false);
      rl.close();
      stdout.write('\n');
      resolve(answer);
    });
    rl.on('SIGINT', () => {
      stdin.off('keypress', onKeypress);
      stdin.off('data', onData);
      stdin.setRawMode?.(false);
      rl.close();
      reject(new Error('Password prompt cancelled'));
    });
  });
}

async function seedAdmin(): Promise<void> {
  const configuredCnic = process.env.ADMIN_CNIC || (stdin.isTTY ? await promptLine('Admin CNIC: ') : '');
  const cnic = normalizeCnic(configuredCnic);
  const displayName = process.env.ADMIN_NAME?.trim() || 'Platform Administrator';
  const phone = process.env.ADMIN_PHONE?.trim() || '';
  const password = process.env.ADMIN_PASSWORD || (stdin.isTTY ? await promptHidden('Admin password: ') : '');

  if (!/^\d{13}$/.test(cnic)) {
    console.error('Set ADMIN_CNIC to a valid 13-digit CNIC before provisioning an administrator.');
    process.exitCode = 1;
    return;
  }
  if (!displayName || displayName.length > 120 || !password) {
    console.error('Set ADMIN_NAME (up to 120 characters) and ADMIN_PASSWORD before provisioning an administrator.');
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();
  let stage = 'database lookup';

  try {
    const existingUser = await prisma.user.findUnique({ where: { cnic }, select: { id: true } });

    stage = 'administrator role setup';
    const adminRole = await prisma.role.upsert({
      where: { code: UserRole.ADMIN },
      update: { name: 'Platform Administrator' },
      create: {
        code: UserRole.ADMIN,
        name: 'Platform Administrator',
        description: 'Complete platform governance, moderation, and user oversight',
      },
    });

    stage = 'password hashing';
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    stage = existingUser ? 'existing account promotion' : 'account creation';
    await prisma.$transaction(async tx => {
      const user = existingUser
        ? await tx.user.update({
          where: { id: existingUser.id },
          data: { displayName, status: UserStatus.ACTIVE, deletedAt: null },
        })
        : await tx.user.create({
          data: { cnic, displayName, status: UserStatus.ACTIVE, preferredLocale: 'ur-PK' },
        });

      stage = 'CNIC login identity creation';
      await tx.userIdentity.upsert({
        where: { normalizedValue: cnic },
        update: { identityType: IdentityType.CNIC, passwordHash, isPrimary: true },
        create: { userId: user.id, identityType: IdentityType.CNIC, normalizedValue: cnic, passwordHash, isPrimary: true },
      });

      if (phone) {
        stage = 'phone identity creation';
        await tx.userIdentity.create({
          data: {
            userId: user.id,
            identityType: IdentityType.PHONE,
            normalizedValue: phone,
            isPrimary: false,
          },
        });
      }

      stage = 'administrator role assignment';
      await tx.userRoleAssignment.upsert({
        where: { userId_roleId: { userId: user.id, roleId: adminRole.id } },
        update: {},
        create: {
          userId: user.id,
          roleId: adminRole.id,
        },
      });

      stage = 'existing session revocation';
      await tx.authSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    console.log(existingUser
      ? 'Existing account promoted to administrator and its CNIC password reset. Identity evidence remains unverified until independently reviewed.'
      : 'Administrator account provisioned. Identity evidence remains unverified until independently reviewed.');
  } catch (error: unknown) {
    const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : 'UNKNOWN';
    const errorType = error instanceof Error ? error.name : 'UnknownError';
    console.error(`Failed to provision the administrator during ${stage} (${errorType}, code: ${code}). No CNIC or password details were logged.`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void seedAdmin();
