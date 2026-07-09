import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import * as request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { User } from '../../src/user/entities/user.entity';
import { UserRoles } from '../../src/auth/roles/user-roles';

/**
 * Boots a full Nest application for e2e tests, mirroring the global
 * configuration applied in src/main.ts (ValidationPipe + cookie-parser).
 * The previous e2e setup only called `app.init()` without this config,
 * so requests never behaved like the real, deployed application
 * (e.g. cookies were never parsed, validation was never enforced).
 */
export async function createTestApp(): Promise<INestApplication> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.use(cookieParser());
  await app.init();
  return app;
}

/**
 * There is no API endpoint to create/promote an admin user (UpdateUserDto
 * only allows updating `name`, and registration always defaults `roles`
 * to 'customer'). To exercise admin-only routes we reach directly into
 * the TypeORM repository the running app already has, exactly like a
 * one-off DB seed/migration would in a real environment.
 */
export async function promoteToAdmin(
  app: INestApplication,
  email: string,
): Promise<void> {
  const userRepo: Repository<User> = app.get(getRepositoryToken(User));
  await userRepo.update({ email }, { roles: UserRoles.Admin });
}

/** Generates a collision-free email so specs can run repeatedly against a persistent DB. */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1e6)}@e2e-test.com`;
}

/** Generates a collision-free name for entities with unique constraints / easy lookups. */
export function uniqueName(prefix = 'name'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/** Registers + logs a user in, returning a cookie-persisting agent plus the raw user record. */
export async function registerAndLogin(
  app: INestApplication,
  overrides: { name?: string; email?: string; password?: string } = {},
) {
  const email = overrides.email ?? uniqueEmail();
  const password = overrides.password ?? 'Qwerty123';
  const name = overrides.name ?? 'Test User';

  await request(app.getHttpServer())
    .post('/auth/register')
    .send({ name, email, password })
    .expect(201);

  const agent = request.agent(app.getHttpServer());
  const loginRes = await agent
    .post('/auth/login')
    .send({ email, password })
    // AuthController#login uses @Res() manually and never calls res.status(),
    // so Nest's default status for POST (201) is what actually gets sent —
    // even though this is a login, not a resource creation.
    .expect(201);

  return { agent, email, password, name, user: loginRes.body.user };
}
