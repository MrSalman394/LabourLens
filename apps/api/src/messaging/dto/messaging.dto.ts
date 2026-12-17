import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { ComplaintCategory, SeverityLevel } from '@prisma/client';

export class CreateConversationDto {
  @IsOptional()
  @IsUUID()
  jobApplicationId?: string;

  @IsOptional()
  @IsUUID()
  hireId?: string;

  @IsOptional()
  @IsUUID()
  recipientUserId?: string;

  @IsOptional()
  @IsUUID()
  jobPostingId?: string;
}

export class ListConversationsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  q?: string;
}

export class ListMessagesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 30;
}

export class SendMessageDto {
  @IsString()
  @IsNotEmpty({ message: 'Message cannot be empty' })
  @Length(1, 2000)
  body!: string;
}

export class ReportConversationDto {
  @IsOptional()
  @IsUUID()
  messageId?: string;

  @IsEnum(ComplaintCategory)
  category!: ComplaintCategory;

  @IsOptional()
  @IsEnum(SeverityLevel)
  severity?: SeverityLevel = SeverityLevel.MEDIUM;

  @IsString()
  @IsNotEmpty()
  @Length(10, 1500)
  description!: string;
}
