import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ApplicationStatus,
  ComplaintStatus,
  HireStatus,
  JobStatus,
  NotificationType,
  UserRole,
  UserStatus,
  VerificationStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ListAdminUsersDto } from './dto/list-admin-users.dto';
import { UpdateComplaintStatusDto, UpdateVerificationStatusDto } from './dto/moderation-updates.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listUsers(query: ListAdminUsersDto) {
    const page = query.page || 1;
    const limit = query.limit || 25;
    const search = query.q?.trim();
    const normalizedCnic = search?.replace(/[\s-]/g, '');
    const where = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.role ? { roleAssignments: { some: { role: { code: query.role } } } } : {}),
      ...(search ? {
        OR: [
          { displayName: { contains: search, mode: 'insensitive' as const } },
          { identities: { some: { identityType: 'EMAIL' as const, normalizedValue: { contains: search, mode: 'insensitive' as const } } } },
          ...(normalizedCnic && /^\d{13}$/.test(normalizedCnic) ? [{ cnic: normalizedCnic }] : []),
        ],
      } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          displayName: true,
          cnic: true,
          status: true,
          createdAt: true,
          roleAssignments: { select: { role: { select: { code: true } } } },
          identities: { select: { identityType: true, normalizedValue: true } },
        },
      }),
    ]);

    const items = rows.map((user) => {
      const cnic = user.cnic;
      return {
        id: user.id,
        displayName: user.displayName || 'Unnamed user',
        status: user.status,
        createdAt: user.createdAt,
        roles: user.roleAssignments.map((assignment) => assignment.role.code),
        email: user.identities.find((identity) => identity.identityType === 'EMAIL')?.normalizedValue || null,
        cnicMasked: cnic ? `${cnic.slice(0, 5)}-*******-${cnic.slice(-1)}` : null,
      };
    });

    return { items, page, limit, total, pages: Math.ceil(total / limit) };
  }

  async getOverview() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 6);
    const monthAgo = new Date(today);
    monthAgo.setDate(monthAgo.getDate() - 29);

    const [
      users, employers, workers, activeUsers, inactiveUsers, suspendedUsers, bannedUsers,
      newToday, newThisWeek, newThisMonth, totalJobs, activeJobs, pendingJobs,
      totalApplications, pendingApplications, acceptedApplications, rejectedApplications,
      totalHires, completedHires, cancelledHires, pendingComplaints, totalComplaints,
      pendingVerifications, recentUsers, recentJobs, recentApplications, recentComplaints,
      verificationQueue, recentAdminActivity, matchRequests,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: null, roleAssignments: { some: { role: { code: UserRole.EMPLOYER } } } } }),
      this.prisma.user.count({ where: { deletedAt: null, roleAssignments: { some: { role: { code: UserRole.WORKER } } } } }),
      this.prisma.user.count({ where: { deletedAt: null, status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { deletedAt: null, status: { in: [UserStatus.PENDING_VERIFICATION, UserStatus.DEACTIVATED] } } }),
      this.prisma.user.count({ where: { deletedAt: null, status: UserStatus.SUSPENDED } }),
      this.prisma.user.count({ where: { deletedAt: null, status: UserStatus.BANNED } }),
      this.prisma.user.count({ where: { deletedAt: null, createdAt: { gte: today } } }),
      this.prisma.user.count({ where: { deletedAt: null, createdAt: { gte: weekAgo } } }),
      this.prisma.user.count({ where: { deletedAt: null, createdAt: { gte: monthAgo } } }),
      this.prisma.jobPosting.count({ where: { deletedAt: null } }),
      this.prisma.jobPosting.count({ where: { deletedAt: null, status: { in: [JobStatus.PUBLISHED, JobStatus.IN_SELECTION] } } }),
      this.prisma.jobPosting.count({ where: { deletedAt: null, status: JobStatus.DRAFT } }),
      this.prisma.jobApplication.count(),
      this.prisma.jobApplication.count({ where: { status: { in: [ApplicationStatus.APPLIED, ApplicationStatus.VIEWED] } } }),
      this.prisma.jobApplication.count({ where: { status: ApplicationStatus.HIRED } }),
      this.prisma.jobApplication.count({ where: { status: ApplicationStatus.REJECTED } }),
      this.prisma.hire.count(),
      this.prisma.hire.count({ where: { status: HireStatus.COMPLETED } }),
      this.prisma.hire.count({ where: { status: HireStatus.CANCELLED } }),
      this.prisma.complaint.count({ where: { status: ComplaintStatus.OPEN } }),
      this.prisma.complaint.count(),
      this.prisma.verificationRecord.count({ where: { verificationStatus: { in: [VerificationStatus.PENDING, VerificationStatus.IN_REVIEW] } } }),
      this.prisma.user.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, displayName: true, status: true, createdAt: true, roleAssignments: { select: { role: { select: { code: true } } } } } }),
      this.prisma.jobPosting.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, title: true, status: true, createdAt: true, employerProfile: { select: { displayName: true } }, address: { select: { city: true } } } }),
      this.prisma.jobApplication.findMany({ orderBy: { appliedAt: 'desc' }, take: 6, select: { id: true, status: true, appliedAt: true, jobPosting: { select: { title: true } }, workerProfile: { select: { displayName: true } } } }),
      this.prisma.complaint.findMany({ orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, category: true, severity: true, status: true, createdAt: true } }),
      this.prisma.verificationRecord.findMany({ where: { verificationStatus: { in: [VerificationStatus.PENDING, VerificationStatus.IN_REVIEW] } }, orderBy: { createdAt: 'asc' }, take: 6, select: { id: true, verificationType: true, verificationStatus: true, createdAt: true, user: { select: { displayName: true } } } }),
      this.prisma.auditLog.findMany({ orderBy: { timestamp: 'desc' }, take: 8, select: { id: true, actionVerb: true, targetEntityType: true, timestamp: true, actorUser: { select: { displayName: true } } } }),
      this.prisma.matchRun.count(),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      metrics: {
        users: { total: users, employers, workers, active: activeUsers, inactive: inactiveUsers, suspended: suspendedUsers, banned: bannedUsers, newToday, newThisWeek, newThisMonth },
        jobs: { total: totalJobs, active: activeJobs, pending: pendingJobs },
        applications: { total: totalApplications, pending: pendingApplications, accepted: acceptedApplications, rejected: rejectedApplications },
        hires: { total: totalHires, completed: completedHires, cancelled: cancelledHires },
        complaints: { total: totalComplaints, pending: pendingComplaints },
        verifications: { pending: pendingVerifications },
        matching: { requests: matchRequests },
      },
      recent: {
        users: recentUsers.map((entry) => ({ id: entry.id, name: entry.displayName || 'Unnamed user', status: entry.status, createdAt: entry.createdAt, roles: entry.roleAssignments.map((assignment) => assignment.role.code) })),
        jobs: recentJobs,
        applications: recentApplications,
        complaints: recentComplaints,
        verifications: verificationQueue,
        adminActivity: recentAdminActivity,
      },
      trends: {
        registrations: await this.getRegistrationTrend(monthAgo),
      },
    };
  }

  private async getRegistrationTrend(since: Date) {
    const rows = await this.prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
      SELECT date_trunc('day', created_at)::date AS day, COUNT(*)::bigint AS count
      FROM users
      WHERE deleted_at IS NULL AND created_at >= ${since}
      GROUP BY date_trunc('day', created_at)::date
      ORDER BY day ASC
    `;
    const counts = new Map(rows.map((row) => [row.day.toISOString().slice(0, 10), Number(row.count)]));
    return Array.from({ length: 30 }, (_, index) => {
      const date = new Date(since);
      date.setDate(date.getDate() + index);
      const day = date.toISOString().slice(0, 10);
      return { day, count: counts.get(day) || 0 };
    });
  }

  async updateComplaintStatus(actorUserId: string, complaintId: string, dto: UpdateComplaintStatusDto) {
    const existing = await this.prisma.complaint.findUnique({ where: { id: complaintId } });
    if (!existing) throw new NotFoundException('Complaint not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.complaint.update({
        where: { id: complaintId },
        data: { status: dto.status },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionVerb: `COMPLAINT_${dto.status}`,
          targetEntityType: 'Complaint',
          targetEntityId: complaintId,
          sanitizedChangesJson: {
            fromStatus: existing.status,
            toStatus: dto.status,
            note: dto.note ? 'PROVIDED' : undefined,
          },
        },
      });

      return next;
    });

    const statusLabel = dto.status.replaceAll('_', ' ').toLowerCase();
    await this.notifications.createNotification({
      recipientUserId: existing.complainantUserId,
      type: NotificationType.COMPLAINT_UPDATED,
      title: `Complaint update (${statusLabel})`,
      body: dto.note?.trim()
        ? `Your complaint status changed to ${statusLabel}: ${dto.note.trim()}`
        : `Your complaint status has been updated to ${statusLabel}.`,
      payload: {
        complaintId,
        status: dto.status,
        actionUrl: '/notifications',
      },
    });

    return updated;
  }

  async updateVerificationStatus(actorUserId: string, verificationId: string, dto: UpdateVerificationStatusDto) {
    const existing = await this.prisma.verificationRecord.findUnique({ where: { id: verificationId } });
    if (!existing) throw new NotFoundException('Verification record not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.verificationRecord.update({
        where: { id: verificationId },
        data: {
          verificationStatus: dto.status,
          verifiedByUserId: actorUserId,
          verifiedAt: dto.status === VerificationStatus.VERIFIED ? new Date() : existing.verifiedAt,
          notes: dto.notes ?? existing.notes,
        },
      });

      if (dto.status === VerificationStatus.VERIFIED) {
        await tx.employerProfile.updateMany({
          where: { userId: existing.userId },
          data: { isVerified: true },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionVerb: `VERIFICATION_${dto.status}`,
          targetEntityType: 'VerificationRecord',
          targetEntityId: verificationId,
          sanitizedChangesJson: {
            fromStatus: existing.verificationStatus,
            toStatus: dto.status,
          },
        },
      });

      return next;
    });

    const statusLabel = dto.status.replaceAll('_', ' ').toLowerCase();
    await this.notifications.createNotification({
      recipientUserId: existing.userId,
      type: NotificationType.VERIFICATION_STATUS_UPDATED,
      title: `Verification status: ${statusLabel}`,
      body: dto.notes?.trim()
        ? `Your ${existing.verificationType.replaceAll('_', ' ').toLowerCase()} verification is now ${statusLabel}: ${dto.notes.trim()}`
        : `Your ${existing.verificationType.replaceAll('_', ' ').toLowerCase()} verification status is now ${statusLabel}.`,
      payload: {
        verificationId,
        verificationType: existing.verificationType,
        status: dto.status,
        actionUrl: '/profile?tab=overview',
      },
    });

    return updated;
  }
}
