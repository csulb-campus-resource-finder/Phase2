// UC #11: Carpool routes used by the Carpool tab (/api/carpool/...), tested with an in-memory Prisma stand-in.
import request from 'supertest';
import express from 'express';
import { describe, expect, test, beforeEach, jest } from '@jest/globals';
import { destinationsMatch, findPlace, originsMatch } from '../src/phase2/services/carpoolPlaces.js';
import {
  createCarpoolRouter,
  startCarpoolReminders,
  isCompatibleMatch,
  isPastRide,
  placesMatch,
  timeToMinutes,
  validatePostInput,
} from '../src/phase2/routes/carpoolPosts.routes.js';

function makeFakePrisma() {
  let posts: any[] = [];
  let requests: any[] = [];
  let messages: any[] = [];
  let n = 0;
  const matchesWhere = (row: any, where: any = {}) =>
    Object.entries(where).every(([key, cond]: [string, any]) => {
      if (cond && typeof cond === 'object' && 'contains' in cond) {
        return String(row[key]).toLowerCase().includes(String(cond.contains).toLowerCase());
      }
      if (cond && typeof cond === 'object' && 'in' in cond) return cond.in.includes(row[key]);
      if (cond && typeof cond === 'object' && 'gt' in cond) return row[key] > cond.gt;
      if (cond && typeof cond === 'object' && 'lt' in cond) return row[key] < cond.lt;
      return row[key] === cond;
    });
  const withRequests = (p: any) => ({ ...p, requests: requests.filter((r) => r.postId === p.id) });
  return {
    carpoolPost: {
      findMany: async ({ where, include }: any = {}) =>
        posts.filter((p) => matchesWhere(p, where)).map((p) => (include?.requests ? withRequests(p) : { ...p })),
      findUnique: async ({ where, include }: any) => {
        const p = posts.find((x) => x.id === where.id);
        return p ? (include?.requests ? withRequests(p) : { ...p }) : null;
      },
      delete: async ({ where }: any) => {
        const ids = new Set(requests.filter((r) => r.postId === where.id).map((r) => r.requestId));
        messages = messages.filter((m) => !ids.has(m.requestId));
        requests = requests.filter((r) => r.postId !== where.id);
        posts = posts.filter((p) => p.id !== where.id);
        return { id: where.id };
      },
      deleteMany: async ({ where }: any) => {
        const gone = posts.filter((p) => matchesWhere(p, where)).map((p) => p.id);
        posts = posts.filter((p) => !gone.includes(p.id));
        return { count: gone.length };
      },
      create: async ({ data }: any) => {
        const row = { id: `post-${++n}`, createdAt: new Date(), savedAlert: false, ...data };
        posts.push(row);
        return withRequests(row);
      },
      update: async ({ where, data, include }: any) => {
        const row = posts.find((p) => p.id === where.id);
        if (data.availableSeats?.decrement) row.availableSeats -= data.availableSeats.decrement;
        else Object.assign(row, data);
        return include?.requests ? withRequests(row) : row;
      },
      updateMany: async ({ where, data }: any) => {
        const rows = posts.filter((p) => matchesWhere(p, where));
        rows.forEach((row) => {
          if (data.availableSeats?.decrement) row.availableSeats -= data.availableSeats.decrement;
        });
        return { count: rows.length };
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
    carpoolMessage: {
      findMany: async ({ where }: any) => messages.filter((m) => m.requestId === where.requestId),
      create: async ({ data }: any) => {
        const row = { id: `msg-${++n}`, createdAt: new Date(), ...data };
        messages.push(row);
        return row;
      },
    },
    $transaction: async function (this: any, ops: any) {
      return typeof ops === 'function' ? ops(this) : Promise.all(ops);
    },
    reset() {
      posts = [];
      requests = [];
      messages = [];
    },
  };
}

const prisma = makeFakePrisma();
const app = express();
app.use(express.json());
// Fixed "now" (the day before the test rides) so the rides are never in the past.
const NOW = new Date(2026, 11, 13, 12, 0);
app.use('/api/carpool', createCarpoolRouter(prisma, { now: () => NOW }));

// Same routes with sign-in required: the student comes from the token, not the request body.
const notifications: { email: string; title: string; body: string }[] = [];
const authApp = express();
authApp.use(express.json());
authApp.use(
  '/api/carpool',
  createCarpoolRouter(prisma, {
    now: () => NOW,
    getUserEmail: (req) => {
      const token = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
      return token ? `${token}@student.csulb.edu` : null;
    },
    idsForEmail: async (email) => (email.startsWith('driver@') ? ['driver-old-uuid'] : []),
    notify: async (email, payload) => {
      notifications.push({ email, title: payload.title, body: payload.body });
    },
  })
);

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
    expect(created.body.data.savedAlert).toBe(false); // the "Remind me" box was not ticked
    expect(created.body.matchCount).toBe(0); // no rider yet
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

  test('past rides cannot be posted, matched or requested', async () => {
    const past = await request(app).post('/api/carpool/posts').send({ ...driverPost, departureDate: '2026-12-12' });
    expect(past.status).toBe(400);
    expect(past.body.error).toMatch(/already passed/);

    // An older post (stored directly, like the seed data) whose date has gone by.
    const old = await prisma.carpoolPost.create({ data: { ...driverPost, departureDate: '2026-12-03', departureTime: '08:00 AM', availableSeats: 2 } });
    const matches = await request(app).get('/api/carpool/matches').query({
      role: 'RIDER', originArea: 'Torrance', destination: 'ECS', departureDate: '2026-12-03', departureTime: '08:00',
    });
    expect(matches.body.data).toEqual([]);
    const req = await request(app).post(`/api/carpool/posts/${old.id}/requests`).send({ requesterId: 'late@student.csulb.edu' });
    expect(req.status).toBe(409);
  });

  test('12-hour times are read correctly', () => {
    expect(timeToMinutes('08:00 AM')).toBe(480);
    expect(timeToMinutes('8:00 PM')).toBe(1200);
    expect(timeToMinutes('12:15 AM')).toBe(15);
    expect(timeToMinutes('13:30')).toBe(810);
    expect(isPastRide({ departureDate: '2026-12-13', departureTime: '11:59 AM' }, NOW)).toBe(true);
    expect(isPastRide({ departureDate: '2026-12-13', departureTime: '12:01 PM' }, NOW)).toBe(false);
  });

  test('with sign-in on, the token decides who you are and seats never go below zero', async () => {
    const noToken = await request(authApp).post('/api/carpool/posts').send(driverPost);
    expect(noToken.status).toBe(401);

    // The body says someone else, but the post is stored under the signed-in student.
    const created = await request(authApp)
      .post('/api/carpool/posts')
      .set('Authorization', 'Bearer driver')
      .send({ ...driverPost, userId: 'someone-else@student.csulb.edu', availableSeats: 1 });
    expect(created.status).toBe(201);
    expect(created.body.data.userId).toBe('driver@student.csulb.edu');
    const postId = created.body.data.id;

    const a = await request(authApp).post(`/api/carpool/posts/${postId}/requests`).set('Authorization', 'Bearer ana').send({ requesterName: 'Ana' });
    const b = await request(authApp).post(`/api/carpool/posts/${postId}/requests`).set('Authorization', 'Bearer ben').send({ requesterName: 'Ben' });
    expect(a.body.data.requesterId).toBe('ana@student.csulb.edu');

    // A rider can't accept their own request by naming the driver in the body.
    const spoof = await request(authApp)
      .patch(`/api/carpool/requests/${a.body.data.requestId}`)
      .set('Authorization', 'Bearer ana')
      .send({ status: 'ACCEPTED', actorId: 'driver@student.csulb.edu' });
    expect(spoof.status).toBe(403);

    const first = await request(authApp).patch(`/api/carpool/requests/${a.body.data.requestId}`).set('Authorization', 'Bearer driver').send({ status: 'ACCEPTED' });
    expect(first.status).toBe(200);
    const second = await request(authApp).patch(`/api/carpool/requests/${b.body.data.requestId}`).set('Authorization', 'Bearer driver').send({ status: 'ACCEPTED' });
    expect(second.status).toBe(409);
    const post = (await request(app).get('/api/carpool/posts')).body.data.find((p: any) => p.id === postId);
    expect(post.availableSeats).toBe(0);
  });

  test("older posts saved under another id still count as the student's own", async () => {
    const legacy = await prisma.carpoolPost.create({ data: { ...driverPost, userId: 'driver-old-uuid', availableSeats: 2 } });
    const own = await request(authApp).post(`/api/carpool/posts/${legacy.id}/requests`).set('Authorization', 'Bearer driver').send({});
    expect(own.status).toBe(400);
    const r = await request(authApp).post(`/api/carpool/posts/${legacy.id}/requests`).set('Authorization', 'Bearer cam').send({ requesterName: 'Cam' });
    const ok = await request(authApp).patch(`/api/carpool/requests/${r.body.data.requestId}`).set('Authorization', 'Bearer driver').send({ status: 'DECLINED' });
    expect(ok.status).toBe(200);
  });

  test('pick-up areas match by distance, and any two campus drop-offs match', () => {
    expect(findPlace('90501')?.name).toBe('Torrance');
    expect(findPlace('Bixby Knolls, Long Beach')?.name).toBe('Bixby Knolls');
    expect(originsMatch('Gardena', 'Torrance 90501')).toBe(true); // ~3 km apart
    expect(originsMatch('Irvine', 'Torrance')).toBe(false); // ~50 km apart
    expect(originsMatch('my apartment on 7th', 'my apartment on 7th')).toBe(true); // unknown places fall back to words
    expect(destinationsMatch('CSULB ECS', 'University Library')).toBe(true);
    expect(destinationsMatch('Lot G4', 'CSULB')).toBe(true);
    expect(destinationsMatch('Irvine Spectrum', 'CSULB')).toBe(false);
  });

  test('the verified badge comes from the account, not the typed name', async () => {
    const created = await request(authApp)
      .post('/api/carpool/posts')
      .set('Authorization', 'Bearer driver')
      .send({ ...driverPost, displayName: 'Maya R. (Verified CSULB)' });
    expect(created.body.data.displayName).toBe('Maya R.');
    expect(created.body.data.verified).toBe(true); // driver@student.csulb.edu
    const legacy = await prisma.carpoolPost.create({ data: { ...driverPost, userId: 'u-driver-101', displayName: 'Jordan M. (Verified CSULB)' } });
    const list = (await request(app).get('/api/carpool/posts')).body.data;
    expect(list.find((p: any) => p.id === legacy.id).verified).toBe(false);
  });

  test('only the poster can edit or delete; confirmed riders are told about changes', async () => {
    notifications.length = 0;
    const created = await request(authApp).post('/api/carpool/posts').set('Authorization', 'Bearer driver').send({ ...driverPost, availableSeats: 2 });
    const postId = created.body.data.id;
    const r = await request(authApp).post(`/api/carpool/posts/${postId}/requests`).set('Authorization', 'Bearer ana').send({ requesterName: 'Ana' });
    expect(notifications.some((x) => x.email === 'driver@student.csulb.edu' && /seat request/i.test(x.title))).toBe(true);
    await request(authApp).patch(`/api/carpool/requests/${r.body.data.requestId}`).set('Authorization', 'Bearer driver').send({ status: 'ACCEPTED' });
    expect(notifications.some((x) => x.email === 'ana@student.csulb.edu' && /confirmed/i.test(x.title))).toBe(true);

    const notMine = await request(authApp).patch(`/api/carpool/posts/${postId}`).set('Authorization', 'Bearer ana').send({ departureTime: '09:00' });
    expect(notMine.status).toBe(403);

    // A full car (1 seat left after Ana) can still change its time, and Ana hears about it.
    const edited = await request(authApp).patch(`/api/carpool/posts/${postId}`).set('Authorization', 'Bearer driver').send({ departureTime: '09:00', availableSeats: 0 });
    expect(edited.status).toBe(200);
    expect(edited.body.data.departureTime).toBe('09:00');
    expect(edited.body.data.availableSeats).toBe(0);
    expect(notifications.some((x) => x.email === 'ana@student.csulb.edu' && /changed/i.test(x.title))).toBe(true);

    const badEdit = await request(authApp).patch(`/api/carpool/posts/${postId}`).set('Authorization', 'Bearer driver').send({ departureDate: '2026-12-01' });
    expect(badEdit.status).toBe(400);

    const notMineDelete = await request(authApp).delete(`/api/carpool/posts/${postId}`).set('Authorization', 'Bearer ana');
    expect(notMineDelete.status).toBe(403);
    const deleted = await request(authApp).delete(`/api/carpool/posts/${postId}`).set('Authorization', 'Bearer driver');
    expect(deleted.status).toBe(200);
    expect((await request(app).get('/api/carpool/posts')).body.data.find((p: any) => p.id === postId)).toBeUndefined();
    expect(notifications.some((x) => x.email === 'ana@student.csulb.edu' && /cancelled/i.test(x.title))).toBe(true);
  });

  test('only the rider and the poster can read or send messages', async () => {
    notifications.length = 0;
    const created = await request(authApp).post('/api/carpool/posts').set('Authorization', 'Bearer driver').send(driverPost);
    const r = await request(authApp).post(`/api/carpool/posts/${created.body.data.id}/requests`).set('Authorization', 'Bearer ana').send({ requesterName: 'Ana Lopez' });
    const rid = r.body.data.requestId;

    const sent = await request(authApp).post(`/api/carpool/requests/${rid}/messages`).set('Authorization', 'Bearer ana').send({ text: 'Can you pick me up at the Torrance Target?' });
    expect(sent.status).toBe(201);
    expect(notifications.some((x) => x.email === 'driver@student.csulb.edu' && x.title.includes('Ana'))).toBe(true);

    const reply = await request(authApp).post(`/api/carpool/requests/${rid}/messages`).set('Authorization', 'Bearer driver').send({ text: 'Sure, 7:45.' });
    expect(reply.status).toBe(201);

    const driverView = await request(authApp).get(`/api/carpool/requests/${rid}/messages`).set('Authorization', 'Bearer driver');
    expect(driverView.body.data.map((m: any) => [m.text, m.mine])).toEqual([
      ['Can you pick me up at the Torrance Target?', false],
      ['Sure, 7:45.', true],
    ]);

    const stranger = await request(authApp).get(`/api/carpool/requests/${rid}/messages`).set('Authorization', 'Bearer eve');
    expect(stranger.status).toBe(403);
    const empty = await request(authApp).post(`/api/carpool/requests/${rid}/messages`).set('Authorization', 'Bearer ana').send({ text: '   ' });
    expect(empty.status).toBe(400);

    await request(authApp).patch(`/api/carpool/requests/${rid}`).set('Authorization', 'Bearer driver').send({ status: 'DECLINED' });
    const closed = await request(authApp).post(`/api/carpool/requests/${rid}/messages`).set('Authorization', 'Bearer ana').send({ text: 'Hello?' });
    expect(closed.status).toBe(409);
  });

  test('departure reminders go out once, 30 minutes before, to the driver and confirmed riders', async () => {
    const ride = await prisma.carpoolPost.create({
      data: { ...driverPost, departureDate: '2026-12-13', departureTime: '12:20', savedAlert: true, availableSeats: 1 },
    });
    await prisma.carpoolMatchRequest.create({ data: { postId: ride.id, requesterId: 'ana@student.csulb.edu', requesterName: 'Ana', status: 'ACCEPTED' } });
    await prisma.carpoolMatchRequest.create({ data: { postId: ride.id, requesterId: 'ben@student.csulb.edu', requesterName: 'Ben', status: 'DECLINED' } });

    const sentKeys = new Set<string>();
    const fakePool = {
      query: async (sql: string, params: any[] = []) => {
        if (sql.startsWith('INSERT INTO carpool_reminders_sent')) {
          const key = params.join('|');
          if (sentKeys.has(key)) return { rowCount: 0 };
          sentKeys.add(key);
          return { rowCount: 1 };
        }
        return { rowCount: 0 };
      },
    };
    const reminders: string[] = [];
    jest.useFakeTimers();
    const stop = startCarpoolReminders({
      prisma,
      pool: fakePool,
      notify: async (email) => {
        reminders.push(email);
      },
      now: () => NOW, // 12:00, ride leaves at 12:20
    });
    await jest.advanceTimersByTimeAsync(5_000); // first check
    await jest.advanceTimersByTimeAsync(60_000); // second check: nothing new
    stop();
    jest.useRealTimers();
    expect(reminders.sort()).toEqual(['ana@student.csulb.edu', 'driver@student.csulb.edu']);
  });
});