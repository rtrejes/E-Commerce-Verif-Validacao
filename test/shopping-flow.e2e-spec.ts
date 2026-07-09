import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  createTestApp,
  promoteToAdmin,
  registerAndLogin,
  uniqueName,
} from './utils/test-app.util';

describe('Shopping flow: cart -> order -> review (e2e)', () => {
  let app: INestApplication;
  let adminAgent: ReturnType<typeof request.agent>;
  let customerAgent: ReturnType<typeof request.agent>;
  let categoryId: number;
  let productId: number;
  let orderId: number;
  let reviewId: number;

  beforeAll(async () => {
    app = await createTestApp();

    const admin = await registerAndLogin(app, { name: 'Shop Admin' });
    await promoteToAdmin(app, admin.email);
    adminAgent = admin.agent;

    const customer = await registerAndLogin(app, { name: 'Shop Customer' });
    customerAgent = customer.agent;

    const categoryRes = await adminAgent
      .post('/category')
      .send({ name: uniqueName('Books'), description: 'Books' })
      .expect(201);
    categoryId = categoryRes.body.id;

    const productRes = await adminAgent
      .post('/product')
      .send({
        name: uniqueName('Novel'),
        description: 'A great read',
        price: 50,
        stock: 20,
        categoryId,
      })
      .expect(201);
    productId = productRes.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Cart', () => {
    it('rejects cart access without auth (401)', async () => {
      await request(app.getHttpServer()).get('/cart').expect(401);
    });

    it('returns 404 before the customer has a cart', async () => {
      await customerAgent.get('/cart').expect(404);
    });

    it('adds a product to the cart', async () => {
      const res = await customerAgent
        .post('/cart/add')
        .send({ productId })
        .expect(201);

      expect(
        res.body.cartItems.some((ci: any) => ci.product.id === productId),
      ).toBe(true);
    });

    it('rejects adding the same product twice (400)', async () => {
      await customerAgent.post('/cart/add').send({ productId }).expect(400);
    });

    it('fetches the current cart', async () => {
      const res = await customerAgent.get('/cart').expect(200);
      expect(res.body.cartItems.length).toBe(1);
    });

    it('updates the quantity of an item in the cart', async () => {
      const res = await customerAgent
        .patch('/cart/update')
        .send({ productId, quantity: 3 })
        .expect(200);

      const item = res.body.cartItems.find(
        (ci: any) => ci.product.id === productId,
      );
      expect(item.quantity).toBe(3);
    });
  });

  describe('Order', () => {
    it('rejects placing an order without auth (401)', async () => {
      await request(app.getHttpServer()).post('/order').expect(401);
    });

    it('places an order from the current cart', async () => {
      const res = await customerAgent.post('/order').expect(201);

      expect(res.body.status).toBe('pending');
      expect(Number(res.body.totalAmount)).toBe(150); // 3 * 50
      orderId = res.body.id;
    });

    it('empties the cart after the order is placed', async () => {
      await customerAgent.get('/cart').expect(404);
    });

    it('rejects placing an order with an empty cart (404)', async () => {
      await customerAgent.post('/order').expect(404);
    });

    it("lists the customer's own orders", async () => {
      const res = await customerAgent.get('/order').expect(200);
      expect(res.body.some((o: any) => o.id === orderId)).toBe(true);
    });

    it('rejects a non-admin from listing all orders (403)', async () => {
      await customerAgent.get('/order/all').expect(403);
    });

    it('allows an admin to list all orders', async () => {
      const res = await adminAgent.get('/order/all').expect(200);
      expect(res.body.some((o: any) => o.id === orderId)).toBe(true);
    });

    it('rejects a non-admin from updating order status (403)', async () => {
      await customerAgent
        .patch(`/order/${orderId}/status`)
        .send({ status: 'shipped' })
        .expect(403);
    });

    it('rejects an invalid status value (400)', async () => {
      await adminAgent
        .patch(`/order/${orderId}/status`)
        .send({ status: 'not-a-real-status' })
        .expect(400);
    });

    it('allows an admin to update the order status', async () => {
      const res = await adminAgent
        .patch(`/order/${orderId}/status`)
        .send({ status: 'delivered' })
        .expect(200);

      expect(res.body.status).toBe('delivered');
    });
  });

  describe('Review', () => {
    it('rejects a review from a user who has not purchased the product (403)', async () => {
      const other = await registerAndLogin(app, { name: 'Never Bought' });
      await other.agent
        .post('/review')
        .send({ productId, rating: 5, comment: 'Great!' })
        .expect(403);
    });

    it('allows a customer to review a product they purchased', async () => {
      const res = await customerAgent
        .post('/review')
        .send({ productId, rating: 5, comment: 'Loved this book.' })
        .expect(201);

      expect(res.body).toMatchObject({ rating: 5, comment: 'Loved this book.' });
      reviewId = res.body.id;
    });

    it('rejects an out-of-range rating (400)', async () => {
      await customerAgent
        .post('/review')
        .send({ productId, rating: 7, comment: 'Too high a rating' })
        .expect(400);
    });

    it('lists reviews for a product publicly', async () => {
      const res = await request(app.getHttpServer())
        .get(`/review/product/${productId}`)
        .expect(200);

      expect(res.body.some((r: any) => r.comment === 'Loved this book.')).toBe(
        true,
      );
    });

    it("lists the customer's own reviews", async () => {
      const res = await customerAgent.get('/review').expect(200);
      expect(res.body.length).toBeGreaterThan(0);
    });

    it('rejects a non-admin from deleting a review (403)', async () => {
      await customerAgent.delete(`/review/${reviewId}`).expect(403);
    });

    it('allows an admin to delete a review', async () => {
      await adminAgent.delete(`/review/${reviewId}`).expect(200);
    });
  });
});
