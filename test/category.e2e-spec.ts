import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  createTestApp,
  promoteToAdmin,
  registerAndLogin,
  uniqueName,
} from './utils/test-app.util';

describe('Category (e2e)', () => {
  let app: INestApplication;
  let adminAgent: ReturnType<typeof request.agent>;
  let customerAgent: ReturnType<typeof request.agent>;
  let categoryId: number;

  beforeAll(async () => {
    app = await createTestApp();

    const admin = await registerAndLogin(app, { name: 'Category Admin' });
    await promoteToAdmin(app, admin.email);
    // roles are embedded in the DB row read on each JWT validation, not in
    // the cookie itself, so no re-login is required after the promotion.
    adminAgent = admin.agent;

    const customer = await registerAndLogin(app, { name: 'Category User' });
    customerAgent = customer.agent;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects category creation with no auth cookie (401)', async () => {
    await request(app.getHttpServer())
      .post('/category')
      .send({ name: uniqueName('Electronics'), description: 'Devices' })
      .expect(401);
  });

  it('rejects category creation for a non-admin user (403)', async () => {
    await customerAgent
      .post('/category')
      .send({ name: uniqueName('Electronics'), description: 'Devices' })
      .expect(403);
  });

  it('allows an admin to create a category', async () => {
    const name = uniqueName('Electronics');
    const res = await adminAgent
      .post('/category')
      .send({ name, description: 'Devices, gadgets, and accessories.' })
      .expect(201);

    expect(res.body).toMatchObject({ name });
    categoryId = res.body.id;
  });

  it('lists all categories without authentication', async () => {
    const res = await request(app.getHttpServer())
      .get('/category')
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.some((c: any) => c.id === categoryId)).toBe(true);
  });

  it('fetches a single category by id without authentication', async () => {
    const res = await request(app.getHttpServer())
      .get(`/category/${categoryId}`)
      .expect(200);

    expect(res.body.id).toBe(categoryId);
  });

  it('returns 404 for a category that does not exist', async () => {
    await request(app.getHttpServer()).get('/category/9999999').expect(404);
  });

  it('rejects updates from a non-admin user (403)', async () => {
    await customerAgent
      .patch(`/category/${categoryId}`)
      .send({ name: 'Hijacked' })
      .expect(403);
  });

  it('allows an admin to update a category', async () => {
    const res = await adminAgent
      .patch(`/category/${categoryId}`)
      .send({ description: 'Updated description' })
      .expect(200);

    expect(res.body.description).toBe('Updated description');
  });

  it('rejects deletion from a non-admin user (403)', async () => {
    await customerAgent.delete(`/category/${categoryId}`).expect(403);
  });

  it('allows an admin to delete a category', async () => {
    await adminAgent.delete(`/category/${categoryId}`).expect(200);
    await request(app.getHttpServer())
      .get(`/category/${categoryId}`)
      .expect(404);
  });
});
