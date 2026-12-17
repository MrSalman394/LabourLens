import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/auth.interfaces';
import { AdminService } from './admin.service';
import { ListAdminUsersDto } from './dto/list-admin-users.dto';
import { UpdateComplaintStatusDto, UpdateVerificationStatusDto } from './dto/moderation-updates.dto';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  listUsers(@Query() query: ListAdminUsersDto) {
    return this.adminService.listUsers(query);
  }

  @Patch('complaints/:id/status')
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  updateComplaintStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateComplaintStatusDto,
  ) {
    return this.adminService.updateComplaintStatus(user.id, id, dto);
  }

  @Patch('verifications/:id/status')
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  updateVerificationStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVerificationStatusDto,
  ) {
    return this.adminService.updateVerificationStatus(user.id, id, dto);
  }
}
