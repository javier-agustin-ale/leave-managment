import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AppModule } from './../src/app.module.js';
import { NotificationHistoryService } from '../src/notifications/notification-history.service.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(NotificationHistoryService)
      .useValue({ claimDue: vi.fn().mockResolvedValue([]) })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('rejects state-changing requests without a trusted Origin', () => {
    return request(app.getHttpServer()).post('/auth/logout').expect(403);
  });

  it('allows state-changing requests from the configured frontend Origin', () => {
    const frontendOrigin = app
      .get(ConfigService)
      .get('FRONTEND_ORIGIN', 'http://localhost:4200');

    return request(app.getHttpServer())
      .post('/auth/logout')
      .set('Origin', frontendOrigin)
      .expect(200)
      .expect({ message: 'Logged out' });
  });

  afterEach(async () => {
    await app.close();
  });
});
