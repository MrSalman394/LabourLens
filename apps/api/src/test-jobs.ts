import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });
const configuredDatabaseUrl = process.env.DATABASE_URL;
if (!configuredDatabaseUrl) throw new Error('DATABASE_URL is required for the isolated job integration suite');
const configuredDatabaseName = decodeURIComponent(new URL(configuredDatabaseUrl).pathname.slice(1));
if (!/(?:^|[_-])test(?:$|[_-])/i.test(configuredDatabaseName)) {
  throw new Error('Job integration tests are disabled unless DATABASE_URL targets a database whose name contains a test segment (for example labourlens_test)');
}
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import request from 'supertest';

async function run() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }));
  await app.init();
  const http = app.getHttpServer();
  const prisma = app.get(PrismaService);
  const suffix = Date.now();
  const users: string[] = [];
  try {
    const category = await prisma.category.findFirst({ where: { isActive: true }, include: { skills: { where: { isActive: true }, take: 1 } } });
    if (!category) throw new Error('Seed an active taxonomy category before running job tests');
    const register = async (role: 'worker' | 'employer', cnic: string) => {
      const ordinal = users.length + 1;
      const email = `jobtest.${role}.${suffix}.${ordinal}@labourlens.test`;
      const response = await request(http).post(`/auth/register/${role}`).send({
        cnic, email, phone: `+92300${String((suffix + ordinal) % 10000000).padStart(7, '0')}`, password: 'TestPassword123!', confirmPassword: 'TestPassword123!',
        acceptTerms: true, displayName: `Marketplace ${role}`,
      });
      if (response.status !== 201) throw new Error(`Could not register test ${role}: ${response.status}`);
      users.push(response.body.user.id);
      return { userId: response.body.user.id as string, token: response.body.accessToken as string };
    };
    const employer = await register('employer', `35202${String(suffix).slice(-7)}1`);
    const otherEmployer = await register('employer', `35202${String(suffix).slice(-7)}2`);
    const worker = await register('worker', `35202${String(suffix).slice(-7)}3`);
    const secondWorker = await register('worker', `35202${String(suffix).slice(-7)}4`);
    const address = await prisma.address.create({ data: {
      ownerUserId: employer.userId, locality: 'Test Area', city: 'Lahore', province: 'Punjab',
    } });
    const otherAddress = await prisma.address.create({ data: {
      ownerUserId: otherEmployer.userId, locality: 'Test Area', city: 'Lahore', province: 'Punjab',
    } });
    const payload = {
      title: 'Marketplace integration test job', categoryId: category.id,
      description: 'A database-backed posting used to verify job marketplace behavior.',
      engagementType: 'DAILY', payPeriod: 'DAILY', payMinMinor: 1000, payMaxMinor: 2500,
      addressId: address.id, requiredWorkersCount: 1, requiredExperienceMonths: 12,
      workSchedule: ['MON', 'TUE'], requirements: category.skills[0] ? [{
        skillId: category.skills[0].id, description: category.skills[0].nameEn, isMandatory: true,
      }] : [],
    };
    const unauthenticated = await request(http).post('/jobs').send(payload);
    if (unauthenticated.status !== 401) throw new Error('Anonymous users must not create jobs');
    const workerCreate = await request(http).post('/jobs').set('Authorization', `Bearer ${worker.token}`).send(payload);
    if (workerCreate.status !== 403) throw new Error('Workers must not create jobs');
    const invalid = await request(http).post('/jobs').set('Authorization', `Bearer ${employer.token}`).send({ ...payload, title: '' });
    if (invalid.status !== 400) throw new Error('Job validation must reject invalid title');
    const invalidPay = await request(http).post('/jobs').set('Authorization', `Bearer ${employer.token}`).send({ ...payload, payMinMinor: 3000 });
    if (invalidPay.status !== 400) throw new Error('Job validation must reject min budget above max');
    const invalidAddress = await request(http).post('/jobs').set('Authorization', `Bearer ${employer.token}`).send({ ...payload, addressId: otherAddress.id });
    if (invalidAddress.status !== 400) throw new Error('Employers must use their own saved address');

    const created = await request(http).post('/jobs').set('Authorization', `Bearer ${employer.token}`).send(payload);
    if (created.status !== 201 || created.body.status !== 'DRAFT') throw new Error(`Draft creation failed: ${created.status}`);
    const jobId = created.body.id as string;
    const privateDraft = await request(http).get(`/jobs/${jobId}`);
    if (privateDraft.status !== 404) throw new Error('Unpublished drafts must not be publicly accessible');
    const ownDraft = await request(http).get(`/jobs/employer/${jobId}`).set('Authorization', `Bearer ${employer.token}`);
    if (ownDraft.status !== 200 || ownDraft.body.status !== 'DRAFT') throw new Error('Employer must retrieve their own draft');
    const otherDraft = await request(http).get(`/jobs/employer/${jobId}`).set('Authorization', `Bearer ${otherEmployer.token}`);
    if (otherDraft.status !== 404) throw new Error('Employer must not retrieve another employer draft');
    const workerDraft = await request(http).get(`/jobs/employer/${jobId}`).set('Authorization', `Bearer ${worker.token}`);
    if (workerDraft.status !== 403) throw new Error('Workers must not use employer job detail endpoint');
    const published = await request(http).patch(`/jobs/${jobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'PUBLISHED' });
    if (published.status !== 200 || published.body.status !== 'PUBLISHED') throw new Error('Publishing transition failed');
    const publicPublished = await request(http).get(`/jobs/${jobId}`);
    if (publicPublished.status !== 200 || publicPublished.body.status !== 'PUBLISHED' || publicPublished.body.workerProfile ||
        publicPublished.body.address.latitude !== undefined || publicPublished.body.address.longitude !== undefined) {
      throw new Error('Public published-job detail must not expose worker information');
    }
    const unauthorizedEdit = await request(http).put(`/jobs/${jobId}`).set('Authorization', `Bearer ${otherEmployer.token}`).send({ ...payload, addressId: otherAddress.id });
    if (unauthorizedEdit.status !== 404) throw new Error('Employer must not edit another employer job');
    const search = await request(http).get('/jobs').query({ q: 'Marketplace integration', city: 'Lahore', minExperienceMonths: 12, page: 1, limit: 1 });
    if (search.status !== 200 || !search.body.items.some((job: { id: string }) => job.id === jobId) || search.body.totalPages < 1) {
      throw new Error('Job search/filter/pagination failed');
    }
    const saved = await request(http).post(`/jobs/${jobId}/save`).set('Authorization', `Bearer ${worker.token}`);
    if (saved.status !== 201) throw new Error('Worker job save failed');
    const savedList = await request(http).get('/jobs/saved/me').set('Authorization', `Bearer ${worker.token}`);
    if (savedList.status !== 200 || !savedList.body.some((job: { id: string }) => job.id === jobId)) throw new Error('Saved job listing failed');
    const paused = await request(http).patch(`/jobs/${jobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'PAUSED' });
    if (paused.status !== 200) throw new Error('Published to paused transition failed');
    const republished = await request(http).patch(`/jobs/${jobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'PUBLISHED' });
    if (republished.status !== 200) throw new Error('Paused to published transition failed');
    const anonymousApply = await request(http).post(`/jobs/${jobId}/applications`).send({});
    if (anonymousApply.status !== 401) throw new Error('Anonymous users must not apply');
    const firstApplication = await request(http).post(`/jobs/${jobId}/applications`).set('Authorization', `Bearer ${worker.token}`).send({ coverMessage: 'Available for this work' });
    if (firstApplication.status !== 201) throw new Error(`Worker application failed: ${firstApplication.status}`);
    const duplicateApplication = await request(http).post(`/jobs/${jobId}/applications`).set('Authorization', `Bearer ${worker.token}`).send({});
    if (duplicateApplication.status !== 409) throw new Error('Duplicate worker application must return conflict');
    const secondApplication = await request(http).post(`/jobs/${jobId}/applications`).set('Authorization', `Bearer ${secondWorker.token}`).send({});
    if (secondApplication.status !== 201) throw new Error('Second worker application failed');
    const wrongWorkerRead = await request(http).get(`/jobs/applications/${firstApplication.body.id}`).set('Authorization', `Bearer ${secondWorker.token}`);
    if (wrongWorkerRead.status !== 404) throw new Error('Worker must not retrieve another worker application');
    const wrongWorkerWithdraw = await request(http).delete(`/jobs/applications/${firstApplication.body.id}`).set('Authorization', `Bearer ${secondWorker.token}`);
    if (wrongWorkerWithdraw.status !== 404) throw new Error('Worker must not withdraw another worker application');
    const applicants = await request(http).get(`/jobs/${jobId}/applications`).set('Authorization', `Bearer ${employer.token}`);
    if (applicants.status !== 200 || applicants.body.length !== 2) throw new Error('Employer applicant listing failed');
    const otherEmployerApplicants = await request(http).get(`/jobs/${jobId}/applications`).set('Authorization', `Bearer ${otherEmployer.token}`);
    if (otherEmployerApplicants.status !== 404) throw new Error('Employer must not list applicants for another employer job');
    const invalidReview = await request(http).patch(`/jobs/applications/${firstApplication.body.id}/review`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'HIRED' });
    if (invalidReview.status !== 400) throw new Error('Invalid review transition must be rejected');
    const reviewRace = await Promise.all([
      request(http).patch(`/jobs/applications/${firstApplication.body.id}/review`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'VIEWED' }),
      request(http).patch(`/jobs/applications/${firstApplication.body.id}/review`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'SHORTLISTED' }),
    ]);
    if (reviewRace.some(response => response.status !== 200 && response.status !== 400 && response.status !== 409)) {
      throw new Error('Concurrent review returned an unexpected response');
    }
    const firstHistory = await request(http).get(`/jobs/applications/${firstApplication.body.id}`).set('Authorization', `Bearer ${worker.token}`);
    for (let index = 1; index < firstHistory.body.events.length; index += 1) {
      if (firstHistory.body.events[index].fromStatus !== firstHistory.body.events[index - 1].toStatus) {
        throw new Error('Concurrent application review produced an inconsistent event chain');
      }
    }
    const secondReview = await request(http).patch(`/jobs/applications/${secondApplication.body.id}/review`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'SHORTLISTED' });
    if (secondReview.status !== 200) throw new Error('Employer could not shortlist second applicant');
    const proposalRace = await Promise.all([
      request(http).post(`/jobs/applications/${firstApplication.body.id}/hire`).set('Authorization', `Bearer ${employer.token}`).send({ agreedEngagementType: 'DAILY', agreedPayPeriod: 'DAILY', agreedPayMinor: 1800 }),
      request(http).post(`/jobs/applications/${secondApplication.body.id}/hire`).set('Authorization', `Bearer ${employer.token}`).send({ agreedEngagementType: 'DAILY', agreedPayPeriod: 'DAILY', agreedPayMinor: 1800 }),
    ]);
    if (proposalRace.filter(response => response.status === 201).length !== 1 || proposalRace.filter(response => response.status === 409).length !== 1) {
      throw new Error('Concurrent hiring proposals exceeded the single available job position');
    }
    const winningProposalIndex = proposalRace.findIndex(response => response.status === 201);
    const winningApplication = winningProposalIndex === 0 ? firstApplication : secondApplication;
    const winningWorker = winningProposalIndex === 0 ? worker : secondWorker;
    const declined = await request(http).patch(`/jobs/applications/${winningApplication.body.id}/review`)
      .set('Authorization', `Bearer ${employer.token}`).send({ status: 'REJECTED' });
    if (declined.status !== 200) throw new Error('Employer could not reject an accepted application with a pending proposal');
    const declinedApplication = await request(http).get(`/jobs/applications/${winningApplication.body.id}`).set('Authorization', `Bearer ${winningWorker.token}`);
    if (declinedApplication.body.status !== 'REJECTED' || declinedApplication.body.hire?.status !== 'CANCELLED') {
      throw new Error('Employer rejection left application and hire states inconsistent');
    }
    const staleResponse = await request(http).patch(`/jobs/hires/${proposalRace[winningProposalIndex].body.id}/respond`)
      .set('Authorization', `Bearer ${winningWorker.token}`).send({ status: 'ACCEPTED' });
    if (staleResponse.status !== 400) throw new Error('Worker must not accept a cancelled hiring proposal');
    const closeJob = await request(http).post('/jobs').set('Authorization', `Bearer ${employer.token}`).send({ ...payload, title: 'Concurrent close apply test job' });
    if (closeJob.status !== 201) throw new Error('Could not create close/apply concurrency test job');
    const closeJobId = closeJob.body.id as string;
    const publishCloseJob = await request(http).patch(`/jobs/${closeJobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'PUBLISHED' });
    if (publishCloseJob.status !== 200) throw new Error('Could not publish close/apply concurrency test job');
    const [closed, concurrentApply] = await Promise.all([
      request(http).patch(`/jobs/${closeJobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'CLOSED' }),
      request(http).post(`/jobs/${closeJobId}/applications`).set('Authorization', `Bearer ${worker.token}`).send({}),
    ]);
    if (closed.status !== 200) throw new Error('Closing a published job failed');
    if (concurrentApply.status !== 201 && concurrentApply.status !== 409) throw new Error('Concurrent apply/close returned an unexpected response');
    if (concurrentApply.status === 201 && new Date(concurrentApply.body.appliedAt) > new Date(closed.body.updatedAt)) {
      throw new Error('Application committed after close despite row-lock serialization');
    }
    const closedApply = await request(http).post(`/jobs/${closeJobId}/applications`).set('Authorization', `Bearer ${secondWorker.token}`).send({});
    if (closedApply.status !== 409) throw new Error('Applications must be rejected after a job closes');
    const reopen = await request(http).patch(`/jobs/${jobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'PUBLISHED' });
    if (reopen.status !== 400) throw new Error('Closed jobs must not be reopened');
    const deletePublished = await request(http).delete(`/jobs/${jobId}`).set('Authorization', `Bearer ${employer.token}`);
    if (deletePublished.status !== 400) throw new Error('Only drafts can be deleted');
    console.log('Job marketplace integration checks passed (job ownership, draft visibility, application eligibility/duplicate prevention, applicant ownership, concurrent reviews, capacity, and close/apply serialization).');
  } finally {
    for (const userId of users) await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    await app.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
