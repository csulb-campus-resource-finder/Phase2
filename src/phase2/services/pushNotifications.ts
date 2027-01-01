
// src/phase2/services/pushNotifications.ts
// Web Push for new Beach Bites alerts and new campus events.
// Students opt in from the app and pick categories and campus areas.
// No location is used: an alert goes to everyone subscribed to its area.
//
// Setup (once): npx web-push generate-vapid-keys
// Then put the two keys in .env as VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY,
// plus VAPID_SUBJECT=mailto:you@student.csulb.edu

import { createRequire } from 'node:module';
import type { Pool } from 'pg';

// Load the CommonJS web-push package from this ES Module.
const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

export type PushCategory = 'food' | 'events';

export const PUSH_CATEGORIES: PushCategory[] = ['food', 'events'];

/** Zone ids match CAMPUS_ZONES in campusAlertsService; 'all' means the whole campus. */
export const PUSH_ZONES = [
  'all',
  'library',
  'horn-center',
  'usu',
  'engineering-ecs',
  'north-campus'
];

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface SubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  categories: PushCategory[];
  zones: string[];
  /** The signed-in student, so personal alerts (carpool requests, ride reminders) reach them. */
  userEmail?: string | null;
}

let configured: boolean | null = null;

export function isPushConfigured(): boolean {
  if (configured !== null) return configured;

  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!publicKey || !privateKey) {
    configured = false;
    return false;
  }

  try {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT ||
        'mailto:campus-resource-finder@student.csulb.edu',
      publicKey,
      privateKey
    );

    configured = true;
  } catch (err) {
    console.error('Web Push: invalid VAPID keys in .env', err);
    configured = false;
  }

  return configured;
}

export function getPushPublicKey(): string | null {
  return isPushConfigured()
    ? process.env.VAPID_PUBLIC_KEY ?? null
    : null;
}

/** Checks the body sent by the browser. Returns an error message or the cleaned input. */
export function validateSubscription(
  body: any
): SubscriptionInput | string {
  const sub = body?.subscription;

  const endpoint = String(sub?.endpoint ?? '');
  const p256dh = String(sub?.keys?.p256dh ?? '');
  const auth = String(sub?.keys?.auth ?? '');

  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) {
    return 'A valid push subscription endpoint is required.';
  }

  if (!p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return 'The push subscription keys are missing.';
  }

  const categories = (
    Array.isArray(body?.categories) ? body.categories : []
  ).filter((c: unknown): c is PushCategory =>
    PUSH_CATEGORIES.includes(c as PushCategory)
  );

  if (categories.length === 0) {
    return 'Pick at least one notification type.';
  }

  let zones = (
    Array.isArray(body?.zones) ? body.zones : []
  ).filter((z: unknown) => PUSH_ZONES.includes(String(z)));

  if (zones.length === 0 || zones.includes('all')) {
    zones = ['all'];
  }

  return {
    endpoint,
    p256dh,
    auth,
    categories: Array.from(new Set(categories)),
    zones: Array.from(new Set(zones))
  };
}

export async function ensurePushTables(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      categories TEXT[] NOT NULL,
      zones TEXT[] NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS user_email TEXT;
    CREATE INDEX IF NOT EXISTS push_subscriptions_user_email ON push_subscriptions (user_email);

    CREATE TABLE IF NOT EXISTS push_seen_events (
      id TEXT PRIMARY KEY,
      seen_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

export async function saveSubscription(
  pool: Pool,
  s: SubscriptionInput
): Promise<void> {
  await pool.query(
    `INSERT INTO push_subscriptions
       (endpoint, p256dh, auth, categories, zones, user_email)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (endpoint) DO UPDATE
       SET p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth,
           categories = EXCLUDED.categories,
           zones = EXCLUDED.zones,
           user_email = COALESCE(EXCLUDED.user_email, push_subscriptions.user_email),
           updated_at = NOW()`,
    [
      s.endpoint,
      s.p256dh,
      s.auth,
      s.categories,
      s.zones,
      s.userEmail ? s.userEmail.trim().toLowerCase() : null
    ]
  );
}

export async function removeSubscription(
  pool: Pool,
  endpoint: string
): Promise<void> {
  await pool.query(
    `DELETE FROM push_subscriptions WHERE endpoint = $1`,
    [endpoint]
  );
}

/**
 * Sends one notification to everyone subscribed to the category
 * and area, if given.
 *
 * Subscriptions the browser has dropped (HTTP 404/410) are deleted.
 */
export async function sendPushToSubscribers(
  pool: Pool,
  target: {
    category: PushCategory;
    zoneId?: string | null;
  },
  payload: PushPayload
): Promise<{ sent: number; removed: number; skipped?: string }> {
  if (!isPushConfigured()) {
    return {
      sent: 0,
      removed: 0,
      skipped: 'VAPID keys not set'
    };
  }

  const { rows } = await pool.query(
    `SELECT endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE $1 = ANY(categories)
       AND (
         $2::text IS NULL
         OR 'all' = ANY(zones)
         OR $2 = ANY(zones)
       )`,
    [target.category, target.zoneId ?? null]
  );

  return sendToRows(pool, rows, payload);
}

/** Sends one payload to the given subscriptions; drops ones the browser has removed (404/410). */
async function sendToRows(
  pool: Pool,
  rows: any[],
  payload: PushPayload
): Promise<{ sent: number; removed: number }> {
  const body = JSON.stringify(payload);

  let sent = 0;
  let removed = 0;

  await Promise.all(
    rows.map(async (row: any) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: row.endpoint,
            keys: {
              p256dh: row.p256dh,
              auth: row.auth
            }
          },
          body,
          {
            TTL: 60 * 60
          }
        );

        sent += 1;
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await removeSubscription(pool, row.endpoint).catch(() => {});
          removed += 1;
        } else {
          console.warn(
            'Web Push send failed:',
            err?.statusCode ?? err?.message ?? err
          );
        }
      }
    })
  );

  return { sent, removed };
}

/**
 * Sends a notification to one device only (the "Send a test notification" button).
 * Returns sent: 0 if this device never turned notifications on.
 */
export async function sendPushToEndpoint(
  pool: Pool,
  endpoint: string,
  payload: PushPayload
): Promise<{ sent: number; removed: number; skipped?: string }> {
  if (!isPushConfigured()) {
    return { sent: 0, removed: 0, skipped: 'VAPID keys not set' };
  }

  await ensurePushTables(pool);
  const { rows } = await pool.query(
    `SELECT endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE endpoint = $1`,
    [endpoint]
  );

  return sendToRows(pool, rows, payload);
}

/**
 * Sends a personal notification to every device where this student turned
 * notifications on (carpool requests, answers, messages and ride reminders).
 * Does nothing if they never turned notifications on.
 */
export async function sendPushToUser(
  pool: Pool,
  email: string,
  payload: PushPayload
): Promise<{ sent: number; removed: number; skipped?: string }> {
  if (!isPushConfigured()) {
    return { sent: 0, removed: 0, skipped: 'VAPID keys not set' };
  }

  const clean = String(email ?? '').trim().toLowerCase();
  if (!clean.includes('@')) {
    return { sent: 0, removed: 0, skipped: 'no email' };
  }

  await ensurePushTables(pool);
  const { rows } = await pool.query(
    `SELECT endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE user_email = $1`,
    [clean]
  );

  return sendToRows(pool, rows, payload);
}
