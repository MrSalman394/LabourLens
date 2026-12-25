import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, HireStatus, JobStatus, NotificationType, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateJobDto, ListJobsQueryDto, UpdateJobDto } from './dto/job.dto';
import { ProposeHiringDto, ReviewApplicationDto, SubmitApplicationDto, WorkerHireResponseDto } from './dto/application.dto';

const allowedTransitions: Record<JobStatus, JobStatus[]> = {
  DRAFT: [JobStatus.PUBLISHED, JobStatus.CANCELLED],
  PUBLISHED: [JobStatus.PAUSED, JobStatus.FILLED, JobStatus.CLOSED, JobStatus.CANCELLED],
  PAUSED: [JobStatus.PUBLISHED, JobStatus.CLOSED, JobStatus.CANCELLED],
  IN_SELECTION: [JobStatus.PAUSED, JobStatus.FILLED, JobStatus.CLOSED, JobStatus.CANCELLED],
  FILLED: [JobStatus.CLOSED, JobStatus.COMPLETED],
  COMPLETED: [],
  CLOSED: [],
  CANCELLED: [],
};

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async lockJob(tx: Prisma.TransactionClient, jobId: string) {
    const rows = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT status::text AS status
      FROM job_postings
      WHERE id = ${jobId}::uuid AND deleted_at IS NULL
      FOR UPDATE
    `;
    return rows[0] ? rows[0].status as JobStatus : null;
  }

  private async serializableTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        const retryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
        if (!retryable) throw error;
        if (attempt === 3) throw new ConflictException('Concurrent hiring activity detected; reload and try again');
      }
    }
    throw new ConflictException('Concurrent hiring activity detected; reload and try again');
  }

  private async employerProfile(userId: string) {
    const profile = await this.prisma.employerProfile.findUnique({ where: { userId } });
    if (!profile || profile.deletedAt) throw new ForbiddenException('An active employer profile is required');
    return profile;
  }

  private async assertAddressOwnership(userId: string, addressId: string) {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, ownerUserId: userId, deletedAt: null },
    });
    if (!address) throw new BadRequestException('Select a location saved on your employer account');
    return address;
  }

  private async assertSkills(categoryId: string, requirements: CreateJobDto['requirements']) {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, isActive: true } });
    if (!category) throw new BadRequestException('Select an active job category');
    if (!requirements?.length) return;
    const skillIds = requirements.map(r => r.skillId).filter((id): id is string => !!id);
    if (new Set(skillIds).size !== skillIds.length) throw new BadRequestException('A required skill may only be listed once');
    if (skillIds.length) {
      const skills = await this.prisma.skill.count({ where: { id: { in: skillIds }, categoryId, isActive: true } });
      if (skills !== skillIds.length) throw new BadRequestException('Required skills must belong to the selected category');
    }
  }

  private validatePay(dto: Pick<CreateJobDto, 'payMinMinor' | 'payMaxMinor'>) {
    if (dto.payMinMinor > dto.payMaxMinor) throw new BadRequestException('Minimum compensation cannot exceed maximum compensation');
  }

  private requirementsData(requirements: CreateJobDto['requirements'] = []) {
    return requirements.map(requirement => ({
      description: requirement.description,
      skillId: requirement.skillId || null,
      requirementType: requirement.skillId ? 'SKILL' as const : 'EXPERIENCE' as const,
      minimumExperienceMonths: requirement.minimumExperienceMonths ?? null,
      isMandatory: requirement.isMandatory ?? true,
    }));
  }

  private readonly detailInclude = {
    category: { select: { id: true, code: true, nameEn: true, nameUr: true } },
    address: { select: { id: true, city: true, locality: true, province: true } },
    employerProfile: { select: { id: true, displayName: true, businessName: true, profilePictureUrl: true, isVerified: true } },
    requirements: { include: { skill: { select: { id: true, nameEn: true, nameUr: true } } } },
    _count: { select: { applications: true } },
  } satisfies Prisma.JobPostingInclude;

  private readonly applicationInclude = {
    jobPosting: {
      include: {
        category: { select: { id: true, nameEn: true, nameUr: true } },
        address: { select: { city: true, locality: true, province: true } },
        employerProfile: { select: { id: true, userId: true, displayName: true, businessName: true, isVerified: true } },
      },
    },
    workerProfile: {
      select: {
        id: true, userId: true, displayName: true, profilePictureUrl: true, headline: true, bio: true,
        primaryCategory: { select: { nameEn: true, nameUr: true } }, experienceMonths: true, languages: true,
        expectedWageHourlyMinor: true, expectedWageDailyMinor: true, expectedWageMonthlyMinor: true,
        expectedWageProjectMinor: true,
        skills: { include: { skill: { select: { id: true, nameEn: true, nameUr: true } } } },
        experiences: { orderBy: { startedOn: 'desc' as const }, take: 10 },
        qualifications: {
          orderBy: { issuedOn: 'desc' as const },
          take: 10,
          select: {
            id: true, title: true, issuer: true, qualificationType: true,
            issuedOn: true, expiresOn: true, createdAt: true,
          },
        },
      },
    },
    events: { orderBy: { createdAt: 'asc' as const } },
    hire: true,
  } satisfies Prisma.JobApplicationInclude;

  async create(userId: string, dto: CreateJobDto) {
    const employer = await this.employerProfile(userId);
    this.validatePay(dto);
    await this.assertAddressOwnership(userId, dto.addressId);
    await this.assertSkills(dto.categoryId, dto.requirements);
    return this.prisma.jobPosting.create({
      data: {
        employerProfileId: employer.id,
        addressId: dto.addressId,
        categoryId: dto.categoryId,
        title: dto.title,
        description: dto.description,
        engagementType: dto.engagementType,
        payPeriod: dto.payPeriod,
        payMinMinor: BigInt(dto.payMinMinor),
        payMaxMinor: BigInt(dto.payMaxMinor),
        requiredWorkersCount: dto.requiredWorkersCount ?? 1,
        requiredExperienceMonths: dto.requiredExperienceMonths ?? 0,
        startDate: dto.startDateOptional ? new Date(dto.startDateOptional) : new Date(),
        startDateOptional: dto.startDateOptional ? new Date(dto.startDateOptional) : null,
        durationDescription: dto.durationDescription,
        workSchedule: dto.workSchedule ?? [],
        qualifications: dto.qualifications ?? [],
        benefits: dto.benefits ?? [],
        requirementsText: dto.requirementsText,
        liveInPreference: dto.liveInPreference,
        status: JobStatus.DRAFT,
        requirements: { create: this.requirementsData(dto.requirements) },
      },
      include: this.detailInclude,
    }).then(job => this.serialize(job));
  }

  async update(userId: string, id: string, dto: UpdateJobDto) {
    const job = await this.ownedJob(userId, id);
    if (job.status !== JobStatus.DRAFT && job.status !== JobStatus.PUBLISHED && job.status !== JobStatus.PAUSED) {
      throw new BadRequestException('This job can no longer be edited');
    }
    this.validatePay(dto);
    await this.assertAddressOwnership(userId, dto.addressId);
    await this.assertSkills(dto.categoryId, dto.requirements);
    const updated = await this.prisma.$transaction(async tx => {
      await tx.jobRequirement.deleteMany({ where: { jobPostingId: id } });
      return tx.jobPosting.update({
        where: { id },
        data: {
          addressId: dto.addressId, categoryId: dto.categoryId, title: dto.title,
          description: dto.description, engagementType: dto.engagementType, payPeriod: dto.payPeriod,
          payMinMinor: BigInt(dto.payMinMinor), payMaxMinor: BigInt(dto.payMaxMinor),
          requiredWorkersCount: dto.requiredWorkersCount ?? 1,
          requiredExperienceMonths: dto.requiredExperienceMonths ?? 0,
          startDate: dto.startDateOptional ? new Date(dto.startDateOptional) : new Date(),
          startDateOptional: dto.startDateOptional ? new Date(dto.startDateOptional) : null,
          durationDescription: dto.durationDescription, workSchedule: dto.workSchedule ?? [],
          qualifications: dto.qualifications ?? [], benefits: dto.benefits ?? [],
          requirementsText: dto.requirementsText, liveInPreference: dto.liveInPreference,
          requirements: { create: this.requirementsData(dto.requirements) },
        },
        include: this.detailInclude,
      });
    });

    if (updated.status === JobStatus.PUBLISHED || updated.status === JobStatus.IN_SELECTION || updated.status === JobStatus.PAUSED) {
      await this.notifyJobFollowers(
        id,
        userId,
        `Job updated: ${updated.title}`,
        `Details for "${updated.title}" were updated by the employer.`,
        { jobPostingId: id, actionUrl: `/jobs/${id}` },
      );
    }

    return this.serialize(updated);
  }

  async list(query: ListJobsQueryDto, userId?: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const where: Prisma.JobPostingWhereInput = {
      deletedAt: null,
      status: JobStatus.PUBLISHED,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.engagementType ? { engagementType: query.engagementType } : {}),
      ...(query.q ? { OR: [
        { title: { contains: query.q, mode: 'insensitive' } },
        { description: { contains: query.q, mode: 'insensitive' } },
        { requirements: { some: { description: { contains: query.q, mode: 'insensitive' } } } },
      ] } : {}),
      ...(query.city ? { address: { city: { equals: query.city, mode: 'insensitive' } } } : {}),
      ...(query.locality ? { address: { locality: { contains: query.locality, mode: 'insensitive' } } } : {}),
      ...(query.minPayMinor !== undefined ? { payMaxMinor: { gte: BigInt(query.minPayMinor) } } : {}),
      ...(query.maxPayMinor !== undefined ? { payMinMinor: { lte: BigInt(query.maxPayMinor) } } : {}),
      ...(query.schedule ? { workSchedule: { has: query.schedule } } : {}),
      ...(query.minExperienceMonths !== undefined ? {
        requiredExperienceMonths: { gte: query.minExperienceMonths },
      } : {}),
    };
    const [jobs, total] = await Promise.all([
      this.prisma.jobPosting.findMany({
        where,
        include: this.detailInclude,
        orderBy: { [query.sortBy ?? 'createdAt']: query.sortOrder ?? 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.jobPosting.count({ where }),
    ]);
    const saved = userId ? await this.prisma.savedJob.findMany({
      where: { userId, jobPostingId: { in: jobs.map(job => job.id) } },
      select: { jobPostingId: true },
    }) : [];
    const savedIds = new Set(saved.map(item => item.jobPostingId));
    return {
      items: jobs.map(job => ({ ...this.serialize(job), isSaved: savedIds.has(job.id) })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string, userId?: string, role?: UserRole) {
    const job = await this.prisma.jobPosting.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(role === UserRole.EMPLOYER || role === UserRole.ADMIN ? {} : { status: JobStatus.PUBLISHED }),
      },
      include: this.detailInclude,
    });
    if (!job) throw new NotFoundException('Job posting not found');
    return { ...this.serialize(job), isSaved: userId ? !!(await this.prisma.savedJob.findUnique({
      where: { userId_jobPostingId: { userId, jobPostingId: id } },
    })) : false };
  }

  async employerJobDetail(userId: string, id: string) {
    const job = await this.ownedJob(userId, id);
    const editableStatuses: JobStatus[] = [JobStatus.DRAFT, JobStatus.PUBLISHED, JobStatus.PAUSED];
    if (!editableStatuses.includes(job.status)) {
      throw new NotFoundException('Editable job posting not found');
    }
    const detailed = await this.prisma.jobPosting.findUnique({ where: { id }, include: this.detailInclude });
    if (!detailed) throw new NotFoundException('Editable job posting not found');
    return this.serialize(detailed);
  }

  async mine(userId: string) {
    const employer = await this.employerProfile(userId);
    const jobs = await this.prisma.jobPosting.findMany({
      where: { employerProfileId: employer.id, deletedAt: null },
      include: this.detailInclude,
      orderBy: { updatedAt: 'desc' },
    });
    return jobs.map(job => this.serialize(job));
  }

  async transition(userId: string, id: string, status: JobStatus) {
    const employer = await this.employerProfile(userId);
    const outcome = await this.prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status::text AS status
        FROM job_postings
        WHERE id = ${id}::uuid AND employer_profile_id = ${employer.id}::uuid AND deleted_at IS NULL
        FOR UPDATE
      `;
      const job = locked[0];
      if (!job) throw new NotFoundException('Job posting not found');
      const currentStatus = job.status as JobStatus;
      if (!allowedTransitions[currentStatus].includes(status)) {
        throw new BadRequestException(`Cannot transition job from ${currentStatus} to ${status}`);
      }
      const statusesAllowingHireResponses: JobStatus[] = [JobStatus.PUBLISHED, JobStatus.IN_SELECTION];
      if (!statusesAllowingHireResponses.includes(status)) {
        const pendingProposals = await tx.hire.count({
          where: {
            jobApplication: { jobPostingId: id },
            status: HireStatus.PENDING_WORKER_CONFIRMATION,
          },
        });
        if (pendingProposals > 0) {
          throw new ConflictException('Resolve pending hiring proposals before changing this job status');
        }
      }
      const updated = await tx.jobPosting.update({ where: { id }, data: { status }, include: this.detailInclude });
      return { previousStatus: currentStatus, job: updated };
    });
    const updated = outcome.job;
    if (outcome.previousStatus !== JobStatus.DRAFT) {
      await this.notifyJobFollowers(
        id,
        userId,
        `Job status updated: ${updated.title}`,
        `"${updated.title}" is now ${status.replaceAll('_', ' ').toLowerCase()}.`,
        { jobPostingId: id, status, actionUrl: `/jobs/${id}` },
      );
    }
    return this.serialize(updated);
  }

  async removeDraft(userId: string, id: string) {
    const job = await this.ownedJob(userId, id);
    if (job.status !== JobStatus.DRAFT) throw new BadRequestException('Only draft jobs can be deleted');
    await this.prisma.jobPosting.update({ where: { id }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  async save(userId: string, jobId: string) {
    await this.findOne(jobId, userId);
    await this.prisma.savedJob.upsert({
      where: { userId_jobPostingId: { userId, jobPostingId: jobId } },
      create: { userId, jobPostingId: jobId },
      update: {},
    });
    return { success: true, saved: true };
  }

  async unsave(userId: string, jobId: string) {
    await this.prisma.savedJob.deleteMany({ where: { userId, jobPostingId: jobId } });
    return { success: true, saved: false };
  }

  async saved(userId: string) {
    const items = await this.prisma.savedJob.findMany({
      where: { userId, jobPosting: { status: JobStatus.PUBLISHED, deletedAt: null } },
      include: { jobPosting: { include: this.detailInclude } },
      orderBy: { createdAt: 'desc' },
    });
    return items.map(({ jobPosting }) => ({ ...this.serialize(jobPosting), isSaved: true }));
  }

  async stats(userId: string, id: string) {
    const job = await this.ownedJob(userId, id);
    const [applications, saved] = await Promise.all([
      this.prisma.jobApplication.count({ where: { jobPostingId: id } }),
      this.prisma.savedJob.count({ where: { jobPostingId: id } }),
    ]);
    return { jobId: job.id, status: job.status, applications, saves: saved, createdAt: job.createdAt };
  }

  async apply(userId: string, jobId: string, dto: SubmitApplicationDto) {
    const worker = await this.prisma.workerProfile.findUnique({ where: { userId } });
    if (!worker || worker.deletedAt) throw new ForbiddenException('An active worker profile is required');
    try {
      const outcome = await this.prisma.$transaction(async tx => {
        const locked = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT status::text AS status
          FROM job_postings
          WHERE id = ${jobId}::uuid AND deleted_at IS NULL
          FOR UPDATE
        `;
        if (!locked[0] || locked[0].status !== JobStatus.PUBLISHED) {
          throw new ConflictException('This job is no longer accepting applications');
        }
        const job = await tx.jobPosting.findUniqueOrThrow({
          where: { id: jobId },
          include: { employerProfile: { select: { userId: true } } },
        });
        const application = await tx.jobApplication.create({
          data: {
            jobPostingId: jobId, workerProfileId: worker.id,
            coverMessage: dto.coverMessage?.trim() || null,
            expectedPayMinor: dto.expectedPayMinor === undefined ? null : BigInt(dto.expectedPayMinor),
          },
          include: this.applicationInclude,
        });
        await tx.applicationEvent.create({
          data: { jobApplicationId: application.id, actorUserId: userId,
            fromStatus: ApplicationStatus.APPLIED, toStatus: ApplicationStatus.APPLIED, reasonNote: 'Application submitted' },
        });
        await tx.auditLog.create({
          data: { actorUserId: userId, actionVerb: 'JOB_APPLICATION_SUBMITTED',
            targetEntityType: 'JobApplication', targetEntityId: application.id,
            sanitizedChangesJson: { jobPostingId: jobId } },
        });
        return { application: this.serializeApplication(application), employerUserId: job.employerProfile.userId, jobTitle: job.title };
      });

      await this.notifications.createNotification({
        recipientUserId: outcome.employerUserId,
        type: NotificationType.APPLICATION_RECEIVED,
        title: `New application for ${outcome.jobTitle}`,
        body: `${worker.displayName || 'A worker'} applied for "${outcome.jobTitle}".`,
        payload: {
          jobPostingId: jobId,
          jobApplicationId: outcome.application.id,
          actionUrl: '/employer/jobs',
        },
      });

      return outcome.application;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('You have already applied to this job');
      }
      throw error;
    }
  }

  async myApplications(userId: string) {
    const worker = await this.prisma.workerProfile.findUnique({ where: { userId } });
    if (!worker || worker.deletedAt) throw new ForbiddenException('An active worker profile is required');
    const applications = await this.prisma.jobApplication.findMany({
      where: { workerProfileId: worker.id }, include: this.applicationInclude, orderBy: { appliedAt: 'desc' },
    });
    return applications.map(application => this.serializeApplication(application));
  }

  async applicationDetail(userId: string, id: string) {
    const application = await this.prisma.jobApplication.findUnique({ where: { id }, include: this.applicationInclude });
    if (!application) throw new NotFoundException('Application not found');
    const isWorker = application.workerProfile.userId === userId;
    const employer = await this.prisma.employerProfile.findUnique({ where: { userId } });
    if (!isWorker && employer?.id !== application.jobPosting.employerProfileId) throw new NotFoundException('Application not found');
    return this.serializeApplication(application);
  }

  async withdraw(userId: string, id: string) {
    const application = await this.applicationForUpdate(id);
    if (application.workerProfile.userId !== userId) throw new NotFoundException('Application not found');
    const withdrawable: ApplicationStatus[] = [ApplicationStatus.APPLIED, ApplicationStatus.VIEWED, ApplicationStatus.SHORTLISTED, ApplicationStatus.INTERVIEW_SCHEDULED];
    if (!withdrawable.includes(application.status)) {
      throw new BadRequestException('This application can no longer be withdrawn');
    }
    return this.changeApplicationStatus(id, userId, ApplicationStatus.WITHDRAWN, 'Withdrawn by worker');
  }

  async employerApplications(userId: string, jobId: string) {
    await this.ownedJob(userId, jobId);
    const applications = await this.prisma.jobApplication.findMany({
      where: { jobPostingId: jobId }, include: this.applicationInclude, orderBy: { appliedAt: 'asc' },
    });
    return applications.map(application => this.serializeApplication(application));
  }

  async reviewApplication(userId: string, id: string, dto: ReviewApplicationDto) {
    const application = await this.applicationForUpdate(id);
    await this.ownedJob(userId, application.jobPostingId);
    if (dto.status === ApplicationStatus.INTERVIEW_SCHEDULED && !dto.meetingAt) throw new BadRequestException('A meeting date and time is required');
    const note = [dto.note?.trim(), dto.meetingAt ? `Meeting requested: ${new Date(dto.meetingAt).toISOString()}` : undefined].filter(Boolean).join('\n');
    return this.changeApplicationStatus(id, userId, dto.status, note || undefined);
  }

  async proposeHiring(userId: string, id: string, dto: ProposeHiringDto) {
    const application = await this.applicationForUpdate(id);
    await this.ownedJob(userId, application.jobPostingId);
    const created = await this.serializableTransaction(async tx => {
      const jobStatus = await this.lockJob(tx, application.jobPostingId);
      if (jobStatus !== JobStatus.PUBLISHED && jobStatus !== JobStatus.IN_SELECTION) {
        throw new ConflictException('This job is no longer accepting hiring proposals');
      }
      const current = await tx.jobApplication.findUnique({
        where: { id },
        include: { workerProfile: { select: { userId: true } }, jobPosting: { select: { title: true, requiredWorkersCount: true } }, hire: true },
      });
      if (!current) throw new NotFoundException('Application not found');
      if (current.hire) throw new ConflictException('A hiring proposal already exists for this application');
      const eligibleForProposal: ApplicationStatus[] = [ApplicationStatus.VIEWED, ApplicationStatus.SHORTLISTED, ApplicationStatus.INTERVIEW_SCHEDULED];
      if (!eligibleForProposal.includes(current.status)) {
        throw new BadRequestException('Review this applicant before sending a hiring proposal');
      }
      const activeSlots = await tx.hire.count({
        where: { jobApplication: { jobPostingId: application.jobPostingId }, status: { in: [HireStatus.PENDING_WORKER_CONFIRMATION, HireStatus.ACTIVE] } },
      });
      if (activeSlots >= current.jobPosting.requiredWorkersCount) throw new ConflictException('All worker positions have pending or confirmed hires');
      const hire = await tx.hire.create({
        data: {
          jobApplicationId: id, employerUserId: userId, workerUserId: current.workerProfile.userId,
          agreedEngagementType: dto.agreedEngagementType, agreedPayMinor: BigInt(dto.agreedPayMinor),
          agreedPayPeriod: dto.agreedPayPeriod,
          startDate: new Date(dto.startDate || new Date().toISOString().slice(0, 10)),
          endDate: dto.endDate ? new Date(dto.endDate) : null,
          status: HireStatus.PENDING_WORKER_CONFIRMATION,
        },
      });
      const changed = await tx.jobApplication.updateMany({ where: { id, status: current.status }, data: { status: ApplicationStatus.ACCEPTED } });
      if (changed.count !== 1) throw new ConflictException('Application status changed; reload and try again');
      await tx.applicationEvent.create({
        data: { jobApplicationId: id, actorUserId: userId, fromStatus: current.status,
          toStatus: ApplicationStatus.ACCEPTED, reasonNote: 'Employer proposed terms; awaiting worker confirmation' },
      });
      await tx.auditLog.create({
        data: { actorUserId: userId, actionVerb: 'HIRE_PROPOSED', targetEntityType: 'Hire', targetEntityId: hire.id,
          sanitizedChangesJson: { jobApplicationId: id, agreedEngagementType: dto.agreedEngagementType, agreedPayPeriod: dto.agreedPayPeriod } },
      });
      return { hire: this.serializeHire(hire), workerUserId: current.workerProfile.userId, title: current.jobPosting.title };
    });

    await this.notifications.createNotification({
      recipientUserId: created.workerUserId,
      type: NotificationType.HIRE_PROPOSED,
      title: `Hiring proposal for ${created.title}`,
      body: `You received a hiring proposal for "${created.title}". Review and confirm terms in My Applications.`,
      payload: {
        jobPostingId: application.jobPostingId,
        jobApplicationId: id,
        hireId: created.hire.id,
        actionUrl: '/worker/applications',
      },
    });

    return created.hire;
  }

  async workerRespondToHire(userId: string, id: string, dto: WorkerHireResponseDto) {
    const outcome = await this.serializableTransaction(async tx => {
      const hire = await tx.hire.findUnique({
        where: { id }, include: { jobApplication: { include: { workerProfile: true, jobPosting: true } } },
      });
      if (!hire || hire.workerUserId !== userId) throw new NotFoundException('Hiring proposal not found');
      await this.lockJob(tx, hire.jobApplication.jobPostingId);
      const currentHire = await tx.hire.findUnique({
        where: { id }, include: { jobApplication: { include: { workerProfile: true, jobPosting: true } } },
      });
      if (!currentHire || currentHire.workerUserId !== userId) throw new NotFoundException('Hiring proposal not found');
      const lockedHire = currentHire;
      if (lockedHire.status !== HireStatus.PENDING_WORKER_CONFIRMATION) throw new BadRequestException('This proposal is no longer pending');
      if (dto.status === 'REJECTED') {
        const changed = await tx.jobApplication.updateMany({
          where: { id: lockedHire.jobApplicationId, status: ApplicationStatus.ACCEPTED },
          data: { status: ApplicationStatus.REJECTED },
        });
        if (changed.count !== 1) throw new ConflictException('Application status changed; reload and try again');
        const cancelled = await tx.hire.update({ where: { id }, data: { status: HireStatus.CANCELLED, cancelledAt: new Date() } });
        await tx.applicationEvent.create({
          data: { jobApplicationId: lockedHire.jobApplicationId, actorUserId: userId,
            fromStatus: ApplicationStatus.ACCEPTED, toStatus: ApplicationStatus.REJECTED, reasonNote: 'Worker declined proposal' },
        });
        await tx.auditLog.create({ data: { actorUserId: userId, actionVerb: 'HIRE_PROPOSAL_DECLINED', targetEntityType: 'Hire', targetEntityId: id } });
        return {
          serialized: this.serializeHire(cancelled),
          accepted: false,
          employerUserId: lockedHire.employerUserId,
          workerUserId: lockedHire.workerUserId,
          workerName: lockedHire.jobApplication.workerProfile.displayName,
          jobPostingId: lockedHire.jobApplication.jobPostingId,
          jobTitle: lockedHire.jobApplication.jobPosting.title,
        };
      }
      const job = await tx.jobPosting.findUnique({ where: { id: lockedHire.jobApplication.jobPostingId } });
      if (!job || (job.status !== JobStatus.PUBLISHED && job.status !== JobStatus.IN_SELECTION)) throw new ConflictException('This job is no longer open for hiring');
      const activeCount = await tx.hire.count({ where: { jobApplication: { jobPostingId: job.id }, status: HireStatus.ACTIVE } });
      if (activeCount >= job.requiredWorkersCount) throw new ConflictException('All positions are already filled');
      const changed = await tx.jobApplication.updateMany({
        where: { id: lockedHire.jobApplicationId, status: ApplicationStatus.ACCEPTED },
        data: { status: ApplicationStatus.HIRED },
      });
      if (changed.count !== 1) throw new ConflictException('Application status changed; reload and try again');
      const confirmed = await tx.hire.update({ where: { id }, data: { status: HireStatus.ACTIVE, hiredAt: new Date() } });
      await tx.applicationEvent.create({
        data: { jobApplicationId: lockedHire.jobApplicationId, actorUserId: userId,
          fromStatus: ApplicationStatus.ACCEPTED, toStatus: ApplicationStatus.HIRED, reasonNote: 'Worker confirmed hiring proposal' },
      });
      const jobStatus = activeCount + 1 >= job.requiredWorkersCount ? JobStatus.FILLED : JobStatus.IN_SELECTION;
      await tx.jobPosting.update({ where: { id: job.id }, data: { status: jobStatus } });
      await tx.auditLog.create({
        data: { actorUserId: userId, actionVerb: 'HIRE_CONFIRMED', targetEntityType: 'Hire', targetEntityId: id,
          sanitizedChangesJson: { jobPostingId: job.id, jobStatus } },
      });
      return {
        serialized: this.serializeHire(confirmed),
        accepted: true,
        employerUserId: lockedHire.employerUserId,
        workerUserId: lockedHire.workerUserId,
        workerName: lockedHire.jobApplication.workerProfile.displayName,
        jobPostingId: job.id,
        jobTitle: job.title,
      };
    });

    if (outcome.accepted) {
      await Promise.all([
        this.notifications.createNotification({
          recipientUserId: outcome.employerUserId,
          type: NotificationType.HIRE_CONFIRMED,
          title: `Hiring confirmed for ${outcome.jobTitle}`,
          body: `${outcome.workerName} accepted and confirmed the hiring offer for "${outcome.jobTitle}".`,
          payload: { jobPostingId: outcome.jobPostingId, hireId: id, actionUrl: '/employer/jobs' },
        }),
        this.notifications.createNotification({
          recipientUserId: outcome.workerUserId,
          type: NotificationType.HIRE_CONFIRMED,
          title: `Hiring active: ${outcome.jobTitle}`,
          body: `Your hiring agreement for "${outcome.jobTitle}" is now confirmed.`,
          payload: { jobPostingId: outcome.jobPostingId, hireId: id, actionUrl: '/worker/applications' },
        }),
      ]);
    } else {
      await this.notifications.createNotification({
        recipientUserId: outcome.employerUserId,
        type: NotificationType.HIRE_DECLINED,
        title: `Hiring proposal declined`,
        body: `${outcome.workerName} declined the hiring proposal for "${outcome.jobTitle}".`,
        payload: { jobPostingId: outcome.jobPostingId, hireId: id, actionUrl: '/employer/jobs' },
      });
    }

    return outcome.serialized;
  }

  async myHires(userId: string) {
    const hires = await this.prisma.hire.findMany({
      where: { OR: [{ employerUserId: userId }, { workerUserId: userId }] },
      include: { jobApplication: { include: {
        jobPosting: { select: { id: true, title: true, status: true, address: { select: { city: true, locality: true } } } },
        workerProfile: { select: { userId: true, displayName: true } },
        events: { orderBy: { createdAt: 'asc' } },
      } } }, orderBy: { hiredAt: 'desc' },
    });
    return hires.map(hire => this.serializeHire(hire));
  }

  private async applicationForUpdate(id: string) {
    const application = await this.prisma.jobApplication.findUnique({
      where: { id }, include: { workerProfile: true, jobPosting: true, hire: true },
    });
    if (!application) throw new NotFoundException('Application not found');
    return application;
  }

  private async changeApplicationStatus(id: string, userId: string, status: ApplicationStatus, note?: string) {
    const result = await this.prisma.$transaction(async tx => {
      const current = await tx.jobApplication.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Application not found');
      const transitions: Record<ApplicationStatus, ApplicationStatus[]> = {
        APPLIED: [ApplicationStatus.VIEWED, ApplicationStatus.SHORTLISTED, ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN],
        VIEWED: [ApplicationStatus.SHORTLISTED, ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN],
        SHORTLISTED: [ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN],
        INTERVIEW_SCHEDULED: [ApplicationStatus.SHORTLISTED, ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN],
        ACCEPTED: [ApplicationStatus.REJECTED], HIRED: [], REJECTED: [], WITHDRAWN: [],
      };
      if (!transitions[current.status].includes(status)) {
        throw new BadRequestException(`Cannot transition application from ${current.status} to ${status}`);
      }
      const changed = await tx.jobApplication.updateMany({
        where: { id, status: current.status },
        data: { status },
      });
      if (changed.count !== 1) throw new ConflictException('Application status changed; reload and try again');
      if (status === ApplicationStatus.REJECTED) {
        await tx.hire.updateMany({
          where: { jobApplicationId: id, status: HireStatus.PENDING_WORKER_CONFIRMATION },
          data: { status: HireStatus.CANCELLED, cancelledAt: new Date() },
        });
      }
      const updated = await tx.jobApplication.findUniqueOrThrow({ where: { id }, include: this.applicationInclude });
      await tx.applicationEvent.create({
        data: { jobApplicationId: id, actorUserId: userId, fromStatus: current.status, toStatus: status, reasonNote: note },
      });
      await tx.auditLog.create({
        data: { actorUserId: userId, actionVerb: `APPLICATION_${status}`, targetEntityType: 'JobApplication',
          targetEntityId: id, sanitizedChangesJson: { fromStatus: current.status, toStatus: status } },
      });
      return updated;
    });

    const jobTitle = result.jobPosting.title;
    const employerName = result.jobPosting.employerProfile.displayName || 'Employer';
    const workerName = result.workerProfile.displayName || 'Worker';

    if (status === ApplicationStatus.WITHDRAWN) {
      await this.notifications.createNotification({
        recipientUserId: result.jobPosting.employerProfile.userId,
        type: NotificationType.APPLICATION_STATUS_CHANGED,
        title: `Application withdrawn for ${jobTitle}`,
        body: `${workerName} withdrew their application for "${jobTitle}".`,
        payload: { jobPostingId: result.jobPostingId, jobApplicationId: id, status, actionUrl: '/employer/jobs' },
      });
    } else {
      let type: NotificationType = NotificationType.APPLICATION_STATUS_CHANGED;
      let title = `Application update: ${jobTitle}`;
      let body = `${employerName} updated your application status to ${status.replaceAll('_', ' ').toLowerCase()}.`;

      if (status === ApplicationStatus.SHORTLISTED) {
        type = NotificationType.APPLICATION_SHORTLISTED;
        title = `Shortlisted for ${jobTitle}`;
        body = `${employerName} shortlisted your application for "${jobTitle}".`;
      } else if (status === ApplicationStatus.INTERVIEW_SCHEDULED) {
        type = NotificationType.INTERVIEW_REQUESTED;
        title = `Interview / meeting requested`;
        body = `${employerName} requested a meeting for "${jobTitle}".${note ? ` ${note}` : ''}`;
      } else if (status === ApplicationStatus.ACCEPTED) {
        type = NotificationType.APPLICATION_ACCEPTED;
        title = `Application accepted: ${jobTitle}`;
        body = `${employerName} accepted your application for "${jobTitle}".`;
      } else if (status === ApplicationStatus.REJECTED) {
        type = NotificationType.APPLICATION_REJECTED;
        title = `Application update: ${jobTitle}`;
        body = `Your application for "${jobTitle}" was not selected at this stage.`;
      } else if (status === ApplicationStatus.VIEWED) {
        type = NotificationType.APPLICATION_STATUS_CHANGED;
        title = `Application viewed: ${jobTitle}`;
        body = `${employerName} reviewed your application for "${jobTitle}".`;
      }

      await this.notifications.createNotification({
        recipientUserId: result.workerProfile.userId,
        type,
        title,
        body,
        payload: { jobPostingId: result.jobPostingId, jobApplicationId: id, status, actionUrl: '/worker/applications' },
      });
    }

    return this.serializeApplication(result);
  }

  private async notifyJobFollowers(
    jobPostingId: string,
    actorUserId: string,
    title: string,
    body: string,
    payload: Record<string, unknown>,
  ) {
    const [applications, saves] = await Promise.all([
      this.prisma.jobApplication.findMany({
        where: {
          jobPostingId,
          status: { notIn: [ApplicationStatus.WITHDRAWN, ApplicationStatus.REJECTED] },
        },
        select: { workerProfile: { select: { userId: true } } },
      }),
      this.prisma.savedJob.findMany({
        where: { jobPostingId },
        select: { userId: true },
      }),
    ]);

    const recipientIds = new Set<string>();
    for (const app of applications) {
      if (app.workerProfile.userId !== actorUserId) recipientIds.add(app.workerProfile.userId);
    }
    for (const save of saves) {
      if (save.userId !== actorUserId) recipientIds.add(save.userId);
    }

    if (recipientIds.size === 0) return;

    await this.notifications.createManyNotifications(
      Array.from(recipientIds).map((recipientUserId) => ({
        recipientUserId,
        type: NotificationType.JOB_UPDATED,
        title,
        body,
        payload,
      })),
    );
  }

  private toMinorNumber(value: bigint | number | null | undefined) {
    return value === null || value === undefined ? null : Number(value);
  }

  private serializeApplication<
    T extends {
      expectedPayMinor: bigint | null;
      hire: any;
      jobPosting?: { payMinMinor: bigint; payMaxMinor: bigint } | null;
      workerProfile?: {
        expectedWageHourlyMinor?: bigint | null;
        expectedWageDailyMinor?: bigint | null;
        expectedWageMonthlyMinor?: bigint | null;
        expectedWageProjectMinor?: bigint | null;
      } | null;
    },
  >(application: T) {
    return {
      ...application,
      expectedPayMinor: this.toMinorNumber(application.expectedPayMinor),
      jobPosting: application.jobPosting ? this.serialize(application.jobPosting) : application.jobPosting,
      workerProfile: application.workerProfile
        ? {
            ...application.workerProfile,
            expectedWageHourlyMinor: this.toMinorNumber(application.workerProfile.expectedWageHourlyMinor),
            expectedWageDailyMinor: this.toMinorNumber(application.workerProfile.expectedWageDailyMinor),
            expectedWageMonthlyMinor: this.toMinorNumber(application.workerProfile.expectedWageMonthlyMinor),
            expectedWageProjectMinor: this.toMinorNumber(application.workerProfile.expectedWageProjectMinor),
          }
        : application.workerProfile,
      hire: application.hire ? this.serializeHire(application.hire) : null,
    };
  }

  private serializeHire<T extends { agreedPayMinor: bigint }>(hire: T) {
    return { ...hire, agreedPayMinor: Number(hire.agreedPayMinor) };
  }

  private async ownedJob(userId: string, id: string) {
    const employer = await this.employerProfile(userId);
    const job = await this.prisma.jobPosting.findFirst({ where: { id, employerProfileId: employer.id, deletedAt: null } });
    if (!job) throw new NotFoundException('Job posting not found');
    return job;
  }

  private serialize<T extends { payMinMinor: bigint; payMaxMinor: bigint }>(job: T) {
    return { ...job, payMinMinor: Number(job.payMinMinor), payMaxMinor: Number(job.payMaxMinor) };
  }
}
