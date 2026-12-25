import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JobStatus, UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/auth.interfaces';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateJobDto, ListJobsQueryDto, TransitionJobDto, UpdateJobDto } from './dto/job.dto';
import { JobsService } from './jobs.service';
import { ProposeHiringDto, ReviewApplicationDto, SubmitApplicationDto, WorkerHireResponseDto } from './dto/application.dto';

@Controller('jobs')
@UseGuards(JwtAuthGuard, RolesGuard)
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Post(':id/applications')
  @Roles(UserRole.WORKER)
  apply(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: SubmitApplicationDto) {
    return this.jobs.apply(user.id, id, dto);
  }

  @Get('applications/me')
  @Roles(UserRole.WORKER)
  myApplications(@CurrentUser() user: AuthenticatedUser) {
    return this.jobs.myApplications(user.id);
  }

  @Get('applications/:id')
  @Roles(UserRole.WORKER, UserRole.EMPLOYER)
  applicationDetail(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.jobs.applicationDetail(user.id, id);
  }

  @Delete('applications/:id')
  @Roles(UserRole.WORKER)
  withdraw(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.jobs.withdraw(user.id, id);
  }

  @Get(':jobId/applications')
  @Roles(UserRole.EMPLOYER)
  employerApplications(@CurrentUser() user: AuthenticatedUser, @Param('jobId') jobId: string) {
    return this.jobs.employerApplications(user.id, jobId);
  }

  @Patch('applications/:id/review')
  @Roles(UserRole.EMPLOYER)
  reviewApplication(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: ReviewApplicationDto) {
    return this.jobs.reviewApplication(user.id, id, dto);
  }

  @Post('applications/:id/hire')
  @Roles(UserRole.EMPLOYER)
  proposeHiring(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: ProposeHiringDto) {
    return this.jobs.proposeHiring(user.id, id, dto);
  }

  @Patch('hires/:id/respond')
  @Roles(UserRole.WORKER)
  workerRespondToHire(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: WorkerHireResponseDto) {
    return this.jobs.workerRespondToHire(user.id, id, dto);
  }

  @Get('hires/me')
  @Roles(UserRole.WORKER, UserRole.EMPLOYER)
  myHires(@CurrentUser() user: AuthenticatedUser) {
    return this.jobs.myHires(user.id);
  }

  @Public()
  @Get()
  list(@Query() query: ListJobsQueryDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.jobs.list(query, user?.id);
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.jobs.findOne(id, user?.id, user?.roles?.includes(UserRole.EMPLOYER) ? UserRole.EMPLOYER : undefined);
  }

  @Post()
  @Roles(UserRole.EMPLOYER)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateJobDto) {
    return this.jobs.create(user.id, dto);
  }

  @Get('employer/mine')
  @Roles(UserRole.EMPLOYER)
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.jobs.mine(user.id);
  }

  @Get('employer/:id')
  @Roles(UserRole.EMPLOYER)
  employerJob(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.jobs.employerJobDetail(user.id, id);
  }

  @Get('employer/:id/stats')
  @Roles(UserRole.EMPLOYER)
  stats(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.jobs.stats(user.id, id);
  }

  @Put(':id')
  @Roles(UserRole.EMPLOYER)
  update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateJobDto) {
    return this.jobs.update(user.id, id, dto);
  }

  @Patch(':id/status')
  @Roles(UserRole.EMPLOYER)
  transition(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: TransitionJobDto) {
    return this.jobs.transition(user.id, id, dto.status as JobStatus);
  }

  @Delete(':id')
  @Roles(UserRole.EMPLOYER)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.jobs.removeDraft(user.id, id);
  }

  @Get('saved/me')
  @Roles(UserRole.WORKER)
  saved(@CurrentUser() user: AuthenticatedUser) {
    return this.jobs.saved(user.id);
  }

  @Post(':id/save')
  @Roles(UserRole.WORKER)
  save(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.jobs.save(user.id, id);
  }

  @Delete(':id/save')
  @Roles(UserRole.WORKER)
  unsave(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.jobs.unsave(user.id, id);
  }
}
