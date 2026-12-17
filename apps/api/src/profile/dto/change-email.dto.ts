import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ChangeEmailDto {
  @IsEmail({}, { message: 'Must be a valid email address' })
  @MaxLength(320)
  newEmail!: string;

  @IsString()
  @IsNotEmpty({ message: 'Current password is required to change email' })
  currentPassword!: string;
}
