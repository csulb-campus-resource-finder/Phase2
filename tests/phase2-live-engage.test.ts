// Live CSULB Engage events & organizations route (/api/v1/events/live), with Engage's response faked.
import request from 'supertest';
import express from 'express';
import { describe, expect, test, afterEach, jest } from '@jest/globals';
import { liveEngageRouter, mapEngageEvent, toPlainText } from '../src/phase2/routes/liveEngage.routes.js';

const app = express();
app.use(liveEngageRouter);

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

const sampleEvent = {
  id: 11223344,
  name: 'ACM Hack Night',
  description: '<p>Build projects with <strong>free pizza</strong>&nbsp;&amp; friends.</p>',
  location: 'ECS 302',
  startsOn: '2026-12-15T01:00:00+00:00',
  endsOn: '2026-12-15T03:00:00+00:00',
  organizationName: 'Association for Computing Machinery',
  categoryNames: ['Academic', 'Social'],
  imagePath: 'abc123.png',
};

describe('Live CSULB Engage events', () => {
  test('description HTML becomes short plain text', () => {
    expect(toPlainText(sampleEvent.description)).toBe('Build projects with free pizza & friends.');
    expect(toPlainText('x'.repeat(400), 50).length).toBe(50);
  });

  test('an Engage event maps to a card with date range, place, image and link', () => {
    const ev = mapEngageEvent(sampleEvent);
    expect(ev.title).toBe('ACM Hack Night');
    expect(ev.date).toBe('Mon, Dec 14, 5:00 PM – 7:00 PM'); // shown in Pacific time
    expect(ev.location).toBe('ECS 302');
    expect(ev.categories).toEqual(['Academic', 'Social']);
    expect(ev.imageUrl).toContain('abc123.png');
    expect(ev.link).toBe('https://csulb.campuslabs.com/engage/event/11223344');
  });

  test('GET /api/v1/events/live returns upcoming events from the server-side fetch', async () => {
    global.fetch = jest.fn(async () =>
      new Response(JSON.stringify({ '@odata.count': 1, value: [sampleEvent] }), { status: 200 })
    ) as any;
    const res = await request(app).get('/api/v1/events/live');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].organization).toBe('Association for Computing Machinery');
    const calledUrl = String((global.fetch as any).mock.calls[0][0]);
    expect(calledUrl).toContain('/engage/api/discovery/event/search');
    expect(calledUrl).toContain('endsAfter=');
  });

  test('organizations route returns 502 (page shows its fallback) when Engage is down', async () => {
    global.fetch = jest.fn(async () => new Response('down', { status: 503 })) as any;
    const res = await request(app).get('/api/v1/events/organizations');
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/unavailable/);
  });
});
