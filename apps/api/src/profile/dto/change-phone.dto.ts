import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class ChangePhoneDto {
  @IsString()
  @Matches(/^(\+92|0)?3[0-9]{9}$/, {
    message: 'Must be a valid Pakistan mobile number (e.g., +923001234567 or 03001234567)',
  })
  @MaxLength(32)
  newPhone!: string;

  @IsString()
  @IsNotEmpty({ message: 'Current password is required to change phone number' })
  currentPassword!: string;
}
