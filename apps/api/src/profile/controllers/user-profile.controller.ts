import {
  Controller,
  Get,
  Patch,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../auth/interfaces/auth.interfaces';
import { UserProfileService } from '../services/user-profile.service';
import { UpdatePersonalProfileDto } from '../dto/update-personal-profile.dto';
import { ChangePasswordDto } from '../../auth/dto/change-password.dto';
import { ChangeEmailDto } from '../dto/change-email.dto';
import { ChangePhoneDto } from '../dto/change-phone.dto';
import { UpdateAddressDto } from '../dto/update-address.dto';
import { UpdatePrivacySettingsDto } from '../dto/update-privacy-settings.dto';
import { UpdateNotificationPreferencesDto } from '../dto/update-notification-preferences.dto';
import { AccountActionDto } from '../dto/account-action.dto';

// Ensure uploads/avatars directory exists
const uploadsDir = path.resolve(process.cwd(), 'uploads');
const avatarsDir = path.resolve(uploadsDir, 'avatars');
if (!fs.existsSync(avatarsDir)) {
  fs.mkdirSync(avatarsDir, { recursive: true });
}

@Controller('profile')
@UseGuards(JwtAuthGuard)
export class UserProfileController {
  private readonly logger = new Logger(UserProfileController.name);

  constructor(private readonly userProfileService: UserProfileService) {}

  @Get('me')
  getCompleteProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.userProfileService.getCompleteProfile(user.id);
  }

  @Put('personal')
  updatePersonalProfilePut(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePersonalProfileDto,
  ) {
    return this.userProfileService.updatePersonalProfile(user.id, dto);
  }

  @Patch('personal')
  updatePersonalProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePersonalProfileDto,
  ) {
    return this.userProfileService.updatePersonalProfile(user.id, dto);
  }

  @Post('avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          cb(null, avatarsDir);
        },
        filename: (_req, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase();
          const cleanExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
          const randomId = crypto.randomBytes(8).toString('hex');
          cb(null, `avatar-${Date.now()}-${randomId}${cleanExt}`);
        },
      }),
      limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB max
      },
      fileFilter: (_req, file, cb) => {
        const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedMimes.includes(file.mimetype)) {
          return cb(
            new BadRequestException(
              'Unsupported file type. Only JPG, JPEG, PNG, and WebP images are allowed.',
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('No image file provided for upload');
    }

    // Verify magic bytes
    const filePath = file.path;
    try {
      const buffer = fs.readFileSync(filePath);
      const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      const isPng =
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47;
      const isWebp =
        buffer[0] === 0x52 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x46 &&
        buffer[8] === 0x57 &&
        buffer[9] === 0x45 &&
        buffer[10] === 0x42 &&
        buffer[11] === 0x50;

      if (!isJpeg && !isPng && !isWebp) {
        fs.unlinkSync(filePath);
        throw new BadRequestException(
          'File signature verification failed: not a valid JPG, PNG, or WebP image.',
        );
      }
    } catch (err: any) {
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {}
      }
      throw err instanceof BadRequestException
        ? err
        : new BadRequestException('Failed to process image file');
    }

    const relativeUrl = `/uploads/avatars/${file.filename}`;
    return this.userProfileService.updateAvatar(user.id, relativeUrl);
  }

  @Delete('avatar')
  @HttpCode(HttpStatus.OK)
  removeAvatar(@CurrentUser() user: AuthenticatedUser) {
    return this.userProfileService.removeAvatar(user.id);
  }

  @Put('address')
  updateAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.userProfileService.updateAddress(user.id, dto);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.userProfileService.changePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
      dto.confirmNewPassword,
      true,
    );
  }

  @Post('change-email')
  @HttpCode(HttpStatus.OK)
  changeEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangeEmailDto,
  ) {
    return this.userProfileService.changeEmail(user.id, dto.newEmail, dto.currentPassword);
  }

  @Post('change-phone')
  @HttpCode(HttpStatus.OK)
  changePhone(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePhoneDto,
  ) {
    return this.userProfileService.changePhone(user.id, dto.newPhone, dto.currentPassword);
  }

  @Get('sessions')
  getActiveSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.userProfileService.getActiveSessions(user.id);
  }

  @Post('sessions/:id/revoke')
  @HttpCode(HttpStatus.OK)
  revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') sessionId: string,
  ) {
    return this.userProfileService.revokeSession(user.id, sessionId);
  }

  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  revokeOtherSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.userProfileService.revokeOtherSessions(user.id, user.sessionId);
  }

  @Put('privacy')
  updatePrivacyPut(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePrivacySettingsDto,
  ) {
    return this.userProfileService.updatePrivacySettings(user.id, dto);
  }

  @Patch('privacy')
  updatePrivacy(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePrivacySettingsDto,
  ) {
    return this.userProfileService.updatePrivacySettings(user.id, dto);
  }

  @Put('notifications')
  updateNotificationsPut(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.userProfileService.updateNotificationPreferences(user.id, dto);
  }

  @Patch('notifications')
  updateNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.userProfileService.updateNotificationPreferences(user.id, dto);
  }

  @Post('deactivate')
  @HttpCode(HttpStatus.OK)
  deactivateAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AccountActionDto,
  ) {
    return this.userProfileService.deactivateAccount(user.id, dto.currentPassword);
  }

  @Post('delete-request')
  @HttpCode(HttpStatus.OK)
  requestDeletion(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AccountActionDto,
  ) {
    return this.userProfileService.requestAccountDeletion(
      user.id,
      dto.currentPassword,
      dto.reason,
    );
  }
}

