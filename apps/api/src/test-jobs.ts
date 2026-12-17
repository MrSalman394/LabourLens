import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });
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
      addressId: address.id, requiredWorkersCount: 2, requiredExperienceMonths: 12,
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
    const published = await request(http).patch(`/jobs/${jobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'PUBLISHED' });
    if (published.status !== 200 || published.body.status !== 'PUBLISHED') throw new Error('Publishing transition failed');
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
    const closed = await request(http).patch(`/jobs/${jobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'CLOSED' });
    if (closed.status !== 200) throw new Error('Closing a published job failed');
    const reopen = await request(http).patch(`/jobs/${jobId}/status`).set('Authorization', `Bearer ${employer.token}`).send({ status: 'PUBLISHED' });
    if (reopen.status !== 400) throw new Error('Closed jobs must not be reopened');
    const deletePublished = await request(http).delete(`/jobs/${jobId}`).set('Authorization', `Bearer ${employer.token}`);
    if (deletePublished.status !== 400) throw new Error('Only drafts can be deleted');
    console.log('Job marketplace integration checks passed (creation, validation, role/ownership, publishing, search/filter/pagination, saved jobs, transitions, close).');
  } finally {
    for (const userId of users) await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    await app.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
