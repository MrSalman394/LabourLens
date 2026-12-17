import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { ApplicationStatus, EngagementType, PayPeriod } from '@prisma/client';

export class SubmitApplicationDto {
  @IsOptional()
  @IsString()
  @Length(0, 1500)
  coverMessage?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedPayMinor?: number;
}

export class ReviewApplicationDto {
  @IsEnum({
    VIEWED: ApplicationStatus.VIEWED,
    SHORTLISTED: ApplicationStatus.SHORTLISTED,
    INTERVIEW_SCHEDULED: ApplicationStatus.INTERVIEW_SCHEDULED,
    ACCEPTED: ApplicationStatus.ACCEPTED,
    REJECTED: ApplicationStatus.REJECTED,
  })
  status!: ApplicationStatus;

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  note?: string;

  @IsOptional()
  @IsDateString()
  meetingAt?: string;
}

export class ProposeHiringDto {
  @IsEnum(EngagementType)
  agreedEngagementType!: EngagementType;

  @IsEnum(PayPeriod)
  agreedPayPeriod!: PayPeriod;

  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  agreedPayMinor!: number;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class WorkerHireResponseDto {
  @IsEnum({ ACCEPTED: 'ACCEPTED', REJECTED: 'REJECTED' })
  status!: 'ACCEPTED' | 'REJECTED';
}

export class ConfirmHiringDto {
  @IsEnum(EngagementType)
  agreedEngagementType!: EngagementType;

  @IsEnum(PayPeriod)
  agreedPayPeriod!: PayPeriod;

  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  agreedPayMinor!: number;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

