import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsOptional,
  IsString, IsUUID, Length, Max, Min,
} from 'class-validator';
import { EngagementType, PayPeriod } from '@prisma/client';

export class JobRequirementDto {
  @IsString()
  @Length(2, 255)
  description!: string;

  @IsOptional()
  @IsUUID()
  skillId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  minimumExperienceMonths?: number;

  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;
}

export class CreateJobDto {
  @IsString()
  @Length(3, 200)
  title!: string;

  @IsUUID()
  categoryId!: string;

  @IsString()
  @Length(20, 10000)
  description!: string;

  @IsEnum(EngagementType)
  engagementType!: EngagementType;

  @IsEnum(PayPeriod)
  payPeriod!: PayPeriod;

  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  payMinMinor!: number;

  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  payMaxMinor!: number;

  @IsUUID()
  addressId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  requiredWorkersCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  requiredExperienceMonths?: number;

  @IsOptional()
  @IsDateString()
  startDateOptional?: string;

  @IsOptional()
  @IsString()
  @Length(2, 120)
  durationDescription?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsString({ each: true })
  workSchedule?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  qualifications?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  benefits?: string[];

  @IsOptional()
  @IsString()
  @Length(0, 5000)
  requirementsText?: string;

  @IsOptional()
  @IsString()
  @IsEnum({ LIVE_IN: 'LIVE_IN', LIVE_OUT: 'LIVE_OUT', EITHER: 'EITHER' })
  liveInPreference?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  requirements?: JobRequirementDto[];
}

export class UpdateJobDto extends CreateJobDto {}

export class ListJobsQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  locality?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minPayMinor?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPayMinor?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minExperienceMonths?: number;

  @IsOptional()
  @IsString()
  schedule?: string;

  @IsOptional()
  @IsEnum(EngagementType)
  engagementType?: EngagementType;

  @IsOptional()
  @IsEnum({ createdAt: 'createdAt', payMinMinor: 'payMinMinor', title: 'title' })
  sortBy?: 'createdAt' | 'payMinMinor' | 'title';

  @IsOptional()
  @IsEnum({ asc: 'asc', desc: 'desc' })
  sortOrder?: 'asc' | 'desc';

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class TransitionJobDto {
  @IsEnum({ PUBLISHED: 'PUBLISHED', PAUSED: 'PAUSED', FILLED: 'FILLED', CLOSED: 'CLOSED', CANCELLED: 'CANCELLED' })
  status!: 'PUBLISHED' | 'PAUSED' | 'FILLED' | 'CLOSED' | 'CANCELLED';
}
