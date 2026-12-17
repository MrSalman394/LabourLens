import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtPayload } from '../auth/interfaces/auth.interfaces';

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : ['http://localhost:3000', 'http://127.0.0.1:3000'];

@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token = this.extractToken(client);
      if (!token) {
        client.disconnect(true);
        return;
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
      if (!payload?.sub) {
        client.disconnect(true);
        return;
      }

      if (payload.sid) {
        const session = await this.prisma.authSession.findUnique({
          where: { id: payload.sid },
          select: { userId: true, revokedAt: true, expiresAt: true },
        });
        if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) {
          client.disconnect(true);
          return;
        }
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: { roleAssignments: { include: { role: true } } },
      });

      if (!user || user.deletedAt) {
        client.disconnect(true);
        return;
      }

      if ((payload.passwordChangedAt ?? 0) !== (user.passwordChangedAt?.getTime() ?? 0)) {
        client.disconnect(true);
        return;
      }

      if (
        user.status === UserStatus.BANNED ||
        user.status === UserStatus.SUSPENDED ||
        user.status === UserStatus.DEACTIVATED
      ) {
        client.disconnect(true);
        return;
      }

      const roles = user.roleAssignments.map((a) => a.role.code);
      client.data.userId = user.id;
      client.data.roles = roles;

      await client.join(this.userRoom(user.id));
      client.emit('realtime:connected', { userId: user.id });
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    if (client.data?.userId) {
      this.logger.debug(`Realtime socket disconnected for user ${client.data.userId}`);
    }
  }

  @SubscribeMessage('conversation:typing')
  async handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string; isTyping?: boolean },
  ): Promise<void> {
    const userId = client.data?.userId as string | undefined;
    if (!userId || !payload?.conversationId || typeof payload.conversationId !== 'string') {
      return;
    }

    const participants = await this.prisma.conversationParticipant.findMany({
      where: { conversationId: payload.conversationId },
      select: { userId: true },
    });

    if (!participants.some((p) => p.userId === userId)) {
      return;
    }

    for (const participant of participants) {
      if (participant.userId !== userId) {
        this.emitToUser(participant.userId, 'conversation:typing', {
          conversationId: payload.conversationId,
          userId,
          isTyping: Boolean(payload.isTyping),
        });
      }
    }
  }

  emitToUser(userId: string, event: string, data: unknown): void {
    this.server?.to(this.userRoom(userId)).emit(event, data);
  }

  emitToUsers(userIds: string[], event: string, data: unknown): void {
    for (const userId of new Set(userIds)) {
      this.emitToUser(userId, event, data);
    }
  }

  private userRoom(userId: string): string {
    return `user:${userId}`;
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const authHeader = client.handshake.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }

    const cookies = parseCookieHeader(client.handshake.headers?.cookie);
    return cookies['labourlens_access_token'] || cookies['accessToken'] || null;
  }
}
