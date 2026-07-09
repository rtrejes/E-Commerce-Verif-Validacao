import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, uniqueEmail } from './utils/test-app.util';

describe('Auth (e2e)', () => {
  let app: INestApplication;
  const password = 'Qwerty123';
  const email = uniqueEmail('auth');

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/register', () => {
    it('registers a new user and never returns the password hash', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ name: 'Auth Test', email, password })
        .expect(201);

      expect(res.body).toMatchObject({ name: 'Auth Test', email });
      expect(res.body.password).toBeUndefined();
      expect(res.body.roles).toBe('customer');
    });

    it('rejects a duplicate email with 400', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ name: 'Auth Test Duplicate', email, password })
        .expect(400);
    });

    it('rejects an invalid payload (bad email, short password, empty name) with 400', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ name: '', email: 'not-an-email', password: '123' })
        .expect(400);
    });
  });

  describe('POST /auth/login', () => {
    it('rejects a nonexistent email with 401', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: uniqueEmail('nobody'), password })
        .expect(401);
    });

    it('rejects a wrong password with 401', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: 'WrongPassword1' })
        .expect(401);
    });

    it('logs in with correct credentials and sets auth cookies', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe(email);

      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(cookies.some((c) => c.startsWith('Authentication='))).toBe(true);
      expect(cookies.some((c) => c.startsWith('IsAuthenticated='))).toBe(
        true,
      );
    });
  });

  describe('GET /auth/status', () => {
    it('returns status:false when no auth cookie is sent', async () => {
      const res = await request(app.getHttpServer())
        .get('/auth/status')
        .expect(200);

      expect(res.body.status).toBe(false);
    });

    it('returns status:true and the current user when logged in', async () => {
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login').send({ email, password }).expect(201);

      const res = await agent.get('/auth/status').expect(200);
      expect(res.body.status).toBe(true);
      expect(res.body.user.email).toBe(email);
    });
  });

  describe('POST /auth/logout', () => {
    it('clears the auth cookies', async () => {
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login').send({ email, password }).expect(201);

      const res = await agent.post('/auth/logout').expect(200);
      expect(res.body.success).toBe(true);

      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(
        cookies.some((c) => /Authentication=;/.test(c) || /Max-Age=0/.test(c)),
      ).toBe(true);
    });
  });
});
