import request from 'supertest';
import express from 'express';
import routes from '../src/phase2/routes/index';
import { describe, it, expect } from '@jest/globals';
const app = express();
app.use(express.json());
app.use('/api/v1', routes);

describe('Phase 2 Carpool, Safe Zones & Community Hub API', () => {
  it('GET /api/v1/community/safe-zones returns approved campus meetup zones', async () => {
    const res = await request(app).get('/api/v1/community/safe-zones');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toContain('University Library Main Lobby');
  });

  it('POST /api/v1/community/actions validates required fields and confirms action', async () => {
    const invalidRes = await request(app).post('/api/v1/community/actions').send({ domain: 'CLUBS' });
    expect(invalidRes.status).toBe(400);

    const okRes = await request(app).post('/api/v1/community/actions').send({
      domain: 'CLUBS',
      action: 'SAVE_CLUB',
      payload: { clubId: 'club-1' },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
  });

  it('POST /api/v1/carpool/search validates missing fields and returns saved alert on empty match', async () => {
    const badRes = await request(app).post('/api/v1/carpool/search').send({ role: 'RIDER' });
    expect(badRes.status).toBe(400);

    const searchRes = await request(app).post('/api/v1/carpool/search').send({
      userId: 'u-rider-1',
      displayName: 'Nadhirah M.',
      role: 'RIDER',
      originArea: 'Torrance / ZIP 90501',
      destination: 'ECS / VEC',
      departureDate: '2026-12-01',
      departureTime: '08:00',
    });
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.success).toBe(true);
    expect(Array.isArray(searchRes.body.matches)).toBe(true);
  });

  it('handles carpool match request lifecycle and gates in-app messaging until accepted', async () => {
    const createReq = await request(app).post('/api/v1/carpool/requests').send({
      postId: 'cp-101',
      requesterId: 'u-rider-2',
      requesterName: 'Jordan T.',
    });
    expect(createReq.status).toBe(201);
    const requestId = createReq.body.data.requestId;

    const blockedMsg = await request(app)
      .post(`/api/v1/carpool/requests/${requestId}/messages`)
      .send({ senderId: 'u-rider-2', text: 'Hi!' });
    expect(blockedMsg.status).toBe(400);

    const acceptRes = await request(app)
      .patch(`/api/v1/carpool/requests/${requestId}`)
      .send({ action: 'ACCEPT' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('ACCEPTED');

    const msgRes = await request(app)
      .post(`/api/v1/carpool/requests/${requestId}/messages`)
      .send({ senderId: 'u-rider-2', text: 'Meet by USU Plaza?' });
    expect(msgRes.status).toBe(201);
    expect(msgRes.body.data.threadMessages.some((m: any) => m.text === 'Meet by USU Plaza?')).toBe(true);
  });
});