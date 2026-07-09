import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  createTestApp,
  promoteToAdmin,
  registerAndLogin,
  uniqueName,
} from './utils/test-app.util';

describe('Product (e2e)', () => {
  let app: INestApplication;
  let adminAgent: ReturnType<typeof request.agent>;
  let customerAgent: ReturnType<typeof request.agent>;
  let categoryId: number;
  let productId: number;
  const productName = uniqueName('T-shirt');

  beforeAll(async () => {
    app = await createTestApp();

    const admin = await registerAndLogin(app, { name: 'Product Admin' });
    await promoteToAdmin(app, admin.email);
    adminAgent = admin.agent;

    const customer = await registerAndLogin(app, { name: 'Product User' });
    customerAgent = customer.agent;

    const categoryRes = await adminAgent
      .post('/category')
      .send({ name: uniqueName('Apparel'), description: 'Clothes' })
      .expect(201);
    categoryId = categoryRes.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects product creation from a non-admin user (403)', async () => {
    await customerAgent
      .post('/product')
      .send({
        name: productName,
        description: 'A plain t-shirt',
        price: 200,
        stock: 50,
        categoryId,
      })
      .expect(403);
  });

  it('rejects product creation with a nonexistent categoryId (404)', async () => {
    await adminAgent
      .post('/product')
      .send({
        name: uniqueName('Ghost'),
        description: 'orphan product',
        price: 10,
        stock: 1,
        categoryId: 9999999,
      })
      .expect(404);
  });

  it('allows an admin to create a product', async () => {
    const res = await adminAgent
      .post('/product')
      .send({
        name: productName,
        description: 'A plain t-shirt',
        price: 200,
        stock: 50,
        categoryId,
      })
      .expect(201);

    expect(res.body).toMatchObject({ name: productName, stock: 50 });
    productId = res.body.id;
  });

  it('lists all products publicly', async () => {
    const res = await request(app.getHttpServer())
      .get('/product')
      .expect(200);

    expect(res.body.some((p: any) => p.id === productId)).toBe(true);
  });

  it('filters products by categoryId', async () => {
    const res = await request(app.getHttpServer())
      .get(`/product?categoryId=${categoryId}`)
      .expect(200);

    expect(res.body.every((p: any) => p.category.id === categoryId)).toBe(
      true,
    );
  });

  it('filters products by productName', async () => {
    const res = await request(app.getHttpServer())
      .get(`/product?productName=${productName}`)
      .expect(200);

    expect(res.body.some((p: any) => p.id === productId)).toBe(true);
  });

  it('fetches a single product by id', async () => {
    const res = await request(app.getHttpServer())
      .get(`/product/${productId}`)
      .expect(200);

    expect(res.body.id).toBe(productId);
  });

  it('rejects product updates from a non-admin user (403)', async () => {
    await customerAgent
      .patch(`/product/${productId}`)
      .send({ price: 999 })
      .expect(403);
  });

  it('allows an admin to update a product', async () => {
    const res = await adminAgent
      .patch(`/product/${productId}`)
      .send({ price: 250 })
      .expect(200);

    expect(Number(res.body.price)).toBe(250);
  });

  it('allows an admin to update product stock directly', async () => {
    const res = await adminAgent
      .patch(`/product/${productId}/stock`)
      .send({ stock: 500 })
      .expect(200);

    expect(res.body.stock).toBe(500);
  });

  it('rejects product deletion from a non-admin user (403)', async () => {
    await customerAgent.delete(`/product/${productId}`).expect(403);
  });

  it('allows an admin to delete a product', async () => {
    await adminAgent.delete(`/product/${productId}`).expect(200);
    await request(app.getHttpServer())
      .get(`/product/${productId}`)
      .expect(404);
  });
});
