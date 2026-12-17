import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class UpdatePrivacySettingsDto {
  @IsOptional()
  @IsBoolean()
  hideExactAddress?: boolean;

  @IsOptional()
  @IsIn(['PUBLIC', 'REGISTERED_USERS_ONLY', 'PRIVATE'])
  profileVisibility?: string;

  @IsOptional()
  @IsBoolean()
  hideContactInfo?: boolean;

  @IsOptional()
  @IsBoolean()
  showBio?: boolean;

  @IsOptional()
  @IsBoolean()
  showRates?: boolean;

  @IsOptional()
  @IsBoolean()
  showExperience?: boolean;
}
