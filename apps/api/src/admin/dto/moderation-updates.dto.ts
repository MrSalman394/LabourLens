import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { ComplaintStatus, VerificationStatus } from '@prisma/client';

export class UpdateComplaintStatusDto {
  @IsEnum(ComplaintStatus)
  status!: ComplaintStatus;

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  note?: string;
}

export class UpdateVerificationStatusDto {
  @IsEnum(VerificationStatus)
  status!: VerificationStatus;

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  notes?: string;
}
