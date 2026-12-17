import { IsIn, IsISO8601, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class UpdatePersonalProfileDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @IsOptional()
  @IsIn(['ur-PK', 'en-PK'])
  preferredLocale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  gender?: string;

  @IsOptional()
  @IsISO8601()
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  headline?: string;
}
