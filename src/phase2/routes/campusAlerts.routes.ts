
// src/phase2/routes/campusAlerts.routes.ts
// UC #9  – Geofenced food broadcasts & Beach Bites alerts (list, post, push notifications)
// UC #10 – Live study spot crowd density from location-verified student reports
// Web Push – opt-in notifications for new Beach Bites alerts and new campus events
//
// Mount in server.ts:
// app.use(createCampusAlertsRouter({ pool, io, getUserEmail: getRequiredUserEmail }));

import { Router, type Request, type Response } from 'express';
import crypto from 'crypto';
import type { Pool } from 'pg';
import type { Server as SocketServer } from 'socket.io';

import {
  REPORT_COOLDOWN_MINUTES,
  REPORT_RETENTION_MINUTES,
  REPORT_WINDOW_MINUTES,
  aggregateReports,
  checkGeofence,
  getGeofence,
  isReportedCrowdLevel,
} from '../services/studySpotReports';

import {
  ensurePushTables,
  getPushPublicKey,
  isPushConfigured,
  removeSubscription,
  saveSubscription,
  sendPushToEndpoint,
  sendPushToSubscribers,
  validateSubscription,
} from '../services/pushNotifications';

import {
  fetchUpcomingEngageEvents,
  type LiveEngageEvent,
} from './liveEngage.routes';

import { isOpenNow } from '../services/foodHours';

// --------------------------------------------------
// Types and configuration
// --------------------------------------------------

interface CampusAlertsDeps {
  pool: Pool;
  io?: SocketServer;
  /** Returns the signed-in user's email from the Authorization header, or null. */
  getUserEmail: (req: Request) => string | null;
}

const FOOD_ZONES = [
  'library',
  'horn-center',
  'usu',
  'engineering-ecs',
  'north-campus',
];

const FOOD_TYPES = [
  'Beach Bites',
  'Food Truck',
  'Restaurant',
];

// --------------------------------------------------
// Database initialization
// --------------------------------------------------

async function ensureTables(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS study_spot_reports (
      id SERIAL PRIMARY KEY,
      spot_id VARCHAR(100) NOT NULL,
      crowd_level VARCHAR(20) NOT NULL,
      reporter_hash CHAR(64) NOT NULL,
      reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS study_spot_reports_spot_time
    ON study_spot_reports (spot_id, reported_at DESC);
  `);

  await ensurePushTables(pool);
}

// --------------------------------------------------
// Anonymous reporter identification
// --------------------------------------------------

/**
 * An anonymous, one-way id for rate limiting.
 * It can't be turned back into the student's email or IP,
 * and it changes every day.
 */
function reporterHash(req: Request, email: string | null): string {
  const day = new Date().toISOString().slice(0, 10);

  const who =
    email || `${req.ip}|${req.get('user-agent') ?? ''}`;

  const salt =
    process.env.JWT_SECRET || 'csulb-dev-secret-key-2026';

  return crypto
    .createHash('sha256')
    .update(`${salt}|${day}|${who}`)
    .digest('hex');
}

// --------------------------------------------------
// Study spot data
// --------------------------------------------------

async function loadSpots(pool: Pool) {
  const [{ rows: spots }, { rows: reports }] = await Promise.all([
    pool.query(`
      SELECT
        id,
        name,
        zone_id AS "zoneId",
        floor_or_area AS "floorOrArea",
        occupancy_percent AS "occupancyPercent",
        crowd_level AS "crowdLevel",
        last_updated AS "lastUpdated",
        notes
      FROM study_spots
      ORDER BY name ASC
    `),

    pool.query(
      `
      SELECT
        spot_id AS "spotId",
        crowd_level AS "crowdLevel",
        reported_at AS "reportedAt"
      FROM study_spot_reports
      WHERE reported_at > NOW() - make_interval(mins => $1)
      `,
      [REPORT_WINDOW_MINUTES]
    ),
  ]);

  const now = new Date();

  return spots.map((spot: any) => {
    const live = aggregateReports(
      reports.filter((r: any) => r.spotId === spot.id),
      now
    );

    if (live) {
      return {
        ...spot,
        occupancyPercent: live.occupancyPercent,
        crowdLevel: live.crowdLevel,
        lastUpdated: live.lastReportAt,
        reportCount: live.reportCount,
        source: 'reports' as const,
        verifiable: Boolean(getGeofence(spot.id)),
      };
    }

    // No recent reports: show the stored baseline estimate.
    return {
      ...spot,
      reportCount: 0,
      source: 'baseline' as const,
      verifiable: Boolean(getGeofence(spot.id)),
    };
  });
}

// --------------------------------------------------
// Campus Alerts Router
// --------------------------------------------------

export function createCampusAlertsRouter({
  pool,
  io,
  getUserEmail,
}: CampusAlertsDeps): Router {

  const router = Router();

  let ready: Promise<void> | null = null;

  const whenReady = () =>
    (ready ??= ensureTables(pool).catch((err) => {
      ready = null;
      throw err;
    }));

  // ================================================
  // UC #10: Study spot crowdedness
  // ================================================

  router.get(
    '/api/v1/study-spots/crowdedness',
    async (_req: Request, res: Response) => {
      try {
        await whenReady();

        return res.json({
          spots: await loadSpots(pool),
          windowMinutes: REPORT_WINDOW_MINUTES,
        });

      } catch (err) {
        console.error('Fetch Study Spots DB Error:', err);

        return res.status(500).json({
          error: 'Failed to load study spots from NeonDB.',
        });
      }
    }
  );

  // ================================================
  // UC #10: Verified study spot check-in
  // ================================================

  // Body: { crowdLevel, lat, lng, accuracy }
  // Coordinates are checked against the building geofence
  // and discarded. They are never saved or logged.

  router.post(
    '/api/v1/study-spots/:spotId/check-in',
    async (req: Request, res: Response) => {

      const spotId = String(req.params.spotId);

      const { crowdLevel } = req.body ?? {};

      const lat = Number(req.body?.lat);
      const lng = Number(req.body?.lng);
      const accuracy = Number(req.body?.accuracy);

      if (!isReportedCrowdLevel(crowdLevel)) {
        return res.status(400).json({
          error: 'Choose Quiet, Moderate, Busy or Full.',
        });
      }

      if (!getGeofence(spotId)) {
        return res.status(404).json({
          error: 'This study spot does not support verified check-ins.',
        });
      }

      const check = checkGeofence(
        spotId,
        lat,
        lng,
        accuracy
      );

      if (!check) {
        return res.status(400).json({
          error: 'Your location is needed to verify the report.',
        });
      }

      if (!check.inside) {
        return res.status(403).json({
          error: `You need to be inside this building to report on it (you're about ${check.distanceMeters} m away).`,
          distanceMeters: check.distanceMeters,
        });
      }

      try {
        await whenReady();

        const hash = reporterHash(
          req,
          getUserEmail(req)
        );

        // Check whether the student recently reported this spot.
        const recent = await pool.query(
          `
          SELECT 1
          FROM study_spot_reports
          WHERE spot_id = $1
            AND reporter_hash = $2
            AND reported_at > NOW() - make_interval(mins => $3)
          LIMIT 1
          `,
          [spotId, hash, REPORT_COOLDOWN_MINUTES]
        );

        if (recent.rowCount) {
          return res.status(429).json({
            error: `Thanks! You already reported this spot. You can report again in ${REPORT_COOLDOWN_MINUTES} minutes.`,
          });
        }

        // Save the new crowd report.
        await pool.query(
          `
          INSERT INTO study_spot_reports
            (spot_id, crowd_level, reporter_hash)
          VALUES ($1, $2, $3)
          `,
          [spotId, crowdLevel, hash]
        );

        // Remove reports outside the retention window.
        await pool.query(
          `
          DELETE FROM study_spot_reports
          WHERE reported_at < NOW() - make_interval(mins => $1)
          `,
          [REPORT_RETENTION_MINUTES]
        );

        // Reload study spots with the latest report.
        const spots = await loadSpots(pool);

        const updated = spots.find(
          (s: any) => s.id === spotId
        );

        // Notify connected clients.
        io?.emit('study-spot:update', updated);

        return res.status(201).json({
          spot: updated,
        });

      } catch (err) {
        console.error('Study spot check-in error:', err);

        return res.status(500).json({
          error: 'Could not save your report. Try again.',
        });
      }
    }
  );

  // ================================================
  // UC #9: List active food / Beach Bites alerts
  // ================================================

  // ?zoneId=library -> that area only
  // ?zoneId=all or no zoneId -> whole campus
  // Expired alerts are never returned.

  router.get(
    '/api/v1/food-alerts',
    async (req: Request, res: Response) => {

      const raw = String(
        req.query?.zoneId ?? ''
      ).trim();

      const zoneId =
        raw && raw !== 'all' ? raw : null;

      if (zoneId && !FOOD_ZONES.includes(zoneId)) {
        return res.status(400).json({
          error: 'Unknown campus area.',
        });
      }

      try {
        const { rows } = await pool.query(
          `
          SELECT
            id,
            name,
            type,
            zone_id AS "zoneId",
            location_label AS "locationLabel",
            distance_meters AS "distanceMeters",
            expires_at AS "expiresAt",
            description,
            perks_or_hours AS "perksOrHours"
          FROM food_alerts
          WHERE is_active = TRUE
            AND (expires_at IS NULL OR expires_at > NOW())
            AND ($1::text IS NULL OR zone_id = $1)
          ORDER BY
            (type = 'Beach Bites') DESC,
            expires_at ASC NULLS LAST,
            distance_meters ASC
          `,
          [zoneId]
        );

        // Food trucks and restaurants only show while they are open.
        // Beach Bites alerts already stop at their expiry time.
        const now = new Date();
        const items = rows
          .map((row: any) => ({
            ...row,
            openNow: row.type === 'Beach Bites' ? true : isOpenNow(row.perksOrHours, now),
          }))
          .filter((row: any) => row.openNow !== false);

        return res.json({
          items,
        });

      } catch (err) {
        console.error('Fetch Food Alerts DB Error:', err);

        return res.status(500).json({
          error: 'Failed to load food alerts from NeonDB.',
        });
      }
    }
  );

  // ================================================
  // UC #9: Create food / Beach Bites alert
  // ================================================

  router.post(
    '/api/v1/food-alerts',
    async (req: Request, res: Response) => {

      const email = getUserEmail(req);

      if (!email) {
        return res.status(401).json({
          error: 'Sign in to post a food alert.',
        });
      }

      const b = req.body ?? {};

      const name = String(b.name ?? '').trim();
      const type = String(b.type ?? 'Beach Bites');
      const zoneId = String(b.zoneId ?? '');
      const locationLabel = String(b.locationLabel ?? '').trim();
      const description = String(b.description ?? '').trim();

      const minutes = Math.round(
        Number(b.expiresInMinutes ?? 60)
      );

      if (name.length < 3 || name.length > 120) {
        return res.status(400).json({
          error: 'Give the alert a title (3–120 characters).',
        });
      }

      if (!FOOD_TYPES.includes(type)) {
        return res.status(400).json({
          error: 'Unknown food type.',
        });
      }

      if (!FOOD_ZONES.includes(zoneId)) {
        return res.status(400).json({
          error: 'Pick a campus area.',
        });
      }

      if (!locationLabel || locationLabel.length > 120) {
        return res.status(400).json({
          error: 'Say where the food is (for example "USU East Patio").',
        });
      }

      if (!description || description.length > 500) {
        return res.status(400).json({
          error: 'Add a short description (up to 500 characters).',
        });
      }

      if (
        !Number.isFinite(minutes) ||
        minutes < 10 ||
        minutes > 240
      ) {
        return res.status(400).json({
          error: 'Alerts can last 10–240 minutes.',
        });
      }

      try {
        await whenReady();

        const id = `bb-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

        const expiresAt = new Date(
          Date.now() + minutes * 60_000
        ).toISOString();

        const perks =
          type === 'Beach Bites'
            ? 'Free while supplies last'
            : String(b.perksOrHours ?? '').slice(0, 120) || 'See details';

        await pool.query(
          `
          INSERT INTO food_alerts
            (
              id,
              name,
              type,
              zone_id,
              location_label,
              distance_meters,
              expires_at,
              description,
              perks_or_hours,
              is_active
            )
          VALUES ($1, $2, $3, $4, $5, 0, $6, $7, $8, TRUE)
          `,
          [
            id,
            name,
            type,
            zoneId,
            locationLabel,
            expiresAt,
            description,
            perks,
          ]
        );

        const alert = {
          id,
          name,
          type,
          zoneId,
          locationLabel,
          distanceMeters: 0,
          expiresAt,
          description,
          perksOrHours: perks,
        };

        // Notify connected clients.
        io?.emit('food-alert:new', alert);

        // Notify subscribed students.
        const push = await sendPushToSubscribers(
          pool,
          {
            category: 'food',
            zoneId,
          },
          {
            title:
              type === 'Beach Bites'
                ? `🍽️ Beach Bites: ${name}`
                : `🍽️ ${name}`,
            body: `${locationLabel} · ${description}`.slice(0, 180),
            url: '/?tab=events',
            tag: id,
          }
        ).catch((err) => {
          console.warn('Food alert push failed:', err);

          return {
            sent: 0,
            removed: 0,
          };
        });

        return res.status(201).json({
          alert,
          notified: push.sent,
        });

      } catch (err) {
        console.error('Create Food Alert DB Error:', err);

        return res.status(500).json({
          error: 'Could not post the food alert.',
        });
      }
    }
  );

  // ================================================
  // Web Push: Public VAPID key
  // ================================================

  router.get(
    '/api/push/public-key',
    (_req: Request, res: Response) => {

      const key = getPushPublicKey();

      if (!key) {
        return res.status(503).json({
          error: 'Notifications are not set up on this server yet.',
        });
      }

      return res.json({
        publicKey: key,
      });
    }
  );

  // ================================================
  // Web Push: Subscribe
  // ================================================

  router.post(
    '/api/push/subscribe',
    async (req: Request, res: Response) => {

      if (!isPushConfigured()) {
        return res.status(503).json({
          error: 'Notifications are not set up on this server yet.',
        });
      }

      const input = validateSubscription(req.body);

      if (typeof input === 'string') {
        return res.status(400).json({
          error: input,
        });
      }

      try {
        await whenReady();

        // Remember who this device belongs to, for personal alerts (carpool requests and reminders).
        await saveSubscription(pool, { ...input, userEmail: getUserEmail(req) });

        return res.status(201).json({
          categories: input.categories,
          zones: input.zones,
        });

      } catch (err) {
        console.error('Push subscribe error:', err);

        return res.status(500).json({
          error: 'Could not save your notification settings.',
        });
      }
    }
  );

  // ================================================
  // Web Push: Test notification (this device only)
  // ================================================

  const lastTestAt = new Map<string, number>();

  router.post(
    '/api/push/test',
    async (req: Request, res: Response) => {

      if (!isPushConfigured()) {
        return res.status(503).json({
          error: 'Notifications are not set up on this server yet.',
        });
      }

      const endpoint = String(req.body?.endpoint ?? '');

      if (!endpoint.startsWith('https://')) {
        return res.status(400).json({
          error: 'Turn on notifications first.',
        });
      }

      // One test every 10 seconds per device.
      const last = lastTestAt.get(endpoint) ?? 0;
      if (Date.now() - last < 10_000) {
        return res.status(429).json({
          error: 'Wait a few seconds before sending another test.',
        });
      }
      lastTestAt.set(endpoint, Date.now());

      try {
        await whenReady();

        const result = await sendPushToEndpoint(pool, endpoint, {
          title: '🔔 Test notification',
          body: 'Notifications from Campus Resource Finder are working on this device.',
          url: '/?tab=events',
          tag: 'crf-test',
        });

        if (result.sent === 0) {
          return res.status(404).json({
            error: 'This device is not registered. Turn notifications off and on again.',
          });
        }

        return res.json({ sent: result.sent });

      } catch (err) {
        console.error('Push test error:', err);

        return res.status(500).json({
          error: 'Could not send the test notification.',
        });
      }
    }
  );

  // ================================================
  // Web Push: Unsubscribe
  // ================================================

  router.post(
    '/api/push/unsubscribe',
    async (req: Request, res: Response) => {

      const endpoint = String(
        req.body?.endpoint ?? ''
      );

      if (!endpoint) {
        return res.status(400).json({
          error: 'Missing endpoint.',
        });
      }

      try {
        await whenReady();

        await removeSubscription(pool, endpoint);

        return res.json({
          ok: true,
        });

      } catch (err) {
        console.error('Push unsubscribe error:', err);

        return res.status(500).json({
          error: 'Could not turn off notifications.',
        });
      }
    }
  );

  return router;
}

// ================================================
// Web Push: Automatic CSULB Engage event notifier
// ================================================

/**
 * Checks CSULB Engage every intervalMinutes and sends
 * one push per newly posted event to students subscribed
 * to "events".
 *
 * The first check only records existing events, so
 * restarting the server doesn't re-announce them.
 *
 * Returns a function that stops the watcher.
 */
export function startEngageEventNotifier(
  pool: Pool,
  intervalMinutes = 15
): () => void {

  if (!isPushConfigured()) {
    console.log(
      'ℹ️ Event notifications off: set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in .env to turn them on.'
    );

    return () => {};
  }

  let running = false;

  const check = async () => {

    // Prevent overlapping checks.
    if (running) return;

    running = true;

    try {
      await ensurePushTables(pool);

      // Retrieve up to 100 upcoming Engage events.
      const events: LiveEngageEvent[] =
        await fetchUpcomingEngageEvents();

      if (events.length === 0) return;

      // Determine whether this is the first notifier run.
      const { rows } = await pool.query(
        `
        SELECT COUNT(*)::int AS count
        FROM push_seen_events
        `
      );

      const firstRun = rows[0]?.count === 0;

      // Build unique IDs for all retrieved events.
      const ids = events.map(
        (event: LiveEngageEvent) => `engage:${event.id}`
      );

      // Insert only events that have not been seen before.
      const inserted = await pool.query(
        `
        INSERT INTO push_seen_events (id)
        SELECT unnest($1::text[])
        ON CONFLICT (id) DO NOTHING
        RETURNING id
        `,
        [ids]
      );

      // First run records existing events without notifying.
      if (firstRun) return;

      // IDs inserted during this check represent new events.
      const newIds = new Set(
        inserted.rows.map((row: { id: string }) => row.id)
      );

      const fresh = events.filter(
        (event: LiveEngageEvent) =>
          newIds.has(`engage:${event.id}`)
      );

      // Send individual notifications for up to three events.
      for (const event of fresh.slice(0, 3)) {

        await sendPushToSubscribers(
          pool,
          {
            category: 'events',
          },
          {
            title: `📅 New campus event: ${event.title}`,
            body: [
              event.date,
              event.location,
              event.organization,
            ]
              .filter(Boolean)
              .join(' · ')
              .slice(0, 180),
            url: event.link,
            tag: `engage-${event.id}`,
          }
        );
      }

      // Send a summary if more than three new events appear.
      if (fresh.length > 3) {

        await sendPushToSubscribers(
          pool,
          {
            category: 'events',
          },
          {
            title: `📅 ${fresh.length - 3} more new campus events`,
            body: 'Open Campus Resource Finder to see them.',
            url: '/?tab=events',
            tag: 'engage-more',
          }
        );
      }

      // Clean up old event IDs after 120 days.
      await pool.query(`
        DELETE FROM push_seen_events
        WHERE seen_at < NOW() - INTERVAL '120 days'
      `);

    } catch (err: any) {

      console.warn(
        'Event notifier check failed:',
        err?.message ?? err
      );

    } finally {
      running = false;
    }
  };

  // Perform the initial check after server startup.
  const first = setTimeout(check, 10_000);

  // Continue checking periodically.
  const timer = setInterval(
    check,
    intervalMinutes * 60_000
  );

  // Return cleanup function.
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
