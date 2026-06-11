/** Full asset lifecycle: register → movement request → L1+L2 approvals → location updated. */
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Asset lifecycle (integration)', () => {
  let app: INestApplication;
  let server: any;
  const tokens: Record<string, string> = {};
  const stamp = Date.now();

  async function login(userId: string) {
    const res = await request(server).post('/api/auth/login').send({ userId, password: 'Password1!' });
    tokens[userId] = res.body.accessToken;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health', 'graphql'] });
    await app.init();
    server = app.getHttpServer();
    await Promise.all([login('admin'), login('maker'), login('approver1'), login('approver2')]);
  });

  afterAll(async () => {
    await app?.close();
  });

  let assetId: string;
  let toRoomId: string;
  let requestId: string;

  it('registers a new asset against leaf category + room', async () => {
    const cats = await request(server).get('/api/categories/tree').set(auth('admin'));
    const leaf = findAtLevel(cats.body, 3);
    const locs = await request(server).get('/api/locations/tree').set(auth('admin'));
    const rooms: any[] = [];
    collectAtLevel(locs.body, 4, rooms);
    toRoomId = rooms[1].id;

    const res = await request(server)
      .post('/api/assets')
      .set(auth('maker'))
      .send({
        assetCode: `IT-TEST-${stamp}`,
        description: 'Integration test asset',
        categoryId: leaf.id,
        locationId: rooms[0].id,
        barcodes: [`BC-${stamp}`],
        unitPrice: 999.5,
        quantity: 1,
        registerAs: 'PARENT',
        assetType: 'TANGIBLE',
        createdThrough: 'TEST',
        customFields: {},
      })
      .expect(201);
    assetId = res.body.id;
    expect(res.body.status).toBe('ACTIVE');
    expect(res.body.barcodes.map((b: any) => b.value)).toContain(`BC-${stamp}`);
  });

  it('rejects registering against a non-leaf category', async () => {
    const cats = await request(server).get('/api/categories/tree').set(auth('admin'));
    const root = cats.body[0];
    const locs = await request(server).get('/api/locations/tree').set(auth('admin'));
    const rooms: any[] = [];
    collectAtLevel(locs.body, 4, rooms);
    await request(server)
      .post('/api/assets')
      .set(auth('maker'))
      .send({
        assetCode: `BAD-${stamp}`,
        description: 'x',
        categoryId: root.id,
        locationId: rooms[0].id,
        barcodes: [],
        registerAs: 'PARENT',
        assetType: 'TANGIBLE',
        unitPrice: 0,
        quantity: 1,
        createdThrough: 'TEST',
        customFields: {},
      })
      .expect(400);
  });

  it('maker submits a movement request', async () => {
    const res = await request(server)
      .post('/api/movements')
      .set(auth('maker'))
      .send({ assetIds: [assetId], toLocationId: toRoomId, reason: 'integration move' })
      .expect(201);
    requestId = res.body.id;
    expect(res.body.status).toBe('PENDING');
    expect(res.body.requiredLevel).toBe(2);
  });

  it('asset is locked while the request is pending', async () => {
    await request(server)
      .post('/api/movements')
      .set(auth('maker'))
      .send({ assetIds: [assetId], toLocationId: toRoomId, reason: 'double move' })
      .expect(400);
  });

  it('maker cannot approve their own request', async () => {
    await request(server)
      .post('/api/approvals/decide')
      .set(auth('maker'))
      .send({ requestIds: [requestId], decision: 'APPROVE' })
      .expect(403);
  });

  it('level 1 approver advances the request', async () => {
    const res = await request(server)
      .post('/api/approvals/decide')
      .set(auth('approver1'))
      .send({ requestIds: [requestId], decision: 'APPROVE', comment: 'ok L1' })
      .expect(201);
    expect(res.body[0].status).toBe('PENDING');
  });

  it('level 1 approver cannot decide level 2', async () => {
    await request(server)
      .post('/api/approvals/decide')
      .set(auth('approver1'))
      .send({ requestIds: [requestId], decision: 'APPROVE' })
      .expect(403);
  });

  it('level 2 approval commits the movement', async () => {
    const res = await request(server)
      .post('/api/approvals/decide')
      .set(auth('approver2'))
      .send({ requestIds: [requestId], decision: 'APPROVE', comment: 'ok L2' })
      .expect(201);
    expect(res.body[0].status).toBe('APPROVED');

    const asset = await request(server).get(`/api/assets/${assetId}`).set(auth('admin'));
    expect(asset.body.locationId).toBe(toRoomId);
    expect(asset.body.status).toBe('ACTIVE');
  });

  function auth(user: string) {
    return { Authorization: `Bearer ${tokens[user]}` };
  }
});

function findAtLevel(nodes: any[], level: number): any {
  for (const n of nodes) {
    if (n.level === level) return n;
    const hit = n.children?.length && findAtLevel(n.children, level);
    if (hit) return hit;
  }
  return null;
}

function collectAtLevel(nodes: any[], level: number, out: any[]) {
  for (const n of nodes) {
    if (n.level === level) out.push(n);
    if (n.children?.length) collectAtLevel(n.children, level, out);
  }
}
