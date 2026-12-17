import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from '../../auth/services/password.service';
import { ProfileCompletionService } from './profile-completion.service';
import { SpatialService } from '../../spatial/spatial.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { UpdatePersonalProfileDto } from '../dto/update-personal-profile.dto';
import { UpdatePrivacySettingsDto } from '../dto/update-privacy-settings.dto';
import { UpdateNotificationPreferencesDto } from '../dto/update-notification-preferences.dto';
import { UpdateAddressDto } from '../dto/update-address.dto';
import {
  IdentityType,
  UserRole,
  UserStatus,
  ProfileVisibility,
  JobStatus,
  ApplicationStatus,
  HireStatus,
  NotificationType,
} from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class UserProfileService {
  private readonly logger = new Logger(UserProfileService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly completionService: ProfileCompletionService,
    private readonly spatialService: SpatialService,
    private readonly notificationsService: NotificationsService,
  ) { }

  private maskCnic(cnic?: string | null): string | null {
    if (!cnic) return null;
    const clean = cnic.replace(/[-\s]/g, '');
    if (clean.length === 13) {
      return `*****-*******-${clean.slice(-1)}`;
    }
    return `*****-*******-${clean.slice(-1)}`;
  }

  private maskPhone(phone?: string | null): string | null {
    if (!phone) return null;
    const clean = phone.trim();
    if (clean.length >= 7) {
      return `${clean.slice(0, 4)} *****${clean.slice(-2)}`;
    }
    return '*****';
  }

  /**
   * Retrieves complete, normalized profile data for the authenticated user across any of the 4 roles.
   */
  async getCompleteProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        identities: true,
        roleAssignments: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
        employerProfile: true,
        workerProfile: {
          include: {
            primaryCategory: true,
            skills: { include: { skill: true } },
            experiences: { orderBy: { startedOn: 'desc' } },
            qualifications: { orderBy: { issuedOn: 'desc' } },
            availability: true,
          },
        },
        addresses: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User profile not found');
    }

    const emailIdentity = user.identities.find((i) => i.identityType === IdentityType.EMAIL);
    const phoneIdentity = user.identities.find((i) => i.identityType === IdentityType.PHONE);
    const address = user.addresses[0] || null;

    const roles = user.roleAssignments.map((a) => a.role.code as UserRole);
    const primaryRole = roles[0] || UserRole.WORKER;

    // Default privacy settings
    const defaultPrivacy = {
      hideExactAddress: true,
      profileVisibility: user.workerProfile?.profileVisibility || 'PUBLIC',
      hideContactInfo: true,
      showBio: true,
      showRates: true,
      showExperience: true,
    };
    const privacySettings = (user.privacySettings as any) || defaultPrivacy;

    // Default notification preferences
    const defaultNotifications = {
      inApp: true,
      email: true,
      push: false,
      account: true,
      security: true,
      hiring: true,
      applications: true,
      updates: true,
      complaints: true,
      messages: true,
    };
    const notificationPreferences = {
      ...defaultNotifications,
      ...((user.notificationPreferences as Record<string, unknown> | null) || {}),
    };

    // Calculate dynamic completion score
    const completion = this.completionService.calculateCompletionForUser(user, roles, address);

    // Calculate real database activity stats according to role
    let employerActivity = null;
    if (roles.includes(UserRole.EMPLOYER) && user.employerProfile) {
      const employerProfileId = user.employerProfile.id;
      const [
        totalJobsPosted,
        activeJobs,
        expiredJobs,
        totalApplicationsReceived,
        pendingApplications,
        totalHiringRequests,
        successfulHires,
        cancelledRequests,
      ] = await Promise.all([
        this.prisma.jobPosting.count({ where: { employerProfileId } }),
        this.prisma.jobPosting.count({ where: { employerProfileId, status: JobStatus.PUBLISHED } }),
        this.prisma.jobPosting.count({
          where: {
            employerProfileId,
            status: { in: [JobStatus.FILLED, JobStatus.COMPLETED, JobStatus.CANCELLED] },
          },
        }),
        this.prisma.jobApplication.count({
          where: { jobPosting: { employerProfileId } },
        }),
        this.prisma.jobApplication.count({
          where: { jobPosting: { employerProfileId }, status: ApplicationStatus.APPLIED },
        }),
        this.prisma.hire.count({ where: { employerUserId: user.id } }),
        this.prisma.hire.count({ where: { employerUserId: user.id, status: HireStatus.COMPLETED } }),
        this.prisma.hire.count({ where: { employerUserId: user.id, status: HireStatus.CANCELLED } }),
      ]);

      employerActivity = {
        totalJobsPosted,
        activeJobs,
        expiredJobs,
        totalApplicationsReceived,
        pendingApplications,
        totalHiringRequests,
        successfulHires,
        cancelledRequests,
      };
    }

    let workerActivity = null;
    if (roles.includes(UserRole.WORKER) && user.workerProfile) {
      const workerProfileId = user.workerProfile.id;
      const [
        totalApplications,
        pendingApplications,
        shortlistedApplications,
        acceptedApplications,
        rejectedApplications,
        totalHiringRequests,
        successfulHires,
        completedProjects,
        activeEngagements,
      ] = await Promise.all([
        this.prisma.jobApplication.count({ where: { workerProfileId } }),
        this.prisma.jobApplication.count({ where: { workerProfileId, status: ApplicationStatus.APPLIED } }),
        this.prisma.jobApplication.count({ where: { workerProfileId, status: ApplicationStatus.SHORTLISTED } }),
        this.prisma.jobApplication.count({ where: { workerProfileId, status: ApplicationStatus.HIRED } }),
        this.prisma.jobApplication.count({ where: { workerProfileId, status: ApplicationStatus.REJECTED } }),
        this.prisma.hire.count({ where: { workerUserId: user.id } }),
        this.prisma.hire.count({ where: { workerUserId: user.id, status: HireStatus.COMPLETED } }),
        this.prisma.hire.count({ where: { workerUserId: user.id, status: HireStatus.COMPLETED } }),
        this.prisma.hire.count({ where: { workerUserId: user.id, status: HireStatus.ACTIVE } }),
      ]);

      workerActivity = {
        totalApplications,
        pendingApplications,
        shortlistedApplications,
        acceptedApplications,
        rejectedApplications,
        totalHiringRequests,
        successfulHires,
        completedProjects,
        activeEngagements,
      };
    }

    // Role-specific metadata
    const permissions: string[] = [];
    user.roleAssignments.forEach((assignment) => {
      assignment.role.permissions.forEach((p) => {
        if (!permissions.includes(p.permission.code)) {
          permissions.push(p.permission.code);
        }
      });
    });

    const adminInfo = roles.includes(UserRole.ADMIN)
      ? {
        adminId: user.id,
        role: 'ADMIN',
        permissions,
        accountStatus: user.status,
        createdAt: user.createdAt,
        lastPasswordChange: user.passwordChangedAt,
        isSuperAdmin: true,
      }
      : null;

    const moderatorInfo = roles.includes(UserRole.MODERATOR)
      ? {
          moderatorId: user.id,
          role: 'MODERATOR',
          assignedResponsibilities: [
            'CNIC & Identity Verification Review',
            'Worker & Employer Complaints Moderation',
            'Platform Trust & Safety Inquiries',
          ],
          assignedCategories: ['Domestic Services', 'Skilled Technical Trades'],
          accountStatus: user.status,
          joiningDate: user.createdAt,
          moderatorMeta: user.moderatorMeta,
        }
      : null;

    // Serialize BigInt values in workerProfile for JSON safety
    let formattedWorkerProfile = null;
    if (user.workerProfile) {
      formattedWorkerProfile = {
        ...user.workerProfile,
        expectedWageHourlyMinor: user.workerProfile.expectedWageHourlyMinor
          ? Number(user.workerProfile.expectedWageHourlyMinor)
          : null,
        expectedWageDailyMinor: user.workerProfile.expectedWageDailyMinor
          ? Number(user.workerProfile.expectedWageDailyMinor)
          : null,
        expectedWageMonthlyMinor: user.workerProfile.expectedWageMonthlyMinor
          ? Number(user.workerProfile.expectedWageMonthlyMinor)
          : null,
      };
    }

    return {
      id: user.id,
      displayName: user.displayName || user.workerProfile?.displayName || user.employerProfile?.displayName || null,
      email: emailIdentity?.normalizedValue || null,
      phone: user.phone || phoneIdentity?.normalizedValue || null,
      phoneMasked: this.maskPhone(user.phone || phoneIdentity?.normalizedValue),
      cnicMasked: this.maskCnic(user.cnic),
      profilePictureUrl: user.profilePictureUrl || user.workerProfile?.profilePictureUrl || user.employerProfile?.profilePictureUrl || null,
      preferredLocale: user.preferredLocale,
      status: user.status,
      bio: user.bio || user.workerProfile?.bio || user.employerProfile?.description || null,
      gender: user.workerProfile?.gender || null,
      dateOfBirth: user.workerProfile?.dateOfBirth ? user.workerProfile.dateOfBirth.toISOString().split('T')[0] : null,
      createdAt: user.createdAt,
      passwordChangedAt: user.passwordChangedAt,
      accountDeletionRequestedAt: user.accountDeletionRequestedAt,
      roles,
      primaryRole,
      address: address
        ? {
          id: address.id,
          streetAddress: address.streetAddress,
          locality: address.locality,
          city: address.city,
          district: address.district,
          province: address.province,
          postalCode: address.postalCode,
          countryCode: address.countryCode,
          isExactPrivate: address.isExactPrivate,
          locationConsent: address.locationConsent,
          latitude: address.approximateLatitude ? Number(address.approximateLatitude) : null,
          longitude: address.approximateLongitude ? Number(address.approximateLongitude) : null,
        }
        : null,
      privacySettings,
      notificationPreferences,
      completion,
      employerProfile: user.employerProfile,
      employerActivity,
      workerProfile: formattedWorkerProfile,
      workerActivity,
      adminInfo,
      moderatorInfo,
    };
  }

  /**
   * Updates common personal profile details across User and linked role profile.
   */
  async updatePersonalProfile(userId: string, dto: UpdatePersonalProfileDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true, employerProfile: true },
    });

    if (!user) throw new NotFoundException('User not found');

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      // 1. Update User entity
      await tx.user.update({
        where: { id: userId },
        data: {
          displayName: dto.displayName !== undefined ? dto.displayName : undefined,
          bio: dto.bio !== undefined ? dto.bio : undefined,
          preferredLocale: dto.preferredLocale !== undefined ? dto.preferredLocale : undefined,
        },
      });

      // 2. If Worker profile exists, update corresponding fields
      if (user.workerProfile) {
        await tx.workerProfile.update({
          where: { id: user.workerProfile.id },
          data: {
            displayName: dto.displayName !== undefined ? dto.displayName : undefined,
            bio: dto.bio !== undefined ? dto.bio : undefined,
            gender: dto.gender !== undefined ? dto.gender : undefined,
            dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
            headline: dto.headline !== undefined ? dto.headline : undefined,
          },
        });
      }

      // 3. If Employer profile exists, update displayName
      if (user.employerProfile) {
        await tx.employerProfile.update({
          where: { id: user.employerProfile.id },
          data: {
            displayName: dto.displayName !== undefined ? dto.displayName : undefined,
            description: dto.bio !== undefined ? dto.bio : undefined,
          },
        });
      }

      // 4. Log in AuditLog
      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'PROFILE_UPDATED',
          targetEntityType: 'User',
          targetEntityId: userId,
          sanitizedChangesJson: {
            displayName: dto.displayName,
            bio: dto.bio ? 'UPDATED' : undefined,
            preferredLocale: dto.preferredLocale,
          },
        },
      });

      return tx.user.findUniqueOrThrow({
        where: { id: userId },
        include: {
          workerProfile: true,
          employerProfile: true,
        },
      });
    });

    return this.getCompleteProfile(userId);
  }

  /**
   * Sets profile picture URL and synchronizes across all profiles.
   */
  async updateAvatar(userId: string, avatarUrl: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true, employerProfile: true },
    });

    if (!user) throw new NotFoundException('User not found');

    // Remove old local avatar if present
    if (user.profilePictureUrl && user.profilePictureUrl.startsWith('/uploads/avatars/')) {
      const oldFilename = path.basename(user.profilePictureUrl);
      const oldPath = path.resolve(process.cwd(), 'uploads', 'avatars', oldFilename);
      if (fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch (e) {
          this.logger.warn(`Could not delete previous avatar: ${e}`);
        }
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { profilePictureUrl: avatarUrl },
      });

      if (user.workerProfile) {
        await tx.workerProfile.update({
          where: { id: user.workerProfile.id },
          data: { profilePictureUrl: avatarUrl },
        });
      }

      if (user.employerProfile) {
        await tx.employerProfile.update({
          where: { id: user.employerProfile.id },
          data: { profilePictureUrl: avatarUrl },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'AVATAR_UPDATED',
          targetEntityType: 'User',
          targetEntityId: userId,
        },
      });
    });

    return {
      success: true,
      profilePictureUrl: avatarUrl,
      message: 'Profile picture updated successfully',
    };
  }

  /**
   * Removes current profile picture.
   */
  async removeAvatar(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true, employerProfile: true },
    });

    if (!user) throw new NotFoundException('User not found');

    if (user.profilePictureUrl && user.profilePictureUrl.startsWith('/uploads/avatars/')) {
      const filename = path.basename(user.profilePictureUrl);
      const filePath = path.resolve(process.cwd(), 'uploads', 'avatars', filename);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (e) {
          this.logger.warn(`Could not delete avatar file: ${e}`);
        }
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { profilePictureUrl: null },
      });

      if (user.workerProfile) {
        await tx.workerProfile.update({
          where: { id: user.workerProfile.id },
          data: { profilePictureUrl: null },
        });
      }

      if (user.employerProfile) {
        await tx.employerProfile.update({
          where: { id: user.employerProfile.id },
          data: { profilePictureUrl: null },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'AVATAR_REMOVED',
          targetEntityType: 'User',
          targetEntityId: userId,
        },
      });
    });

    return {
      success: true,
      profilePictureUrl: null,
      message: 'Profile picture removed successfully',
    };
  }

  /**
   * Updates or creates address with PostGIS point.
   */
  async updateAddress(userId: string, dto: UpdateAddressDto) {
    const existing = await this.prisma.address.findFirst({
      where: { ownerUserId: userId, deletedAt: null },
    });

    const isExactPrivate = dto.isExactPrivate !== undefined ? dto.isExactPrivate : true;

    let addressId: string;
    if (existing) {
      const updated = await this.prisma.address.update({
        where: { id: existing.id },
        data: {
          streetAddress: dto.streetAddress,
          locality: dto.locality,
          city: dto.city,
          province: dto.province,
          district: dto.district || null,
          postalCode: dto.postalCode || null,
          isExactPrivate,
          approximateLatitude: dto.shareLocation ? dto.latitude : null,
          approximateLongitude: dto.shareLocation ? dto.longitude : null,
          locationConsent: dto.shareLocation === true,
        },
      });
      addressId = updated.id;
    } else {
      const created = await this.prisma.address.create({
        data: {
          ownerUserId: userId,
          streetAddress: dto.streetAddress,
          locality: dto.locality,
          city: dto.city,
          province: dto.province,
          district: dto.district || null,
          postalCode: dto.postalCode || null,
          countryCode: 'PK',
          isExactPrivate,
          approximateLatitude: dto.shareLocation ? dto.latitude : null,
          approximateLongitude: dto.shareLocation ? dto.longitude : null,
          locationConsent: dto.shareLocation === true,
        },
      });
      addressId = created.id;
    }

    if (dto.shareLocation) {
      await this.spatialService.updateAddressLocation(addressId, dto.longitude!, dto.latitude!);
    } else {
      await this.spatialService.clearAddressLocation(addressId);
    }

    return this.getCompleteProfile(userId);
  }

  /**
   * Changes user password with Argon2id, verifies current, and optionally terminates other sessions.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    confirmNewPassword: string,
    terminateOtherSessions = true,
  ) {
    if (newPassword !== confirmNewPassword) {
      throw new BadRequestException('New password and confirmation do not match');
    }

    const identities = await this.prisma.userIdentity.findMany({
      where: { userId },
    });

    const passwordIdentity = identities.find((i) => Boolean(i.passwordHash));
    if (!passwordIdentity || !passwordIdentity.passwordHash) {
      throw new UnauthorizedException('No password set on this account');
    }

    const isMatch = await this.passwordService.compare(currentPassword, passwordIdentity.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Current password does not match our records');
    }

    // Prevent password reuse
    const isSame = await this.passwordService.compare(newPassword, passwordIdentity.passwordHash);
    if (isSame) {
      throw new BadRequestException('New password must be different from your current password');
    }

    const newHash = await this.passwordService.hash(newPassword);

    await this.prisma.$transaction(async (tx) => {
      // Update hash on all user identities
      await tx.userIdentity.updateMany({
        where: { userId },
        data: { passwordHash: newHash },
      });

      // Update passwordChangedAt timestamp on User
      await tx.user.update({
        where: { id: userId },
        data: { passwordChangedAt: new Date() },
      });

      // Terminate other active sessions if requested
      if (terminateOtherSessions) {
        await tx.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'PASSWORD_CHANGED',
          targetEntityType: 'User',
          targetEntityId: userId,
        },
      });
    });

    await this.notificationsService.createNotification({
      recipientUserId: userId,
      type: NotificationType.ACCOUNT_SECURITY_ALERT,
      title: 'Password changed',
      body: 'Your account password was changed. Other active sessions were signed out for security.',
      payload: { actionUrl: '/profile?tab=security' },
    });

    return {
      success: true,
      message: 'Password successfully changed. Other active sessions have been securely terminated.',
    };
  }

  /**
   * Secure Email Change Workflow.
   */
  async changeEmail(userId: string, newEmail: string, currentPassword: string) {
    const normalized = newEmail.toLowerCase().trim();

    // Verify current password
    const identities = await this.prisma.userIdentity.findMany({ where: { userId } });
    const pwIdentity = identities.find((i) => Boolean(i.passwordHash));
    if (!pwIdentity || !pwIdentity.passwordHash) {
      throw new UnauthorizedException('Account has no password configured');
    }
    const isMatch = await this.passwordService.compare(currentPassword, pwIdentity.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Current password does not match our records');
    }

    // Check uniqueness
    const existing = await this.prisma.userIdentity.findUnique({
      where: { normalizedValue: normalized },
    });
    if (existing && existing.userId !== userId) {
      throw new ConflictException('This email address is already associated with another account');
    }

    const emailIdentity = identities.find((i) => i.identityType === IdentityType.EMAIL);

    await this.prisma.$transaction(async (tx) => {
      if (emailIdentity) {
        await tx.userIdentity.update({
          where: { id: emailIdentity.id },
          data: {
            normalizedValue: normalized,
            verifiedAt: null, // Reset verification upon email update
          },
        });
      } else {
        await tx.userIdentity.create({
          data: {
            userId,
            identityType: IdentityType.EMAIL,
            normalizedValue: normalized,
            passwordHash: pwIdentity.passwordHash,
            isPrimary: true,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'EMAIL_CHANGED',
          targetEntityType: 'User',
          targetEntityId: userId,
          sanitizedChangesJson: { newEmail: normalized },
        },
      });
    });

    await this.notificationsService.createNotification({
      recipientUserId: userId,
      type: NotificationType.ACCOUNT_SECURITY_ALERT,
      title: 'Email address updated',
      body: 'Your account email address was changed. Please verify your new email address.',
      payload: { actionUrl: '/profile?tab=security' },
    });

    return {
      success: true,
      message: 'Email address updated successfully. Please verify your new email.',
    };
  }

  /**
   * Secure Phone Number Change Workflow.
   */
  async changePhone(userId: string, newPhone: string, currentPassword: string) {
    const normalized = newPhone.replace(/[\s-]/g, '').trim();

    // Verify current password
    const identities = await this.prisma.userIdentity.findMany({ where: { userId } });
    const pwIdentity = identities.find((i) => Boolean(i.passwordHash));
    if (!pwIdentity || !pwIdentity.passwordHash) {
      throw new UnauthorizedException('Account has no password configured');
    }
    const isMatch = await this.passwordService.compare(currentPassword, pwIdentity.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Current password does not match our records');
    }

    // Check uniqueness
    const existing = await this.prisma.userIdentity.findUnique({
      where: { normalizedValue: normalized },
    });
    if (existing && existing.userId !== userId) {
      throw new ConflictException('This phone number is already registered to another user');
    }

    const phoneIdentity = identities.find((i) => i.identityType === IdentityType.PHONE);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { phone: normalized },
      });

      if (phoneIdentity) {
        await tx.userIdentity.update({
          where: { id: phoneIdentity.id },
          data: { normalizedValue: normalized, verifiedAt: null },
        });
      } else {
        await tx.userIdentity.create({
          data: {
            userId,
            identityType: IdentityType.PHONE,
            normalizedValue: normalized,
            isPrimary: false,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'PHONE_CHANGED',
          targetEntityType: 'User',
          targetEntityId: userId,
          sanitizedChangesJson: { phoneUpdated: true },
        },
      });
    });

    await this.notificationsService.createNotification({
      recipientUserId: userId,
      type: NotificationType.ACCOUNT_SECURITY_ALERT,
      title: 'Phone number updated',
      body: 'Your registered phone number was updated.',
      payload: { actionUrl: '/profile?tab=security' },
    });

    return {
      success: true,
      message: 'Phone number updated successfully.',
    };
  }

  /**
   * Lists active sessions for account security settings.
   */
  async getActiveSessions(userId: string) {
    const sessions = await this.prisma.authSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    return sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent || 'Unknown Device / Browser',
      ipAddressHash: s.ipAddressHash ? `***.${s.ipAddressHash.slice(0, 8)}` : 'Secured IP',
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
    }));
  }

  /**
   * Revokes a specific session.
   */
  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.authSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) throw new NotFoundException('Session not found');

    await this.prisma.authSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    return { success: true, message: 'Session revoked successfully' };
  }

  /**
   * Revokes all active sessions except current.
   */
  async revokeOtherSessions(userId: string, currentSessionId?: string) {
    await this.prisma.authSession.updateMany({
      where: { userId, revokedAt: null, ...(currentSessionId ? { id: { not: currentSessionId } } : {}) },
      data: { revokedAt: new Date() },
    });

    return { success: true, message: 'All active sessions have been terminated.' };
  }

  /**
   * Updates account privacy preferences.
   */
  async updatePrivacySettings(userId: string, dto: UpdatePrivacySettingsDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { workerProfile: true, addresses: { where: { deletedAt: null }, take: 1 } },
    });

    if (!user) throw new NotFoundException('User not found');

    const currentPrivacy = (user.privacySettings as any) || {};
    const updatedPrivacy = {
      ...currentPrivacy,
      ...dto,
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { privacySettings: updatedPrivacy },
      });

      // Synchronize WorkerProfile visibility if provided
      if (user.workerProfile && dto.profileVisibility) {
        await tx.workerProfile.update({
          where: { id: user.workerProfile.id },
          data: { profileVisibility: dto.profileVisibility as ProfileVisibility },
        });
      }

      // Synchronize Address privacy if provided
      if (dto.hideExactAddress !== undefined && user.addresses[0]) {
        await tx.address.update({
          where: { id: user.addresses[0].id },
          data: { isExactPrivate: dto.hideExactAddress },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'PRIVACY_SETTINGS_UPDATED',
          targetEntityType: 'User',
          targetEntityId: userId,
        },
      });
    });

    await this.notificationsService.createNotification({
      recipientUserId: userId,
      type: NotificationType.ACCOUNT_UPDATED,
      title: 'Privacy settings updated',
      body: 'Your profile visibility and privacy controls were updated.',
      payload: { actionUrl: '/profile?tab=privacy' },
    });

    return {
      success: true,
      privacySettings: updatedPrivacy,
      message: 'Privacy settings updated successfully.',
    };
  }

  /**
   * Updates notification preferences.
   */
  async updateNotificationPreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const currentNotifs = (user.notificationPreferences as any) || {};
    const updatedNotifs = {
      ...currentNotifs,
      ...dto,
      security: true, // Security notifications are mandatory and cannot be disabled
    };

    await this.prisma.user.update({
      where: { id: userId },
      data: { notificationPreferences: updatedNotifs },
    });

    return {
      success: true,
      notificationPreferences: updatedNotifs,
      message: 'Notification preferences updated successfully.',
    };
  }

  /**
   * Temporarily deactivates account with password verification and super admin safeguard.
   */
  async deactivateAccount(userId: string, currentPassword: string) {
    // 1. Password verification
    const identities = await this.prisma.userIdentity.findMany({ where: { userId } });
    const pwIdentity = identities.find((i) => Boolean(i.passwordHash));
    if (!pwIdentity || !pwIdentity.passwordHash) {
      throw new UnauthorizedException('Account has no password configured');
    }
    const isMatch = await this.passwordService.compare(currentPassword, pwIdentity.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Current password does not match our records');
    }

    // 2. Safeguard: Prevent last active Super Admin from deactivating self
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roleAssignments: { include: { role: true } } },
    });

    const isAdmin = user?.roleAssignments.some((a) => a.role.code === UserRole.ADMIN);
    if (isAdmin) {
      const activeAdminCount = await this.prisma.user.count({
        where: {
          status: UserStatus.ACTIVE,
          deletedAt: null,
          roleAssignments: {
            some: { role: { code: UserRole.ADMIN } },
          },
        },
      });

      if (activeAdminCount <= 1) {
        throw new ForbiddenException(
          'Security Constraint: The last active Administrator account cannot be deactivated.',
        );
      }
    }

    // 3. Deactivate and revoke sessions
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { status: UserStatus.DEACTIVATED },
      });

      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'ACCOUNT_DEACTIVATED',
          targetEntityType: 'User',
          targetEntityId: userId,
        },
      });
    });

    await this.notificationsService.createNotification({
      recipientUserId: userId,
      type: NotificationType.ACCOUNT_SECURITY_ALERT,
      title: 'Account deactivated',
      body: 'Your account was temporarily deactivated. Sign back in anytime to reactivate.',
      payload: { actionUrl: '/login' },
    });

    return {
      success: true,
      message: 'Your account has been temporarily deactivated. You can reactivate anytime by signing back in.',
    };
  }

  /**
   * Submits account deletion request with password verification and super admin safeguard.
   */
  async requestAccountDeletion(userId: string, currentPassword: string, reason?: string) {
    // 1. Password verification
    const identities = await this.prisma.userIdentity.findMany({ where: { userId } });
    const pwIdentity = identities.find((i) => Boolean(i.passwordHash));
    if (!pwIdentity || !pwIdentity.passwordHash) {
      throw new UnauthorizedException('Account has no password configured');
    }
    const isMatch = await this.passwordService.compare(currentPassword, pwIdentity.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Current password does not match our records');
    }

    // 2. Safeguard: Prevent last active Super Admin from requesting deletion
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roleAssignments: { include: { role: true } } },
    });

    const isAdmin = user?.roleAssignments.some((a) => a.role.code === UserRole.ADMIN);
    if (isAdmin) {
      const activeAdminCount = await this.prisma.user.count({
        where: {
          status: UserStatus.ACTIVE,
          deletedAt: null,
          roleAssignments: {
            some: { role: { code: UserRole.ADMIN } },
          },
        },
      });

      if (activeAdminCount <= 1) {
        throw new ForbiddenException(
          'Security Constraint: The last active Administrator account cannot be deleted.',
        );
      }
    }

    // 3. Mark account deletion request
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          accountDeletionRequestedAt: new Date(),
          deletionReason: reason || 'User requested account closure',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'ACCOUNT_DELETION_REQUESTED',
          targetEntityType: 'User',
          targetEntityId: userId,
          sanitizedChangesJson: { reason: reason || 'Not specified' },
        },
      });
    });

    await this.notificationsService.createNotification({
      recipientUserId: userId,
      type: NotificationType.ACCOUNT_SECURITY_ALERT,
      title: 'Account deletion requested',
      body: 'Your account deletion request was recorded under LabourLens retention policy.',
      payload: { actionUrl: '/profile?tab=account' },
    });

    return {
      success: true,
      message: 'Account deletion request received and scheduled according to LabourLens data retention policy.',
    };
  }
}

