import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { UpdateNotificationPreferencesDto } from '../profile/dto/update-notification-preferences.dto';
import { ListNotificationsDto, NotificationCategory } from './dto/notifications.dto';

export interface CreateNotificationInput {
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  payload?: Record<string, unknown>;
  expiresAt?: Date;
  ignorePreferences?: boolean;
}

const DEFAULT_PREFERENCES = {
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

const TYPE_TO_CATEGORY: Record<NotificationType, NotificationCategory> = {
  APPLICATION_RECEIVED: 'applications',
  APPLICATION_STATUS_CHANGED: 'applications',
  APPLICATION_SHORTLISTED: 'applications',
  INTERVIEW_REQUESTED: 'applications',
  APPLICATION_ACCEPTED: 'applications',
  APPLICATION_REJECTED: 'applications',
  HIRE_PROPOSED: 'hiring',
  HIRE_CONFIRMED: 'hiring',
  HIRE_DECLINED: 'hiring',
  JOB_UPDATED: 'updates',
  PAYMENT_RECEIVED: 'updates',
  REVIEW_SUBMITTED: 'updates',
  SYSTEM_ANNOUNCEMENT: 'updates',
  NEW_MESSAGE: 'messages',
  COMPLAINT_UPDATED: 'complaints',
  VERIFICATION_STATUS_UPDATED: 'complaints',
  ACCOUNT_UPDATED: 'account',
  ACCOUNT_SECURITY_ALERT: 'security',
  SAFETY_ALERT: 'security',
};

const MANDATORY_TYPES = new Set<NotificationType>([
  NotificationType.ACCOUNT_SECURITY_ALERT,
  NotificationType.SAFETY_ALERT,
]);

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private nonExpiredFilter(): Prisma.NotificationWhereInput {
    return {
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    };
  }

  private isPreferenceEnabled(
    rawPreferences: unknown,
    type: NotificationType,
    ignorePreferences?: boolean,
  ): boolean {
    if (ignorePreferences || MANDATORY_TYPES.has(type)) {
      return true;
    }
    const prefs = {
      ...DEFAULT_PREFERENCES,
      ...((rawPreferences as Record<string, unknown> | null) || {}),
    };
    if (prefs.inApp === false) {
      return false;
    }
    const category = TYPE_TO_CATEGORY[type] || 'updates';
    return prefs[category] !== false;
  }

  async createNotification(input: CreateNotificationInput) {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: input.recipientUserId },
        select: { id: true, deletedAt: true, notificationPreferences: true },
      });

      if (!user || user.deletedAt) {
        return null;
      }

      if (!this.isPreferenceEnabled(user.notificationPreferences, input.type, input.ignorePreferences)) {
        return null;
      }

      const category = TYPE_TO_CATEGORY[input.type] || 'updates';
      const payload = {
        category,
        ...(input.payload || {}),
      } as Prisma.InputJsonValue;

      const created = await this.prisma.notification.create({
        data: {
          recipientUserId: input.recipientUserId,
          notificationType: input.type,
          title: input.title.slice(0, 200),
          body: input.body,
          payloadJson: payload,
          expiresAt: input.expiresAt ?? null,
        },
      });

      const unreadCount = await this.countUnread(input.recipientUserId);
      const serialized = this.serialize(created);

      this.realtime.emitToUser(input.recipientUserId, 'notification:new', {
        notification: serialized,
        unreadCount,
      });
      this.realtime.emitToUser(input.recipientUserId, 'notification:unread_count', {
        unreadCount,
      });

      return serialized;
    } catch (error) {
      this.logger.warn(`Failed to create notification (${input.type}): ${error}`);
      return null;
    }
  }

  async createManyNotifications(inputs: CreateNotificationInput[]) {
    const results = [];
    for (const input of inputs) {
      const item = await this.createNotification(input);
      if (item) results.push(item);
    }
    return results;
  }

  async list(userId: string, query: ListNotificationsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const categoryTypes = query.category
      ? (Object.entries(TYPE_TO_CATEGORY)
          .filter(([, cat]) => cat === query.category)
          .map(([type]) => type) as NotificationType[])
      : undefined;

    const where: Prisma.NotificationWhereInput = {
      recipientUserId: userId,
      ...this.nonExpiredFilter(),
      ...(query.unreadOnly ? { isRead: false } : {}),
      ...(query.type ? { notificationType: query.type } : {}),
      ...(categoryTypes ? { notificationType: { in: categoryTypes } } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.countUnread(userId),
    ]);

    return {
      items: items.map((item) => this.serialize(item)),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      unreadCount,
    };
  }

  async countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: {
        recipientUserId: userId,
        isRead: false,
        ...this.nonExpiredFilter(),
      },
    });
  }

  async getUnreadCount(userId: string) {
    const unreadCount = await this.countUnread(userId);
    return { unreadCount };
  }

  async markAsRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientUserId: userId },
    });
    if (!existing) {
      throw new NotFoundException('Notification not found');
    }

    const updated = existing.isRead
      ? existing
      : await this.prisma.notification.update({
          where: { id: notificationId },
          data: { isRead: true, readAt: existing.readAt ?? new Date() },
        });

    const unreadCount = await this.countUnread(userId);
    this.realtime.emitToUser(userId, 'notification:unread_count', { unreadCount });

    return {
      notification: this.serialize(updated),
      unreadCount,
    };
  }

  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { recipientUserId: userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    this.realtime.emitToUser(userId, 'notification:unread_count', { unreadCount: 0 });
    return {
      success: true,
      updatedCount: result.count,
      unreadCount: 0,
    };
  }

  async deleteNotification(userId: string, notificationId: string) {
    const deleted = await this.prisma.notification.deleteMany({
      where: { id: notificationId, recipientUserId: userId },
    });
    if (deleted.count === 0) {
      throw new NotFoundException('Notification not found');
    }

    const unreadCount = await this.countUnread(userId);
    this.realtime.emitToUser(userId, 'notification:unread_count', { unreadCount });

    return {
      success: true,
      unreadCount,
    };
  }

  async getPreferences(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPreferences: true, deletedAt: true },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }

    return {
      ...DEFAULT_PREFERENCES,
      ...((user.notificationPreferences as Record<string, unknown> | null) || {}),
      security: true,
    };
  }

  async updatePreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    const current = await this.getPreferences(userId);
    const updated = {
      ...current,
      ...dto,
      security: true,
    };

    await this.prisma.user.update({
      where: { id: userId },
      data: { notificationPreferences: updated },
    });

    return {
      success: true,
      notificationPreferences: updated,
      message: 'Notification preferences updated successfully.',
    };
  }

  private serialize(notification: {
    id: string;
    recipientUserId: string;
    notificationType: NotificationType;
    title: string;
    body: string;
    payloadJson: Prisma.JsonValue;
    isRead: boolean;
    readAt: Date | null;
    expiresAt: Date | null;
    createdAt: Date;
  }) {
    const category = TYPE_TO_CATEGORY[notification.notificationType] || 'updates';
    return {
      id: notification.id,
      type: notification.notificationType,
      category,
      title: notification.title,
      body: notification.body,
      payload: notification.payloadJson || null,
      isRead: notification.isRead,
      readAt: notification.readAt,
      expiresAt: notification.expiresAt,
      createdAt: notification.createdAt,
    };
  }
}
