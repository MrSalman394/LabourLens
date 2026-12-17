import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Prisma, SeverityLevel, UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  CreateConversationDto,
  ListConversationsDto,
  ListMessagesDto,
  ReportConversationDto,
  SendMessageDto,
} from './dto/messaging.dto';

const MAX_MESSAGES_PER_MINUTE = 20;
const DUPLICATE_BURST_WINDOW_MS = 5000;

@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private readonly conversationInclude = {
    jobPosting: {
      select: {
        id: true,
        title: true,
        status: true,
        employerProfile: { select: { userId: true, displayName: true } },
      },
    },
    jobApplication: {
      select: {
        id: true,
        status: true,
      },
    },
    participants: {
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            profilePictureUrl: true,
            status: true,
            deletedAt: true,
            employerProfile: { select: { displayName: true, profilePictureUrl: true, isVerified: true } },
            workerProfile: { select: { displayName: true, profilePictureUrl: true, verificationLevel: true } },
            roleAssignments: { select: { role: { select: { code: true } } } },
          },
        },
      },
    },
    messages: {
      where: { deletedAt: null },
      orderBy: { sentAt: 'desc' as const },
      take: 1,
      select: {
        id: true,
        senderUserId: true,
        body: true,
        isSystemMessage: true,
        sentAt: true,
      },
    },
  } satisfies Prisma.ConversationInclude;

  private assertEmployerOrWorkerRole(roles: UserRole[]) {
    if (!roles.includes(UserRole.EMPLOYER) && !roles.includes(UserRole.WORKER)) {
      throw new ForbiddenException('Messaging is restricted to employers and workers with a job relationship');
    }
  }

  private sanitizeMessageBody(raw: string): string {
    const cleaned = raw
      .replace(/\r\n/g, '\n')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .trim();

    if (!cleaned) {
      throw new BadRequestException('Message content cannot be blank');
    }
    if (cleaned.length > 2000) {
      throw new BadRequestException('Message cannot exceed 2000 characters');
    }
    return cleaned;
  }

  private async resolveAuthorizedRelationship(userId: string, dto: CreateConversationDto) {
    if (dto.jobApplicationId) {
      const app = await this.prisma.jobApplication.findUnique({
        where: { id: dto.jobApplicationId },
        include: {
          workerProfile: { select: { userId: true } },
          jobPosting: {
            select: {
              id: true,
              deletedAt: true,
              employerProfile: { select: { userId: true } },
            },
          },
        },
      });
      if (!app || app.jobPosting.deletedAt) {
        throw new NotFoundException('Application not found');
      }
      const employerUserId = app.jobPosting.employerProfile.userId;
      const workerUserId = app.workerProfile.userId;
      if (userId !== employerUserId && userId !== workerUserId) {
        throw new ForbiddenException('You are not part of this application');
      }
      const otherUserId = userId === employerUserId ? workerUserId : employerUserId;
      return {
        otherUserId,
        jobPostingId: app.jobPosting.id,
        jobApplicationId: app.id,
      };
    }

    if (dto.hireId) {
      const hire = await this.prisma.hire.findUnique({
        where: { id: dto.hireId },
        include: {
          jobApplication: { select: { id: true, jobPostingId: true } },
        },
      });
      if (!hire) {
        throw new NotFoundException('Hire record not found');
      }
      if (userId !== hire.employerUserId && userId !== hire.workerUserId) {
        throw new ForbiddenException('You are not part of this hire');
      }
      const otherUserId = userId === hire.employerUserId ? hire.workerUserId : hire.employerUserId;
      return {
        otherUserId,
        jobPostingId: hire.jobApplication.jobPostingId,
        jobApplicationId: hire.jobApplication.id,
      };
    }

    if (dto.recipientUserId) {
      if (dto.recipientUserId === userId) {
        throw new BadRequestException('Cannot create a conversation with yourself');
      }

      const app = await this.prisma.jobApplication.findFirst({
        where: {
          ...(dto.jobPostingId ? { jobPostingId: dto.jobPostingId } : {}),
          jobPosting: { deletedAt: null },
          OR: [
            {
              workerProfile: { userId },
              jobPosting: { employerProfile: { userId: dto.recipientUserId } },
            },
            {
              workerProfile: { userId: dto.recipientUserId },
              jobPosting: { employerProfile: { userId } },
            },
          ],
        },
        orderBy: { appliedAt: 'desc' },
        select: { id: true, jobPostingId: true },
      });

      if (app) {
        return {
          otherUserId: dto.recipientUserId,
          jobPostingId: app.jobPostingId,
          jobApplicationId: app.id,
        };
      }

      const hire = await this.prisma.hire.findFirst({
        where: {
          ...(dto.jobPostingId ? { jobApplication: { jobPostingId: dto.jobPostingId } } : {}),
          OR: [
            { employerUserId: userId, workerUserId: dto.recipientUserId },
            { employerUserId: dto.recipientUserId, workerUserId: userId },
          ],
        },
        include: { jobApplication: { select: { id: true, jobPostingId: true } } },
        orderBy: { hiredAt: 'desc' },
      });

      if (hire) {
        return {
          otherUserId: dto.recipientUserId,
          jobPostingId: hire.jobApplication.jobPostingId,
          jobApplicationId: hire.jobApplication.id,
        };
      }

      throw new ForbiddenException(
        'Conversations can only be started when an active application or hiring relationship exists',
      );
    }

    throw new BadRequestException('Provide jobApplicationId, hireId, or recipientUserId');
  }

  async createOrGetConversation(userId: string, roles: UserRole[], dto: CreateConversationDto) {
    this.assertEmployerOrWorkerRole(roles);
    const { otherUserId, jobPostingId, jobApplicationId } = await this.resolveAuthorizedRelationship(userId, dto);

    const recipient = await this.prisma.user.findUnique({
      where: { id: otherUserId },
      select: { id: true, deletedAt: true, status: true },
    });
    if (!recipient || recipient.deletedAt || recipient.status === UserStatus.BANNED) {
      throw new NotFoundException('Recipient account is unavailable');
    }

    const existing = await this.prisma.conversation.findFirst({
      where: {
        jobPostingId,
        AND: [
          { participants: { some: { userId } } },
          { participants: { some: { userId: otherUserId } } },
        ],
      },
      include: this.conversationInclude,
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      const updated =
        !existing.jobApplicationId && jobApplicationId
          ? await this.prisma.conversation.update({
              where: { id: existing.id },
              data: { jobApplicationId },
              include: this.conversationInclude,
            })
          : existing;
      return {
        conversation: await this.formatConversation(updated, userId),
        created: false,
      };
    }

    const created = await this.prisma.conversation.create({
      data: {
        jobPostingId,
        jobApplicationId,
        participants: {
          create: [{ userId }, { userId: otherUserId }],
        },
      },
      include: this.conversationInclude,
    });

    const formattedForCaller = await this.formatConversation(created, userId);
    const formattedForRecipient = await this.formatConversation(created, otherUserId);

    this.realtime.emitToUser(otherUserId, 'conversation:created', {
      conversation: formattedForRecipient,
    });

    return {
      conversation: formattedForCaller,
      created: true,
    };
  }

  async listConversations(userId: string, roles: UserRole[], query: ListConversationsDto) {
    this.assertEmployerOrWorkerRole(roles);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.q?.trim();

    const where: Prisma.ConversationWhereInput = {
      participants: { some: { userId } },
      ...(search
        ? {
            OR: [
              { jobPosting: { title: { contains: search, mode: 'insensitive' } } },
              {
                participants: {
                  some: {
                    userId: { not: userId },
                    user: {
                      OR: [
                        { displayName: { contains: search, mode: 'insensitive' } },
                        { employerProfile: { displayName: { contains: search, mode: 'insensitive' } } },
                        { workerProfile: { displayName: { contains: search, mode: 'insensitive' } } },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.conversation.findMany({
        where,
        include: this.conversationInclude,
        orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.conversation.count({ where }),
    ]);

    const items = await Promise.all(rows.map((row) => this.formatConversation(row, userId)));
    const totalUnreadMessages = items.reduce((sum, item) => sum + item.unreadCount, 0);

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      totalUnreadMessages,
    };
  }

  async getUnreadMessageCount(userId: string, roles: UserRole[]) {
    if (!roles.includes(UserRole.EMPLOYER) && !roles.includes(UserRole.WORKER)) {
      return { unreadMessages: 0 };
    }

    const participations = await this.prisma.conversationParticipant.findMany({
      where: { userId },
      select: { conversationId: true, lastReadAt: true },
    });

    if (participations.length === 0) {
      return { unreadMessages: 0 };
    }

    const counts = await Promise.all(
      participations.map((p) =>
        this.prisma.message.count({
          where: {
            conversationId: p.conversationId,
            senderUserId: { not: userId },
            deletedAt: null,
            ...(p.lastReadAt ? { sentAt: { gt: p.lastReadAt } } : {}),
          },
        }),
      ),
    );

    return {
      unreadMessages: counts.reduce((sum, n) => sum + n, 0),
    };
  }

  async getMessages(userId: string, roles: UserRole[], conversationId: string, query: ListMessagesDto) {
    this.assertEmployerOrWorkerRole(roles);
    const conversation = await this.assertParticipant(conversationId, userId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const where: Prisma.MessageWhereInput = {
      conversationId,
      deletedAt: null,
    };

    const [messagesDesc, total] = await Promise.all([
      this.prisma.message.findMany({
        where,
        orderBy: { sentAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          conversationId: true,
          senderUserId: true,
          body: true,
          isSystemMessage: true,
          sentAt: true,
        },
      }),
      this.prisma.message.count({ where }),
    ]);

    const otherParticipant = conversation.participants.find((p) => p.userId !== userId);
    const otherLastReadAt = otherParticipant?.lastReadAt ?? null;

    // Return messages in ascending chronological order for natural chat rendering
    const items = [...messagesDesc].reverse().map((msg) => ({
      ...msg,
      isMine: msg.senderUserId === userId,
      isReadByOther:
        msg.senderUserId === userId && otherLastReadAt !== null
          ? msg.sentAt.getTime() <= otherLastReadAt.getTime()
          : false,
    }));

    return {
      conversation: await this.formatConversation(conversation, userId),
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasMore: page * limit < total,
    };
  }

  async sendMessage(userId: string, roles: UserRole[], conversationId: string, dto: SendMessageDto) {
    this.assertEmployerOrWorkerRole(roles);
    const conversation = await this.assertParticipant(conversationId, userId);

    if (conversation.isClosed) {
      throw new ForbiddenException('This conversation is closed and no longer accepts new messages');
    }

    const body = this.sanitizeMessageBody(dto.body);

    const otherParticipant = conversation.participants.find((p) => p.userId !== userId);
    if (!otherParticipant || otherParticipant.user.deletedAt || otherParticipant.user.status === UserStatus.BANNED) {
      throw new ForbiddenException('The other participant account is unavailable');
    }

    // Anti-spam rate limit (per user per minute)
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
    const recentCount = await this.prisma.message.count({
      where: {
        senderUserId: userId,
        sentAt: { gte: oneMinuteAgo },
      },
    });
    if (recentCount >= MAX_MESSAGES_PER_MINUTE) {
      throw new HttpException(
        'Message rate limit exceeded. Please wait before sending more messages.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Duplicate message burst check
    const lastMessage = await this.prisma.message.findFirst({
      where: { conversationId, senderUserId: userId, deletedAt: null },
      orderBy: { sentAt: 'desc' },
      select: { body: true, sentAt: true },
    });
    if (
      lastMessage &&
      lastMessage.body === body &&
      Date.now() - lastMessage.sentAt.getTime() < DUPLICATE_BURST_WINDOW_MS
    ) {
      throw new BadRequestException('Duplicate message detected. Please avoid sending identical rapid messages.');
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderUserId: userId,
          body,
          isSystemMessage: false,
        },
        select: {
          id: true,
          conversationId: true,
          senderUserId: true,
          body: true,
          isSystemMessage: true,
          sentAt: true,
        },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: created.sentAt },
      });

      await tx.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { lastReadAt: created.sentAt },
      });

      return created;
    });

    const senderParticipant = conversation.participants.find((p) => p.userId === userId);
    const senderName =
      senderParticipant?.user.displayName ||
      senderParticipant?.user.employerProfile?.displayName ||
      senderParticipant?.user.workerProfile?.displayName ||
      'LabourLens User';

    const payloadForSender = {
      ...message,
      isMine: true,
      isReadByOther: false,
    };

    const payloadForRecipient = {
      ...message,
      isMine: false,
      isReadByOther: false,
    };

    this.realtime.emitToUser(userId, 'message:new', {
      conversationId,
      message: payloadForSender,
    });
    this.realtime.emitToUser(otherParticipant.userId, 'message:new', {
      conversationId,
      message: payloadForRecipient,
    });

    const recipientRoles = otherParticipant.user.roleAssignments.map((r) => r.role.code);
    const recipientMessagesUrl = recipientRoles.includes(UserRole.EMPLOYER)
      ? `/employer/messages?conversationId=${conversationId}`
      : `/worker/messages?conversationId=${conversationId}`;

    await this.notifications.createNotification({
      recipientUserId: otherParticipant.userId,
      type: NotificationType.NEW_MESSAGE,
      title: `New message from ${senderName}`,
      body: body.length > 140 ? `${body.slice(0, 137)}...` : body,
      payload: {
        conversationId,
        messageId: message.id,
        jobPostingId: conversation.jobPostingId,
        actionUrl: recipientMessagesUrl,
      },
    });

    const unreadStats = await this.getUnreadMessageCount(
      otherParticipant.userId,
      otherParticipant.user.roleAssignments.map((r) => r.role.code as UserRole),
    );
    this.realtime.emitToUser(otherParticipant.userId, 'message:unread_count', unreadStats);

    return payloadForSender;
  }

  async markConversationRead(userId: string, roles: UserRole[], conversationId: string) {
    this.assertEmployerOrWorkerRole(roles);
    const conversation = await this.assertParticipant(conversationId, userId);
    const now = new Date();

    await this.prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: now },
    });

    const otherParticipant = conversation.participants.find((p) => p.userId !== userId);
    if (otherParticipant) {
      this.realtime.emitToUser(otherParticipant.userId, 'conversation:read', {
        conversationId,
        readByUserId: userId,
        readAt: now.toISOString(),
      });
    }

    const unreadStats = await this.getUnreadMessageCount(userId, roles);
    this.realtime.emitToUser(userId, 'message:unread_count', unreadStats);

    return {
      success: true,
      conversationId,
      readAt: now,
      unreadMessages: unreadStats.unreadMessages,
    };
  }

  async reportConversation(
    userId: string,
    roles: UserRole[],
    conversationId: string,
    dto: ReportConversationDto,
  ) {
    this.assertEmployerOrWorkerRole(roles);
    const conversation = await this.assertParticipant(conversationId, userId);

    if (dto.messageId) {
      const msg = await this.prisma.message.findFirst({
        where: { id: dto.messageId, conversationId, deletedAt: null },
        select: { id: true },
      });
      if (!msg) {
        throw new NotFoundException('Reported message was not found in this conversation');
      }
    }

    const recentReport = await this.prisma.complaint.findFirst({
      where: {
        complainantUserId: userId,
        conversationId,
        status: 'OPEN',
        createdAt: { gte: new Date(Date.now() - 5 * 60 * 1000) },
      },
      select: { id: true },
    });
    if (recentReport) {
      throw new ConflictException('You already have an open report for this conversation');
    }

    const otherParticipant = conversation.participants.find((p) => p.userId !== userId);

    const complaint = await this.prisma.$transaction(async (tx) => {
      const created = await tx.complaint.create({
        data: {
          complainantUserId: userId,
          accusedUserId: otherParticipant?.userId ?? null,
          jobPostingId: conversation.jobPostingId,
          conversationId,
          messageId: dto.messageId ?? null,
          category: dto.category,
          severity: dto.severity ?? SeverityLevel.MEDIUM,
          description: dto.description.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actionVerb: 'CONVERSATION_REPORTED',
          targetEntityType: 'Complaint',
          targetEntityId: created.id,
          sanitizedChangesJson: {
            conversationId,
            messageId: dto.messageId ?? null,
            category: dto.category,
          },
        },
      });

      return created;
    });

    await this.notifications.createNotification({
      recipientUserId: userId,
      type: NotificationType.COMPLAINT_UPDATED,
      title: 'Safety report submitted',
      body: 'Your conversation report was received and queued for trust and safety review.',
      payload: {
        complaintId: complaint.id,
        conversationId,
        actionUrl: '/notifications',
      },
    });

    return {
      success: true,
      complaintId: complaint.id,
      status: complaint.status,
      message: 'Your report has been logged for review.',
    };
  }

  async listEligibleContacts(userId: string, roles: UserRole[]) {
    this.assertEmployerOrWorkerRole(roles);

    const [workerApps, employerApps] = await Promise.all([
      roles.includes(UserRole.WORKER)
        ? this.prisma.jobApplication.findMany({
            where: {
              workerProfile: { userId },
              jobPosting: { deletedAt: null },
            },
            include: {
              jobPosting: {
                select: {
                  id: true,
                  title: true,
                  status: true,
                  employerProfile: {
                    select: { userId: true, displayName: true, profilePictureUrl: true, isVerified: true },
                  },
                },
              },
            },
            orderBy: { updatedAt: 'desc' },
            take: 50,
          })
        : Promise.resolve([]),
      roles.includes(UserRole.EMPLOYER)
        ? this.prisma.jobApplication.findMany({
            where: {
              jobPosting: { employerProfile: { userId }, deletedAt: null },
            },
            include: {
              jobPosting: { select: { id: true, title: true, status: true } },
              workerProfile: {
                select: { userId: true, displayName: true, profilePictureUrl: true, headline: true },
              },
            },
            orderBy: { updatedAt: 'desc' },
            take: 50,
          })
        : Promise.resolve([]),
    ]);

    const workerSide = workerApps.map((app) => ({
      jobApplicationId: app.id,
      applicationStatus: app.status,
      jobPostingId: app.jobPosting.id,
      jobTitle: app.jobPosting.title,
      otherUser: {
        id: app.jobPosting.employerProfile.userId,
        displayName: app.jobPosting.employerProfile.displayName,
        profilePictureUrl: app.jobPosting.employerProfile.profilePictureUrl,
        role: 'EMPLOYER',
        isVerified: app.jobPosting.employerProfile.isVerified,
      },
    }));

    const employerSide = employerApps.map((app) => ({
      jobApplicationId: app.id,
      applicationStatus: app.status,
      jobPostingId: app.jobPosting.id,
      jobTitle: app.jobPosting.title,
      otherUser: {
        id: app.workerProfile.userId,
        displayName: app.workerProfile.displayName,
        profilePictureUrl: app.workerProfile.profilePictureUrl,
        role: 'WORKER',
        headline: app.workerProfile.headline,
      },
    }));

    return [...employerSide, ...workerSide];
  }

  private async assertParticipant(conversationId: string, userId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        participants: { some: { userId } },
      },
      include: this.conversationInclude,
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    return conversation;
  }

  private async formatConversation(
    conversation: Prisma.ConversationGetPayload<{ include: typeof MessagingService.prototype.conversationInclude }>,
    viewerUserId: string,
  ) {
    const viewerParticipant = conversation.participants.find((p) => p.userId === viewerUserId);
    const otherParticipant = conversation.participants.find((p) => p.userId !== viewerUserId);

    const unreadCount = viewerParticipant
      ? await this.prisma.message.count({
          where: {
            conversationId: conversation.id,
            senderUserId: { not: viewerUserId },
            deletedAt: null,
            ...(viewerParticipant.lastReadAt ? { sentAt: { gt: viewerParticipant.lastReadAt } } : {}),
          },
        })
      : 0;

    const otherUser = otherParticipant?.user;
    const isOtherEmployer =
      conversation.jobPosting?.employerProfile?.userId === otherUser?.id ||
      otherUser?.roleAssignments.some((r) => r.role.code === UserRole.EMPLOYER);

    const displayName =
      otherUser?.displayName ||
      (isOtherEmployer ? otherUser?.employerProfile?.displayName : otherUser?.workerProfile?.displayName) ||
      otherUser?.employerProfile?.displayName ||
      otherUser?.workerProfile?.displayName ||
      'LabourLens Member';

    const profilePictureUrl =
      otherUser?.profilePictureUrl ||
      otherUser?.employerProfile?.profilePictureUrl ||
      otherUser?.workerProfile?.profilePictureUrl ||
      null;

    return {
      id: conversation.id,
      jobPostingId: conversation.jobPostingId,
      jobApplicationId: conversation.jobApplicationId,
      isClosed: conversation.isClosed,
      lastMessageAt: conversation.lastMessageAt,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      unreadCount,
      myLastReadAt: viewerParticipant?.lastReadAt ?? null,
      jobPosting: conversation.jobPosting
        ? {
            id: conversation.jobPosting.id,
            title: conversation.jobPosting.title,
            status: conversation.jobPosting.status,
          }
        : null,
      jobApplication: conversation.jobApplication
        ? {
            id: conversation.jobApplication.id,
            status: conversation.jobApplication.status,
          }
        : null,
      otherParticipant: otherUser
        ? {
            id: otherUser.id,
            displayName,
            profilePictureUrl,
            role: isOtherEmployer ? 'EMPLOYER' : 'WORKER',
            isVerified: Boolean(otherUser.employerProfile?.isVerified),
            lastReadAt: otherParticipant?.lastReadAt ?? null,
          }
        : null,
      lastMessage: conversation.messages[0] ?? null,
    };
  }
}
