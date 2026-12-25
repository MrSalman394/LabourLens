import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { io as socketIoClient, Socket } from 'socket.io-client';
import { UserRole, VerificationType } from '@prisma/client';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function run() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  await app.listen(0);
  const address = app.getHttpServer().address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const http = app.getHttpServer();
  const prisma = app.get(PrismaService);
  const suffix = Date.now();
  const createdUserIds: string[] = [];
  let workerSocket: Socket | null = null;

  try {
    const category = await prisma.category.findFirst({
      where: { isActive: true },
      include: { skills: { where: { isActive: true }, take: 1 } },
    });
    assert(category, 'Seed an active taxonomy category before running tests');

    const register = async (role: 'worker' | 'employer', cnic: string) => {
      const ordinal = createdUserIds.length + 1;
      const email = `msgtest.${role}.${suffix}.${ordinal}@labourlens.test`;
      const phone = `+92301${String((suffix + ordinal) % 10000000).padStart(7, '0')}`;
      const response = await request(http)
        .post(`/auth/register/${role}`)
        .send({
          cnic,
          email,
          phone,
          password: 'TestPassword123!',
          confirmPassword: 'TestPassword123!',
          acceptTerms: true,
          displayName: `Phase6 ${role} ${ordinal}`,
        });
      assert(response.status === 201, `Failed to register ${role}: ${response.status} ${JSON.stringify(response.body)}`);
      createdUserIds.push(response.body.user.id);
      return {
        userId: response.body.user.id as string,
        token: response.body.accessToken as string,
      };
    };

    const employer = await register('employer', `61101${String(suffix).slice(-7)}1`);
    const worker = await register('worker', `61101${String(suffix).slice(-7)}2`);
    const unrelatedWorker = await register('worker', `61101${String(suffix).slice(-7)}3`);
    const adminUser = await register('employer', `61101${String(suffix).slice(-7)}4`);

    // Grant ADMIN role (and strip EMPLOYER role) on adminUser to test strict conversation isolation
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: UserRole.ADMIN } });
    await prisma.userRoleAssignment.deleteMany({ where: { userId: adminUser.userId } });
    await prisma.userRoleAssignment.create({ data: { userId: adminUser.userId, roleId: adminRole.id } });

    const empAddress = await prisma.address.create({
      data: {
        ownerUserId: employer.userId,
        locality: 'F-8',
        city: 'Islamabad',
        province: 'Islamabad Capital Territory',
      },
    });

    // Connect real Socket.IO client for worker
    workerSocket = socketIoClient(`${baseUrl}/realtime`, {
      auth: { token: worker.token },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket connection timed out')), 5000);
      workerSocket!.on('realtime:connected', () => {
        clearTimeout(timer);
        resolve();
      });
      workerSocket!.on('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const receivedSocketNotifications: any[] = [];
    const receivedSocketMessages: any[] = [];
    workerSocket.on('notification:new', (payload) => receivedSocketNotifications.push(payload));
    workerSocket.on('message:new', (payload) => receivedSocketMessages.push(payload));

    // 1. Unrelated users cannot create a conversation
    const unauthorizedConv = await request(http)
      .post('/conversations')
      .set('Authorization', `Bearer ${unrelatedWorker.token}`)
      .send({ recipientUserId: employer.userId });
    assert(unauthorizedConv.status === 403, `Expected 403 for unrelated user conversation, got ${unauthorizedConv.status}`);

    // 2. Employer creates and publishes job
    const jobRes = await request(http)
      .post('/jobs')
      .set('Authorization', `Bearer ${employer.token}`)
      .send({
        title: 'Phase 6 Solar Technician Job',
        categoryId: category.id,
        description: 'Install and inspect residential solar inverter wiring safely.',
        engagementType: 'PROJECT',
        payPeriod: 'LUMP_SUM',
        payMinMinor: 15000,
        payMaxMinor: 25000,
        addressId: empAddress.id,
        requiredWorkersCount: 1,
        requiredExperienceMonths: 6,
      });
    assert(jobRes.status === 201, `Job creation failed: ${jobRes.status}`);
    const jobId = jobRes.body.id as string;

    await request(http)
      .patch(`/jobs/${jobId}/status`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ status: 'PUBLISHED' });

    // 3. Worker applies -> Employer gets APPLICATION_RECEIVED notification
    const applyRes = await request(http)
      .post(`/jobs/${jobId}/applications`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ coverMessage: 'I have 3 years of solar wiring experience.', expectedPayMinor: 20000 });
    assert(applyRes.status === 201, `Application failed: ${applyRes.status}`);
    const applicationId = applyRes.body.id as string;

    const empNotifs = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${employer.token}`);
    assert(empNotifs.status === 200, 'Failed to list employer notifications');
    assert(
      empNotifs.body.items.some((n: any) => n.type === 'APPLICATION_RECEIVED'),
      'Employer should receive APPLICATION_RECEIVED notification',
    );

    // 4. Shortlist + Interview + Job Update + Hire Proposal + Hire Confirm notifications
    const shortlistRes = await request(http)
      .patch(`/jobs/applications/${applicationId}/review`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ status: 'SHORTLISTED', note: 'Strong profile' });
    assert(shortlistRes.status === 200, 'Shortlist failed');

    const interviewRes = await request(http)
      .patch(`/jobs/applications/${applicationId}/review`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ status: 'INTERVIEW_SCHEDULED', meetingAt: new Date(Date.now() + 86400000).toISOString() });
    assert(interviewRes.status === 200, 'Interview request failed');

    const updateJobRes = await request(http)
      .put(`/jobs/${jobId}`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({
        title: 'Phase 6 Solar Technician Job (Updated)',
        categoryId: category.id,
        description: 'Install and inspect residential solar inverter wiring safely with safety gear.',
        engagementType: 'PROJECT',
        payPeriod: 'LUMP_SUM',
        payMinMinor: 16000,
        payMaxMinor: 26000,
        addressId: empAddress.id,
        requiredWorkersCount: 1,
        requiredExperienceMonths: 6,
      });
    assert(updateJobRes.status === 200, 'Job update failed');

    const hirePropRes = await request(http)
      .post(`/jobs/applications/${applicationId}/hire`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ agreedEngagementType: 'PROJECT', agreedPayPeriod: 'LUMP_SUM', agreedPayMinor: 21000 });
    assert(hirePropRes.status === 201, 'Hire proposal failed');
    const hireId = hirePropRes.body.id as string;

    const hireConfirmRes = await request(http)
      .patch(`/jobs/hires/${hireId}/respond`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ status: 'ACCEPTED' });
    assert(hireConfirmRes.status === 200, 'Hire confirm failed');

    // Wait briefly for socket delivery
    await new Promise((r) => setTimeout(r, 250));
    assert(receivedSocketNotifications.length >= 4, 'Worker should receive live socket notifications');

    const workerNotifs = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${worker.token}`);
    const workerTypes = new Set(workerNotifs.body.items.map((i: any) => i.type));
    assert(workerTypes.has('APPLICATION_SHORTLISTED'), 'Missing APPLICATION_SHORTLISTED notification');
    assert(workerTypes.has('INTERVIEW_REQUESTED'), 'Missing INTERVIEW_REQUESTED notification');
    assert(workerTypes.has('JOB_UPDATED'), 'Missing JOB_UPDATED notification');
    assert(workerTypes.has('HIRE_PROPOSED'), 'Missing HIRE_PROPOSED notification');
    assert(workerTypes.has('HIRE_CONFIRMED'), 'Missing HIRE_CONFIRMED notification');

    // 5. Notification read/unread/delete & ownership check
    const firstNotifId = workerNotifs.body.items[0].id as string;
    const stealDelete = await request(http)
      .delete(`/notifications/${firstNotifId}`)
      .set('Authorization', `Bearer ${employer.token}`);
    assert(stealDelete.status === 404, 'Users must not delete another user notification');

    const markOne = await request(http)
      .patch(`/notifications/${firstNotifId}/read`)
      .set('Authorization', `Bearer ${worker.token}`);
    assert(markOne.status === 200 && markOne.body.notification.isRead === true, 'Mark one read failed');

    const markAll = await request(http)
      .patch('/notifications/read-all')
      .set('Authorization', `Bearer ${worker.token}`);
    assert(markAll.status === 200 && markAll.body.unreadCount === 0, 'Mark all read failed');

    const deleteOne = await request(http)
      .delete(`/notifications/${firstNotifId}`)
      .set('Authorization', `Bearer ${worker.token}`);
    assert(deleteOne.status === 200, 'Delete own notification failed');

    // 6. Notification preferences & mandatory security alert
    await request(http)
      .patch('/notifications/preferences')
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ inApp: false, updates: false });

    // Password change -> mandatory ACCOUNT_SECURITY_ALERT still delivered!
    const pwRes = await request(http)
      .post('/profile/change-password')
      .set('Authorization', `Bearer ${worker.token}`)
      .send({
        currentPassword: 'TestPassword123!',
        newPassword: 'NewTestPassword123!',
        confirmNewPassword: 'NewTestPassword123!',
      });
    assert(pwRes.status === 200, `Password change failed: ${pwRes.status}`);

    // Re-login worker after session revocation
    const reLogin = await request(http)
      .post('/auth/login')
      .send({ cnic: `61101${String(suffix).slice(-7)}2`, password: 'NewTestPassword123!' });
    assert(reLogin.status === 200, 'Re-login after password change failed');
    worker.token = reLogin.body.accessToken;

    const securityNotifs = await request(http)
      .get('/notifications?category=security')
      .set('Authorization', `Bearer ${worker.token}`);
    assert(
      securityNotifs.body.items.some((n: any) => n.type === 'ACCOUNT_SECURITY_ALERT'),
      'Mandatory security notification must still deliver when inApp=false',
    );

    // Re-enable inApp for messaging tests
    await request(http)
      .patch('/notifications/preferences')
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ inApp: true, updates: true, messages: true });

    // 7. Conversations & Messaging security + pagination + read status + spam + report
    const convCreate = await request(http)
      .post('/conversations')
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ jobApplicationId: applicationId });
    assert(convCreate.status === 201 && convCreate.body.created === true, 'Conversation creation failed');
    const conversationId = convCreate.body.conversation.id as string;

    // Idempotent second call returns same conversation
    const convRepeat = await request(http)
      .post('/conversations')
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ jobApplicationId: applicationId });
    assert(convRepeat.status === 201 && convRepeat.body.conversation.id === conversationId && convRepeat.body.created === false, 'Expected idempotent conversation retrieval');

    // Admin and unrelated user CANNOT access conversation
    const adminRead = await request(http)
      .get(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${adminUser.token}`);
    assert(adminRead.status === 403 || adminRead.status === 404, `Admin must not read private conversation: ${adminRead.status}`);

    const unrelatedRead = await request(http)
      .get(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${unrelatedWorker.token}`);
    assert(unrelatedRead.status === 404, 'Unrelated worker must not read conversation');

    // Blank message validation
    const blankMsg = await request(http)
      .post(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ body: '    \n  ' });
    assert(blankMsg.status === 400, 'Blank message must be rejected');

    // Send 3 messages for pagination + read receipt testing
    const m1 = await request(http)
      .post(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ body: 'Hello! Can you arrive at 9 AM tomorrow?' });
    assert(m1.status === 201, 'Message 1 failed');

    // Duplicate burst spam check
    const dupSpam = await request(http)
      .post(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ body: 'Hello! Can you arrive at 9 AM tomorrow?' });
    assert(dupSpam.status === 400, 'Duplicate rapid message burst must be rejected');

    const m2 = await request(http)
      .post(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ body: 'Please bring your testing meter.' });
    assert(m2.status === 201, 'Message 2 failed');

    const m3 = await request(http)
      .post(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${employer.token}`)
      .send({ body: 'Confirm once you read this.' });
    assert(m3.status === 201, 'Message 3 failed');

    await new Promise((r) => setTimeout(r, 250));
    assert(receivedSocketMessages.length >= 3, 'Worker socket should receive live messages');

    // Unread count for worker should be 3
    const unreadMsgs = await request(http)
      .get('/conversations/unread-count')
      .set('Authorization', `Bearer ${worker.token}`);
    assert(unreadMsgs.body.unreadMessages === 3, `Expected 3 unread messages, got ${unreadMsgs.body.unreadMessages}`);

    // Pagination check (limit=2)
    const msgPage1 = await request(http)
      .get(`/conversations/${conversationId}/messages?page=1&limit=2`)
      .set('Authorization', `Bearer ${worker.token}`);
    assert(msgPage1.status === 200 && msgPage1.body.items.length === 2 && msgPage1.body.hasMore === true, 'Pagination failed');

    // Mark conversation read -> unreadMessages becomes 0 & employer sees isReadByOther=true
    const readRes = await request(http)
      .post(`/conversations/${conversationId}/read`)
      .set('Authorization', `Bearer ${worker.token}`);
    assert(readRes.status === 201 && readRes.body.unreadMessages === 0, 'Mark conversation read failed');

    const empMsgsAfterRead = await request(http)
      .get(`/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${employer.token}`);
    assert(empMsgsAfterRead.body.items.every((m: any) => m.isReadByOther === true), 'Expected read receipt on messages');

    // Report message & Admin complaint/verification update notifications
    const reportRes = await request(http)
      .post(`/conversations/${conversationId}/report`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({
        messageId: m1.body.id,
        category: 'OTHER',
        severity: 'LOW',
        description: 'Testing safety report submission for conversation moderation.',
      });
    assert(reportRes.status === 201 && reportRes.body.complaintId, 'Conversation report failed');
    const complaintId = reportRes.body.complaintId as string;

    const complaintPatch = await request(http)
      .patch(`/admin/complaints/${complaintId}/status`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ status: 'INVESTIGATING', note: 'Moderator started review' });
    assert(complaintPatch.status === 200, 'Complaint status update failed');

    const verRecord = await prisma.verificationRecord.create({
      data: {
        userId: worker.userId,
        verificationType: VerificationType.CNIC_NADRA,
        verificationStatus: 'PENDING',
      },
    });
    const verPatch = await request(http)
      .patch(`/admin/verifications/${verRecord.id}/status`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ status: 'VERIFIED', notes: 'Document verified' });
    assert(verPatch.status === 200, 'Verification status update failed');

    const finalWorkerNotifs = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${worker.token}`);
    const finalTypes = new Set(finalWorkerNotifs.body.items.map((i: any) => i.type));
    assert(finalTypes.has('NEW_MESSAGE'), 'Missing NEW_MESSAGE notification');
    assert(finalTypes.has('COMPLAINT_UPDATED'), 'Missing COMPLAINT_UPDATED notification');
    assert(finalTypes.has('VERIFICATION_STATUS_UPDATED'), 'Missing VERIFICATION_STATUS_UPDATED notification');

    console.log(
      'Phase 6 integration checks passed (notifications, preferences, security alerts, relationship-gated messaging, Socket.IO real-time, read receipts, pagination, spam guard, admin isolation, safety reporting).',
    );
  } finally {
    workerSocket?.disconnect();
    for (const userId of createdUserIds) {
      await prisma.complaint.deleteMany({ where: { complainantUserId: userId } }).catch(() => undefined);
      await prisma.message.deleteMany({ where: { senderUserId: userId } }).catch(() => undefined);
      await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    }
    await app.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
