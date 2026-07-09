import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './utils/test-app.util';

describe('AppController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('/ (GET) has no root API handler (404) — Swagger is mounted here in main.ts instead', () => {
    return request(app.getHttpServer()).get('/').expect(404);
  });

  it('/does-not-exist (GET) returns 404 for unknown routes', () => {
    return request(app.getHttpServer()).get('/does-not-exist').expect(404);
  });
});
