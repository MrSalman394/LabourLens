import {
  IsArray,
  IsOptional,
  IsString,
  Min,
  IsEnum,
  IsInt,
  ArrayMaxSize,
  IsUUID,
  Max,
  IsIn,
} from 'class-validator';
import { EngagementType } from '@prisma/client';

export class ManageEmployerPreferencesDto {
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  @ArrayMaxSize(20)
  preferredCategoryIds?: string[];

  @IsOptional()
  @IsArray()
  @IsEnum(EngagementType, { each: true })
  preferredEngagementTypes?: EngagementType[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  minExperienceMonths?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredLanguages?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  budgetMaxMinor?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  budgetMinMinor?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsIn(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], { each: true })
  preferredWorkSchedule?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  preferredCities?: string[];

  @IsOptional()
  @IsIn(['LIVE_IN', 'LIVE_OUT', 'EITHER'])
  liveInPreference?: string;
}
