import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/auth.interfaces';
import { MessagingService } from './messaging.service';
import {
  CreateConversationDto,
  ListConversationsDto,
  ListMessagesDto,
  ReportConversationDto,
  SendMessageDto,
} from './dto/messaging.dto';

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class MessagingController {
  constructor(private readonly messagingService: MessagingService) {}

  @Post()
  createOrGet(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateConversationDto) {
    return this.messagingService.createOrGetConversation(user.id, user.roles, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListConversationsDto) {
    return this.messagingService.listConversations(user.id, user.roles, query);
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.messagingService.getUnreadMessageCount(user.id, user.roles);
  }

  @Get('eligible')
  eligible(@CurrentUser() user: AuthenticatedUser) {
    return this.messagingService.listEligibleContacts(user.id, user.roles);
  }

  @Get(':id/messages')
  messages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListMessagesDto,
  ) {
    return this.messagingService.getMessages(user.id, user.roles, id, query);
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagingService.sendMessage(user.id, user.roles, id, dto);
  }

  @Post(':id/read')
  markRead(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.messagingService.markConversationRead(user.id, user.roles, id);
  }

  @Post(':id/report')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportConversationDto,
  ) {
    return this.messagingService.reportConversation(user.id, user.roles, id, dto);
  }
}
