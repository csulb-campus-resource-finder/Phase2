// UC #11: Carpool routes used by the Carpool tab (/api/carpool/...), tested with an in-memory Prisma stand-in.
import request from 'supertest';
import express from 'express';
import { describe, expect, test, beforeEach } from '@jest/globals';
import {
  createCarpoolRouter,
  isCompatibleMatch,
  placesMatch,
  validatePostInput,
} from '../src/phase2/routes/carpoolPosts.routes.js';

function makeFakePrisma() {
  let posts: any[] = [];
  let requests: any[] = [];
  let n = 0;
  const matchesWhere = (row: any, where: any = {}) =>
    Object.entries(where).every(([key, cond]: [string, any]) => {
      if (cond && typeof cond === 'object' && 'contains' in cond) {
        return String(row[key]).toLowerCase().includes(String(cond.contains).toLowerCase());
      }
      if (cond && typeof cond === 'object' && 'in' in cond) return cond.in.includes(row[key]);
      return row[key] === cond;
    });
  const withRequests = (p: any) => ({ ...p, requests: requests.filter((r) => r.postId === p.id) });
  return {
    carpoolPost: {
      findMany: async ({ where, include }: any = {}) =>
        posts.filter((p) => matchesWhere(p, where)).map((p) => (include?.requests ? withRequests(p) : { ...p })),
      findUnique: async ({ where }: any) => posts.find((p) => p.id === where.id) ?? null,
      create: async ({ data }: any) => {
        const row = { id: `post-${++n}`, createdAt: new Date(), savedAlert: false, ...data };
        posts.push(row);
        return withRequests(row);
      },
      update: async ({ where, data }: any) => {
        const row = posts.find((p) => p.id === where.id);
        if (data.availableSeats?.decrement) row.availableSeats -= data.availableSeats.decrement;
        return row;
      },
    },
    carpoolMatchRequest: {
      findFirst: async ({ where }: any) => requests.find((r) => matchesWhere(r, where)) ?? null,
      findMany: async ({ where }: any) =>
        requests.filter((r) => matchesWhere(r, where)).map((r) => ({ ...r, post: posts.find((p) => p.id === r.postId) })),
      findUnique: async ({ where }: any) => {
        const r = requests.find((x) => x.requestId === where.requestId);
        return r ? { ...r, post: posts.find((p) => p.id === r.postId) } : null;
      },
      create: async ({ data }: any) => {
        const row = { requestId: `req-${++n}`, updatedAt: new Date(), ...data };
        requests.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = requests.find((r) => r.requestId === where.requestId);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    $transaction: async (ops: Promise<any>[]) => Promise.all(ops),
    reset() {
      posts = [];
      requests = [];
    },
  };
}

const prisma = makeFakePrisma();
const app = express();
app.use(express.json());
app.use('/api/carpool', createCarpoolRouter(prisma));

const driverPost = {
  userId: 'driver@student.csulb.edu',
  displayName: 'Maya R.',
  role: 'DRIVER',
  originArea: 'Torrance 90501',
  destination: 'CSULB ECS',
  departureDate: '2026-12-14',
  departureTime: '08:00',
  availableSeats: 1,
};

describe('UC #11 carpool helpers', () => {
  test('validatePostInput lists every missing trip field (ext. 2a)', () => {
    const result = validatePostInput({ role: 'DRIVER', userId: 'a@b.edu' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/display name.*travel location.*destination.*date.*time/);
  });

  test('placesMatch compares by shared words, ignoring "CSULB"', () => {
    expect(placesMatch('Torrance 90501', 'torrance')).toBe(true);
    expect(placesMatch('CSULB ECS', 'CSULB Library')).toBe(false);
    expect(placesMatch('CSULB ECS', 'ECS building')).toBe(true);
  });

  test('isCompatibleMatch needs the opposite role, same day and a time within 45 minutes', () => {
    const q = { role: 'RIDER' as const, originArea: 'Torrance', destination: 'ECS', departureDate: '2026-12-14', departureTime: '08:30' };
    expect(isCompatibleMatch(driverPost, q)).toBe(true);
    expect(isCompatibleMatch(driverPost, { ...q, departureTime: '09:00' })).toBe(false);
    expect(isCompatibleMatch(driverPost, { ...q, role: 'DRIVER' })).toBe(false);
    expect(isCompatibleMatch(driverPost, { ...q, userId: driverPost.userId })).toBe(false);
  });
});

describe('UC #11 /api/carpool routes', () => {
  beforeEach(() => prisma.reset());

  test('create post → find match → request → driver accepts (seat taken)', async () => {
    const created = await request(app).post('/api/carpool/posts').send(driverPost);
    expect(created.status).toBe(201);
    expect(created.body.data.savedAlert).toBe(true); // no rider yet → search saved
    const postId = created.body.data.id;

    const matches = await request(app).get('/api/carpool/matches').query({
      role: 'RIDER', originArea: 'Torrance', destination: 'ECS', departureDate: '2026-12-14', departureTime: '08:15', userId: 'rider@student.csulb.edu',
    });
    expect(matches.status).toBe(200);
    expect(matches.body.data.map((p: any) => p.id)).toEqual([postId]);

    const sent = await request(app).post(`/api/carpool/posts/${postId}/requests`).send({ requesterId: 'rider@student.csulb.edu', requesterName: 'Devon' });
    expect(sent.status).toBe(201);
    const requestId = sent.body.data.requestId;

    const notOwner = await request(app).patch(`/api/carpool/requests/${requestId}`).send({ status: 'ACCEPTED', actorId: 'rider@student.csulb.edu' });
    expect(notOwner.status).toBe(403);

    const accepted = await request(app).patch(`/api/carpool/requests/${requestId}`).send({ status: 'ACCEPTED', actorId: driverPost.userId });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.status).toBe('ACCEPTED');

    const list = await request(app).get('/api/carpool/posts');
    expect(list.body.data[0].availableSeats).toBe(0);

    const mine = await request(app).get('/api/carpool/requests').query({ requesterId: 'rider@student.csulb.edu' });
    expect(mine.body.data[0].status).toBe('ACCEPTED');
    expect(mine.body.data[0].post.id).toBe(postId);
  });

  test('declined request is reported back to the rider (ext. 7a)', async () => {
    const created = await request(app).post('/api/carpool/posts').send({ ...driverPost, availableSeats: 2 });
    const sent = await request(app).post(`/api/carpool/posts/${created.body.data.id}/requests`).send({ requesterId: 'r2', requesterName: 'Sora' });
    const declined = await request(app).patch(`/api/carpool/requests/${sent.body.data.requestId}`).send({ status: 'DECLINED', actorId: driverPost.userId });
    expect(declined.body.data.status).toBe('DECLINED');
    const again = await request(app).patch(`/api/carpool/requests/${sent.body.data.requestId}`).send({ status: 'ACCEPTED', actorId: driverPost.userId });
    expect(again.status).toBe(409);
  });

  test('missing search fields and own-post requests are rejected', async () => {
    const missing = await request(app).get('/api/carpool/matches').query({ role: 'RIDER' });
    expect(missing.status).toBe(400);
    expect(missing.body.error).toMatch(/travel location/);

    const created = await request(app).post('/api/carpool/posts').send(driverPost);
    const own = await request(app).post(`/api/carpool/posts/${created.body.data.id}/requests`).send({ requesterId: driverPost.userId });
    expect(own.status).toBe(400);
  });
});
