import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class AccountActionDto {
  @IsString()
  @IsNotEmpty({ message: 'Current password is required to confirm this action' })
  currentPassword!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
