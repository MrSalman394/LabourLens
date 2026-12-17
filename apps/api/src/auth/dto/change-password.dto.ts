import { IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(64)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^~_-]).*$/, {
    message: 'New password must include uppercase, lowercase, number, and special character',
  })
  newPassword!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(64)
  confirmNewPassword!: string;
}
