/**
 * Integration tests — require the dev stack:
 *   pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm --filter @smart-assets/api dev
 * Or run against a started app via supertest below (in-process).
 */
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Auth + RBAC (integration)', () => {
  let app: INestApplication;
  let adminToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health', 'graphql'] });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rejects bad credentials', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ userId: 'admin', password: 'wrong' })
      .expect(401);
  });

  it('logs in the seeded admin and returns a token pair', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ userId: 'admin', password: 'Password1!' })
      .expect(201);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
    expect(res.body.user.userType).toBe('ADMIN');
    adminToken = res.body.accessToken;
  });

  it('serves /auth/me with the access token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(res.body.userId).toBe('admin');
    expect(res.body.passwordHash).toBeUndefined();
  });

  it('rotates refresh tokens', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ userId: 'admin', password: 'Password1!' });
    const first = login.body.refreshToken;
    const refreshed = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .send({ refreshToken: first })
      .expect(201);
    expect(refreshed.body.accessToken).toBeDefined();
    // the old token is revoked
    await request(app.getHttpServer()).post('/api/auth/refresh').send({ refreshToken: first }).expect(401);
  });

  it('blocks unauthenticated access to protected routes', async () => {
    await request(app.getHttpServer()).get('/api/users').expect(401);
  });

  it('lists departments with server-side pagination', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/masters/departments?page=1&pageSize=3&sortBy=code')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(res.body.rows.length).toBeLessThanOrEqual(3);
    expect(res.body.total).toBeGreaterThanOrEqual(6);
  });

  it('returns 409 on stale-version updates (optimistic concurrency)', async () => {
    const list = await request(app.getHttpServer())
      .get('/api/masters/departments?page=1&pageSize=1')
      .set('Authorization', `Bearer ${adminToken}`);
    const dep = list.body.rows[0];
    await request(app.getHttpServer())
      .put(`/api/masters/departments/${dep.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: dep.code, name: dep.name + ' v2', isActive: true, version: dep.version })
      .expect(200);
    // same (now stale) version again
    await request(app.getHttpServer())
      .put(`/api/masters/departments/${dep.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: dep.code, name: dep.name + ' v3', isActive: true, version: dep.version })
      .expect(409);
  });
});
