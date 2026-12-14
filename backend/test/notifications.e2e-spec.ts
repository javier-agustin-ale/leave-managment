import { ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  LeaveStatus,
  LeaveType,
  NotificationDeliveryStatus,
  NotificationEventType,
  Role,
  SlackConnectionStatus,
  type NotificationChannel,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import type { AuthenticatedUser } from '../src/auth/interfaces/authenticated-user.interface.js';
import { HolidaysService } from '../src/holidays/holidays.service.js';
import { EmailNotificationProvider } from '../src/notifications/providers/email/email-notification.provider.js';
import type { NotificationMessage } from '../src/notifications/notifications.types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const FRONTEND_ORIGIN = 'http://localhost:4200';
const COMPANY_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COMPANY_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const EMPLOYEE_A = '10000000-0000-4000-8000-000000000001';
const LEADER_A = '10000000-0000-4000-8000-000000000002';
const ADMIN_A = '10000000-0000-4000-8000-000000000003';
const EMPLOYEE_B = '20000000-0000-4000-8000-000000000001';
const LEADER_B = '20000000-0000-4000-8000-000000000002';
const ADMIN_B = '20000000-0000-4000-8000-000000000003';
const WEBHOOK_A =
  'https://hooks.slack.com/services/T00000000/B00000000/AAAAAAAAAAAAAAAAAAAAAAAA';
const WEBHOOK_B =
  'https://hooks.slack.com/services/T00000000/B00000000/BBBBBBBBBBBBBBBBBBBBBBBB';

type TestUser = AuthenticatedUser & {
  fullName: string;
  isActive: boolean;
  notificationPreferences: { emailEnabled: boolean } | null;
};

interface StoredLeaveRequest {
  id: string;
  companyId: string;
  userId: string;
  type: LeaveType;
  startDate: Date;
  endDate: Date;
  startAfternoon: boolean;
  endMorning: boolean;
  workingDays: number;
  reason: string | null;
  reviewerComment: string | null;
  reviewerId: string | null;
  reviewer: { id: string; fullName: string } | null;
  backupTeamLeaderId: string | null;
  status: LeaveStatus;
  createdAt: Date;
  updatedAt: Date;
  user: TestUser;
}

interface SlackRow {
  companyId: string;
  enabled: boolean;
  webhookUrlEncrypted: string | null;
  channelName: string | null;
  connectionStatus: SlackConnectionStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface NotificationRow {
  id: string;
  companyId: string;
  leaveRequestId: string;
  recipientUserId: string;
  channel: NotificationChannel;
  eventType: NotificationEventType;
  status: NotificationDeliveryStatus;
  errorInfo: string | null;
  attemptCount: number;
  nextAttemptAt: Date | null;
  lockedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const users = new Map<string, TestUser>([
  [
    EMPLOYEE_A,
    {
      id: EMPLOYEE_A,
      companyId: COMPANY_A,
      email: 'employee-a@example.test',
      fullName: 'Employee A',
      role: Role.EMPLOYEE,
      teamLeaderId: LEADER_A,
      isActive: true,
      notificationPreferences: null,
    },
  ],
  [
    LEADER_A,
    {
      id: LEADER_A,
      companyId: COMPANY_A,
      email: 'leader-a@example.test',
      fullName: 'Team Leader A',
      role: Role.TEAM_LEADER,
      teamLeaderId: null,
      isActive: true,
      notificationPreferences: null,
    },
  ],
  [
    ADMIN_A,
    {
      id: ADMIN_A,
      companyId: COMPANY_A,
      email: 'admin-a@example.test',
      fullName: 'Administrator A',
      role: Role.ADMINISTRATOR,
      teamLeaderId: null,
      isActive: true,
      notificationPreferences: null,
    },
  ],
  [
    EMPLOYEE_B,
    {
      id: EMPLOYEE_B,
      companyId: COMPANY_B,
      email: 'employee-b@example.test',
      fullName: 'Employee B',
      role: Role.EMPLOYEE,
      teamLeaderId: LEADER_B,
      isActive: true,
      notificationPreferences: null,
    },
  ],
  [
    LEADER_B,
    {
      id: LEADER_B,
      companyId: COMPANY_B,
      email: 'leader-b@example.test',
      fullName: 'Team Leader B',
      role: Role.TEAM_LEADER,
      teamLeaderId: null,
      isActive: true,
      notificationPreferences: null,
    },
  ],
  [
    ADMIN_B,
    {
      id: ADMIN_B,
      companyId: COMPANY_B,
      email: 'admin-b@example.test',
      fullName: 'Administrator B',
      role: Role.ADMINISTRATOR,
      teamLeaderId: null,
      isActive: true,
      notificationPreferences: null,
    },
  ],
]);

const leaveRequests = new Map<string, StoredLeaveRequest>();
const emailSettings = new Map<
  string,
  { companyId: string; emailEnabled: boolean }
>();
const slackSettings = new Map<string, SlackRow>();
const notificationRows = new Map<string, NotificationRow>();
const deliveryIdsByKey = new Map<string, string>();

const emailSend = vi.fn(async (_message: NotificationMessage) => ({
  success: true as const,
}));

const prismaMock = {
  user: {
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
      return users.get(where.id) ?? null;
    }),
    findFirst: vi.fn(
      async ({
        where,
      }: {
        where: {
          id?: string;
          companyId?: string;
          role?: Role;
          isActive?: boolean;
        };
      }) => {
        const user = where.id ? users.get(where.id) : null;
        if (
          !user ||
          (where.companyId && user.companyId !== where.companyId) ||
          (where.role && user.role !== where.role) ||
          (where.isActive && !user.isActive)
        ) {
          return null;
        }
        return user;
      },
    ),
  },
  leaveRequest: {
    findFirst: vi.fn(
      async ({ where }: { where: { id: string; companyId: string } }) => {
        const leaveRequest = leaveRequests.get(where.id);
        return leaveRequest?.companyId === where.companyId
          ? leaveRequest
          : null;
      },
    ),
    findMany: vi.fn(async () => []),
    findUnique: vi.fn(
      async ({ where }: { where: { id: string; companyId: string } }) => {
        const leaveRequest = leaveRequests.get(where.id);
        return leaveRequest?.companyId === where.companyId
          ? leaveRequest
          : null;
      },
    ),
    create: vi.fn(
      async ({
        data,
      }: {
        data: {
          companyId: string;
          userId: string;
          type: LeaveType;
          startDate: Date;
          endDate: Date;
          startAfternoon: boolean;
          endMorning: boolean;
          workingDays: number;
          reason?: string;
          backupTeamLeaderId?: string;
        };
      }) => {
        const user = users.get(data.userId);
        if (!user || user.companyId !== data.companyId) {
          throw new Error('Test fixture user is missing');
        }
        const now = new Date();
        const leaveRequest: StoredLeaveRequest = {
          id: randomUUID(),
          companyId: data.companyId,
          userId: data.userId,
          type: data.type,
          startDate: data.startDate,
          endDate: data.endDate,
          startAfternoon: data.startAfternoon,
          endMorning: data.endMorning,
          workingDays: data.workingDays,
          reason: data.reason ?? null,
          reviewerComment: null,
          reviewerId: null,
          reviewer: null,
          backupTeamLeaderId: data.backupTeamLeaderId ?? null,
          status: LeaveStatus.PENDING,
          createdAt: now,
          updatedAt: now,
          user,
        };
        leaveRequests.set(leaveRequest.id, leaveRequest);
        return leaveRequest;
      },
    ),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string; companyId: string; status: LeaveStatus };
        data: {
          status: LeaveStatus;
          reviewerComment?: string;
          reviewerId: string;
        };
      }) => {
        const leaveRequest = leaveRequests.get(where.id);
        if (
          !leaveRequest ||
          leaveRequest.companyId !== where.companyId ||
          leaveRequest.status !== where.status
        ) {
          return { count: 0 };
        }
        leaveRequest.status = data.status;
        leaveRequest.reviewerComment = data.reviewerComment ?? null;
        leaveRequest.reviewerId = data.reviewerId;
        const reviewer = users.get(data.reviewerId);
        leaveRequest.reviewer = reviewer
          ? { id: reviewer.id, fullName: reviewer.fullName }
          : null;
        leaveRequest.updatedAt = new Date();
        return { count: 1 };
      },
    ),
  },
  companyNotificationSettings: {
    findUnique: vi.fn(async ({ where }: { where: { companyId: string } }) => {
      return emailSettings.get(where.companyId) ?? null;
    }),
    upsert: vi.fn(
      async ({
        where,
        create,
        update,
      }: {
        where: { companyId: string };
        create: { companyId: string; emailEnabled?: boolean };
        update: { emailEnabled?: boolean };
      }) => {
        const existing = emailSettings.get(where.companyId);
        const row = {
          companyId: where.companyId,
          emailEnabled:
            update.emailEnabled ??
            existing?.emailEnabled ??
            create.emailEnabled ??
            false,
        };
        emailSettings.set(where.companyId, row);
        return row;
      },
    ),
  },
  companySlackIntegration: {
    findUnique: vi.fn(async ({ where }: { where: { companyId: string } }) => {
      return slackSettings.get(where.companyId) ?? null;
    }),
    upsert: vi.fn(
      async ({
        where,
        create,
        update,
      }: {
        where: { companyId: string };
        create: Partial<SlackRow> & { companyId: string };
        update: Partial<SlackRow>;
      }) => {
        const existing = slackSettings.get(where.companyId);
        const now = new Date();
        const row: SlackRow = {
          companyId: where.companyId,
          enabled:
            update.enabled ?? existing?.enabled ?? create.enabled ?? false,
          webhookUrlEncrypted:
            update.webhookUrlEncrypted ??
            existing?.webhookUrlEncrypted ??
            create.webhookUrlEncrypted ??
            null,
          channelName:
            update.channelName ??
            existing?.channelName ??
            create.channelName ??
            null,
          connectionStatus:
            update.connectionStatus ??
            existing?.connectionStatus ??
            create.connectionStatus ??
            SlackConnectionStatus.NOT_CONFIGURED,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        slackSettings.set(where.companyId, row);
        return row;
      },
    ),
  },
  notificationDelivery: {
    upsert: vi.fn(
      async ({
        where,
        create,
      }: {
        where: {
          companyId_leaveRequestId_recipientUserId_channel_eventType: {
            companyId: string;
            leaveRequestId: string;
            recipientUserId: string;
            channel: NotificationChannel;
            eventType: NotificationEventType;
          };
        };
        create: {
          companyId: string;
          leaveRequestId: string;
          recipientUserId: string;
          channel: NotificationChannel;
          eventType: NotificationEventType;
        };
      }) => {
        const key = Object.values(
          where.companyId_leaveRequestId_recipientUserId_channel_eventType,
        ).join(':');
        let id = deliveryIdsByKey.get(key);
        if (!id) {
          id = randomUUID();
          const now = new Date();
          notificationRows.set(id, {
            id,
            ...create,
            status: NotificationDeliveryStatus.PENDING,
            errorInfo: null,
            attemptCount: 0,
            nextAttemptAt: now,
            lockedAt: null,
            createdAt: now,
            updatedAt: now,
          });
          deliveryIdsByKey.set(key, id);
        }
        return { id };
      },
    ),
    findMany: vi.fn(
      async ({
        where,
        take,
      }: {
        where: {
          id?: string;
          status: NotificationDeliveryStatus;
          attemptCount: { lt: number };
          nextAttemptAt: { lte: Date };
          OR: Array<{ lockedAt: null } | { lockedAt: { lt: Date } }>;
        };
        take: number;
      }) => {
        const staleLockDate = where.OR.find(
          (condition): condition is { lockedAt: { lt: Date } } =>
            'lockedAt' in condition && condition.lockedAt !== null,
        )?.lockedAt.lt;
        return [...notificationRows.values()]
          .filter(
            (row) =>
              (!where.id || row.id === where.id) &&
              row.status === where.status &&
              row.attemptCount < where.attemptCount.lt &&
              row.nextAttemptAt !== null &&
              row.nextAttemptAt <= where.nextAttemptAt.lte &&
              (row.lockedAt === null ||
                (staleLockDate !== undefined && row.lockedAt < staleLockDate)),
          )
          .slice(0, take)
          .map(
            ({
              id,
              companyId,
              leaveRequestId,
              recipientUserId,
              channel,
              eventType,
              attemptCount,
            }) => ({
              id,
              companyId,
              leaveRequestId,
              recipientUserId,
              channel,
              eventType,
              attemptCount,
            }),
          );
      },
    ),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: {
          id: string;
          lockedAt?: Date;
          status?: NotificationDeliveryStatus;
          attemptCount?: { lt: number };
          nextAttemptAt?: { lte: Date };
        };
        data: {
          status?: NotificationDeliveryStatus;
          errorInfo?: string | null;
          nextAttemptAt?: Date | null;
          lockedAt?: Date | null;
          attemptCount?: { increment: number };
        };
      }) => {
        const row = notificationRows.get(where.id);
        if (
          !row ||
          (where.lockedAt &&
            row.lockedAt?.getTime() !== where.lockedAt.getTime()) ||
          (where.status && row.status !== where.status) ||
          (where.attemptCount && row.attemptCount >= where.attemptCount.lt) ||
          (where.nextAttemptAt &&
            (!row.nextAttemptAt || row.nextAttemptAt > where.nextAttemptAt.lte))
        ) {
          return { count: 0 };
        }
        if (data.status !== undefined) row.status = data.status;
        if (data.errorInfo !== undefined) row.errorInfo = data.errorInfo;
        if (data.nextAttemptAt !== undefined) {
          row.nextAttemptAt = data.nextAttemptAt;
        }
        if (data.lockedAt !== undefined) row.lockedAt = data.lockedAt;
        if (data.attemptCount) {
          row.attemptCount += data.attemptCount.increment;
        }
        row.updatedAt = new Date();
        return { count: 1 };
      },
    ),
  },
};

const emailProviderMock = {
  channel: 'email' as const,
  send: emailSend,
  testConnection: vi.fn(async () => ({ success: true as const })),
  getSenderAddress: () => 'notifications@example.test',
};

describe('Notification system (e2e)', () => {
  let app: import('@nestjs/common').INestApplication<App>;
  let tokens: Map<string, string>;
  let slackStatus = 200;
  let originalEnvironment: Record<string, string | undefined>;

  beforeAll(async () => {
    originalEnvironment = {
      JWT_SECRET: process.env.JWT_SECRET,
      SLACK_WEBHOOK_ENCRYPTION_KEY: process.env.SLACK_WEBHOOK_ENCRYPTION_KEY,
      FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      EMAIL_FROM_ADDRESS: process.env.EMAIL_FROM_ADDRESS,
      RESEND_DEBUG: process.env.RESEND_DEBUG,
    };
    process.env.JWT_SECRET = 'notification-e2e-jwt-secret';
    process.env.SLACK_WEBHOOK_ENCRYPTION_KEY = 'a'.repeat(64);
    process.env.FRONTEND_ORIGIN = FRONTEND_ORIGIN;
    process.env.RESEND_API_KEY = '';
    process.env.EMAIL_FROM_ADDRESS = '';
    process.env.RESEND_DEBUG = 'false';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(slackStatus === 200 ? 'ok' : 'error', {
        status: slackStatus,
      });
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(EmailNotificationProvider)
      .useValue(emailProviderMock)
      .overrideProvider(HolidaysService)
      .useValue({ getPublicHolidays: vi.fn(async () => []) })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();

    const jwt = app.get(JwtService);
    tokens = new Map(
      [...users.keys()].map((userId) => [userId, jwt.sign({ sub: userId })]),
    );
  });

  beforeEach(() => {
    leaveRequests.clear();
    emailSettings.clear();
    slackSettings.clear();
    notificationRows.clear();
    deliveryIdsByKey.clear();
    emailSend.mockClear();
    emailSend.mockResolvedValue({ success: true });
    fetch.mockClear();
    slackStatus = 200;
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  const authorization = (userId: string) =>
    `Bearer ${tokens.get(userId) ?? ''}`;

  const withOrigin = (requestBuilder: ReturnType<typeof request>) =>
    requestBuilder.set('Origin', FRONTEND_ORIGIN);

  async function enableEmail(
    companyId: string,
    enabled: boolean,
  ): Promise<void> {
    await withOrigin(
      request(app.getHttpServer())
        .patch('/notifications/email-settings')
        .set(
          'Authorization',
          authorization(companyId === COMPANY_A ? ADMIN_A : ADMIN_B),
        ),
    )
      .send({ emailEnabled: enabled })
      .expect(200);
  }

  async function configureSlack(
    adminId: string,
    enabled: boolean,
    webhookUrl?: string,
  ): Promise<void> {
    await withOrigin(
      request(app.getHttpServer())
        .patch('/notifications/slack-integration')
        .set('Authorization', authorization(adminId)),
    )
      .send({ enabled, ...(webhookUrl ? { webhookUrl } : {}) })
      .expect(200);
  }

  async function createLeaveRequest(
    employeeId = EMPLOYEE_A,
  ): Promise<{ id: string }> {
    prismaMock.companyNotificationSettings.findUnique.mockClear();
    prismaMock.companySlackIntegration.findUnique.mockClear();
    const response = await withOrigin(
      request(app.getHttpServer())
        .post('/leave-requests')
        .set('Authorization', authorization(employeeId)),
    )
      .send({
        type: LeaveType.SICK,
        startDate: '2026-12-15T00:00:00.000Z',
        endDate: '2026-12-16T00:00:00.000Z',
        reason: 'E2E notification test',
      })
      .expect(201);
    await waitForDispatchLookups();
    return response.body as { id: string };
  }

  async function waitForDispatchLookups(): Promise<void> {
    await vi.waitFor(() => {
      expect(
        prismaMock.companyNotificationSettings.findUnique,
      ).toHaveBeenCalled();
      expect(prismaMock.companySlackIntegration.findUnique).toHaveBeenCalled();
    });
    await new Promise<void>((resolve) => setImmediate(resolve));
  }

  it('notifies the responsible Team Leader through enabled email and Slack channels', async () => {
    await enableEmail(COMPANY_A, true);
    await configureSlack(ADMIN_A, true, WEBHOOK_A);

    await createLeaveRequest();

    await vi.waitFor(() => {
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({
          recipient: 'leader-a@example.test',
          subject: 'New leave request',
        }),
      );
      expect(fetch).toHaveBeenCalledWith(
        WEBHOOK_A,
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('emails the employee after a Team Leader approves a request', async () => {
    await enableEmail(COMPANY_A, true);
    const { id } = await createLeaveRequest();
    await vi.waitFor(() =>
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({ recipient: 'leader-a@example.test' }),
      ),
    );
    emailSend.mockClear();

    await withOrigin(
      request(app.getHttpServer())
        .patch(`/leave-requests/${id}/review`)
        .set('Authorization', authorization(LEADER_A)),
    )
      .send({ status: LeaveStatus.APPROVED })
      .expect(200);

    await vi.waitFor(() =>
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({
          recipient: 'employee-a@example.test',
          subject: 'Your leave request was approved',
        }),
      ),
    );
  });

  it('emails the employee after a Team Leader rejects a request', async () => {
    await enableEmail(COMPANY_A, true);
    const { id } = await createLeaveRequest();
    await vi.waitFor(() =>
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({ recipient: 'leader-a@example.test' }),
      ),
    );
    emailSend.mockClear();

    await withOrigin(
      request(app.getHttpServer())
        .patch(`/leave-requests/${id}/review`)
        .set('Authorization', authorization(LEADER_A)),
    )
      .send({ status: LeaveStatus.REJECTED })
      .expect(200);

    await vi.waitFor(() =>
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({
          recipient: 'employee-a@example.test',
          subject: 'Your leave request was rejected',
        }),
      ),
    );
  });

  it('does not call Slack when the company Slack integration is disabled', async () => {
    await enableEmail(COMPANY_A, true);
    await configureSlack(ADMIN_A, false);

    await createLeaveRequest();

    await vi.waitFor(() =>
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({ recipient: 'leader-a@example.test' }),
      ),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not send email when the company email integration is disabled', async () => {
    await configureSlack(ADMIN_A, false);

    await createLeaveRequest();

    expect(emailSend).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps email delivery successful when the Slack provider fails', async () => {
    slackStatus = 500;
    await enableEmail(COMPANY_A, true);
    await configureSlack(ADMIN_A, true, WEBHOOK_A);

    await createLeaveRequest();

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        WEBHOOK_A,
        expect.objectContaining({ method: 'POST' }),
      );
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({ recipient: 'leader-a@example.test' }),
      );
    });
    expect(notificationRows.size).toBe(2);
    expect(
      [...notificationRows.values()].find(
        (delivery) => delivery.channel === 'slack',
      )?.errorInfo,
    ).toBe('http_error');
  });

  it('does not use Company B notification settings or webhook for Company A', async () => {
    await enableEmail(COMPANY_B, true);
    await configureSlack(ADMIN_B, true, WEBHOOK_B);

    await createLeaveRequest(EMPLOYEE_A);
    await waitForDispatchLookups();
    expect(emailSend).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();

    await enableEmail(COMPANY_A, true);
    await configureSlack(ADMIN_A, true, WEBHOOK_A);
    await createLeaveRequest(EMPLOYEE_A);

    await vi.waitFor(() => {
      expect(emailSend).toHaveBeenCalledWith(
        expect.objectContaining({ recipient: 'leader-a@example.test' }),
      );
      expect(fetch).toHaveBeenCalledWith(
        WEBHOOK_A,
        expect.objectContaining({ method: 'POST' }),
      );
    });
    expect(fetch).not.toHaveBeenCalledWith(WEBHOOK_B, expect.anything());
  });

  it('rejects employee requests to manage company integrations', async () => {
    const patchSlack = withOrigin(
      request(app.getHttpServer())
        .patch('/notifications/slack-integration')
        .set('Authorization', authorization(EMPLOYEE_A)),
    ).send({ enabled: true, webhookUrl: WEBHOOK_A });
    const deleteSlack = withOrigin(
      request(app.getHttpServer())
        .delete('/notifications/slack-integration')
        .set('Authorization', authorization(EMPLOYEE_A)),
    );
    const testSlack = withOrigin(
      request(app.getHttpServer())
        .post('/notifications/slack-integration/test')
        .set('Authorization', authorization(EMPLOYEE_A)),
    );
    const patchEmail = withOrigin(
      request(app.getHttpServer())
        .patch('/notifications/email-settings')
        .set('Authorization', authorization(EMPLOYEE_A)),
    ).send({ emailEnabled: true });

    await Promise.all([
      patchSlack.expect(403),
      deleteSlack.expect(403),
      testSlack.expect(403),
      patchEmail.expect(403),
    ]);
    expect(fetch).not.toHaveBeenCalled();
    expect(emailSend).not.toHaveBeenCalled();
  });
});
