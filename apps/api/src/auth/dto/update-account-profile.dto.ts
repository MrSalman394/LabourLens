import { IsIn, IsOptional, IsString, IsUrl, Length } from 'class-validator';

export class UpdateAccountProfileDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  displayName?: string;

  @IsOptional()
  @IsIn(['ur-PK', 'en-PK'])
  preferredLocale?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  profilePictureUrl?: string | null;
}
