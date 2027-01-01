// src/phase2/routes/carpoolPosts.routes.ts
// UC #11 Carpool Matching and Ride Request – the routes the Carpool tab calls
// (src/phase2/services/carpool.service.ts and src/components/CarpoolMatchSearch.tsx).
// Stored in NeonDB through the existing Prisma models CarpoolPost and CarpoolMatchRequest.
// Mounted in server.ts with: app.use('/api/carpool', createCarpoolRouter(prisma));
import { Router, Request, Response } from 'express';
import { destinationsMatch, originsMatch, placeDistanceKm } from '../services/carpoolPlaces';

export type CarpoolRole = 'DRIVER' | 'RIDER';
export type SearchRole = CarpoolRole | 'BOTH';
export type RequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;
export const MATCH_WINDOW_MINUTES = 45;

export interface PostInput {
  userId: string;
  displayName: string;
  role: CarpoolRole;
  originArea: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  availableSeats: number;
}

/** UC #11 ext. 2a: every trip field is required; returns the list of missing/invalid fields. */
export function validatePostInput(body: any, now: Date = new Date()): { ok: true; value: PostInput } | { ok: false; error: string } {
  const value = {
    userId: String(body?.userId ?? '').trim(),
    // The ✓ badge comes from the account, so a typed "(Verified CSULB)" is removed.
    displayName: String(body?.displayName ?? '').replace(/\(\s*verified[^)]*\)/gi, '').trim().slice(0, 60),
    role: String(body?.role ?? '').trim().toUpperCase() as CarpoolRole,
    originArea: String(body?.originArea ?? '').trim(),
    destination: String(body?.destination ?? '').trim(),
    departureDate: String(body?.departureDate ?? '').trim(),
    departureTime: String(body?.departureTime ?? '').trim(),
    availableSeats: Number(body?.availableSeats ?? 1),
  };
  const missing: string[] = [];
  if (!value.userId || value.userId === 'guest') missing.push('sign-in');
  if (!value.displayName) missing.push('display name');
  if (value.role !== 'DRIVER' && value.role !== 'RIDER') missing.push('role (Driver or Rider)');
  if (!value.originArea) missing.push('travel location');
  if (value.originArea.length > 120 || value.destination.length > 120) missing.push('shorter place names (120 characters max)');
  if (!value.destination) missing.push('destination');
  if (!DATE_RE.test(value.departureDate)) missing.push('date');
  if (!TIME_RE.test(value.departureTime)) missing.push('time');
  if (value.role === 'DRIVER' && (!Number.isInteger(value.availableSeats) || value.availableSeats < 1 || value.availableSeats > 8)) {
    missing.push('available seats (1–8)');
  }
  if (missing.length > 0) {
    return { ok: false, error: `Please complete: ${missing.join(', ')}.` };
  }
  if (isPastRide(value, now)) {
    return { ok: false, error: 'That departure time has already passed. Pick a later date or time.' };
  }
  if (value.role === 'RIDER') value.availableSeats = 0;
  return { ok: true, value };
}

/** "08:00", "8:00 AM" or "13:30" → minutes after midnight (older posts store "08:00 AM"). */
export function timeToMinutes(time: string): number | null {
  const m = String(time ?? '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (m[3]) {
    h = h % 12;
    if (m[3].toUpperCase() === 'PM') h += 12;
  }
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** When a ride leaves, as a local Date (the server runs in the campus time zone). */
export function rideStartsAt(departureDate: string, departureTime: string): Date | null {
  const d = String(departureDate ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const mins = timeToMinutes(departureTime);
  if (!d || mins === null) return null;
  return new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Math.floor(mins / 60), mins % 60);
}

export function isPastRide(post: { departureDate: string; departureTime: string }, now: Date = new Date()): boolean {
  const start = rideStartsAt(post.departureDate, post.departureTime);
  return start !== null && start.getTime() < now.getTime();
}

function words(text: string): string[] {
  return String(text ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && w !== 'csulb' && w !== 'lot');
}

/** Wording-only check, kept for older callers and tests. Matching itself uses originsMatch/destinationsMatch. */
export function placesMatch(a: string, b: string): boolean {
  const x = String(a ?? '').trim().toLowerCase();
  const y = String(b ?? '').trim().toLowerCase();
  if (!x || !y) return true;
  if (x.includes(y) || y.includes(x)) return true;
  const wy = new Set(words(y));
  return words(x).some((w) => wy.has(w));
}

export interface MatchQuery {
  role: SearchRole;
  originArea: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  userId?: string;
}

export interface PostLike {
  userId: string;
  role: string;
  originArea: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  availableSeats: number;
}

/** UC #11 step 3: a compatible student has the opposite role, same day, a close time and route. */
export function isCompatibleMatch(post: PostLike, q: MatchQuery, now?: Date): boolean {
  if (q.userId && post.userId === q.userId) return false;
  if (now && isPastRide(post, now)) return false;
  if (q.role === 'RIDER' && post.role !== 'DRIVER') return false;
  if (q.role === 'DRIVER' && post.role !== 'RIDER') return false;
  if (post.role === 'DRIVER' && post.availableSeats <= 0) return false;
  if (q.departureDate && post.departureDate !== q.departureDate) return false;
  const a = timeToMinutes(post.departureTime);
  const b = timeToMinutes(q.departureTime);
  if (a !== null && b !== null && Math.abs(a - b) > MATCH_WINDOW_MINUTES) return false;
  // Pick-ups within ~10 km match ("Gardena" ↔ "Torrance 90501"); any two campus drop-offs match.
  return destinationsMatch(post.destination, q.destination) && originsMatch(post.originArea, q.originArea);
}

/** CSULB accounts are the verified ones (posts are saved under the signed-in email). */
export function isVerifiedCsulb(userId: string): boolean {
  return /@(student\.)?csulb\.edu$/i.test(String(userId ?? '').trim());
}

function serializeRequest(r: any) {
  return {
    requestId: r.requestId,
    postId: r.postId,
    requesterId: r.requesterId,
    requesterName: r.requesterName,
    status: r.status,
    updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt ?? ''),
  };
}

function serializePost(p: any) {
  return {
    id: p.id,
    userId: p.userId,
    displayName: p.displayName,
    role: p.role,
    originArea: p.originArea,
    destination: p.destination,
    departureDate: p.departureDate,
    departureTime: p.departureTime,
    availableSeats: p.availableSeats,
    savedAlert: Boolean(p.savedAlert),
    verified: isVerifiedCsulb(p.userId),
    createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt ?? ''),
    requests: Array.isArray(p.requests) ? p.requests.map(serializeRequest) : [],
  };
}

function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ success: false, error });
}

export interface CarpoolRouterOptions {
  /** Signed-in student's email from the Authorization header (server.ts: getRequiredUserEmail). */
  getUserEmail?: (req: Request) => string | null;
  /** Every id this student's older posts may be stored under (email, user id, aliases). */
  idsForEmail?: (email: string) => Promise<string[]>;
  /** Sends a personal push notification (server.ts: sendPushToUser). Optional. */
  notify?: (email: string, payload: { title: string; body: string; url?: string; tag?: string }) => Promise<unknown>;
  /** For tests. */
  now?: () => Date;
}

/** Old rides are deleted after this many days (they are hidden as soon as they leave). */
export const DELETE_RIDES_AFTER_DAYS = 14;

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// `prisma` is the server's PrismaClient (typed loosely so this file compiles before `prisma generate`).
// With options.getUserEmail, who is posting/requesting/responding comes from the sign-in token, not
// from the request body, so one student can't act as another. Without it (unit tests), the body ids are used.
export function createCarpoolRouter(prisma: any, options: CarpoolRouterOptions = {}): Router {
  const router = Router();
  const now = () => (options.now ? options.now() : new Date());

  /** null = not signed in (only when auth is on); otherwise the ids that count as "this student". */
  async function currentIds(req: Request, bodyId: string): Promise<string[] | null> {
    if (!options.getUserEmail) return bodyId ? [bodyId] : [];
    const email = options.getUserEmail(req);
    if (!email) return null;
    const clean = email.trim().toLowerCase();
    const extra = options.idsForEmail ? await options.idsForEmail(clean).catch(() => []) : [];
    return Array.from(new Set([clean, ...extra.map((x) => String(x).trim().toLowerCase()).filter(Boolean)]));
  }
  const owns = (ids: string[], id: string) => ids.includes(String(id ?? '').trim().toLowerCase());

  /** Fire-and-forget push to one student (only emails can receive notifications). */
  const tell = (email: string, title: string, body: string, tag: string) => {
    if (!options.notify || !String(email ?? '').includes('@')) return;
    Promise.resolve(options.notify(email, { title, body: body.slice(0, 180), url: '/?tab=carpool', tag })).catch(() => {});
  };
  const firstName = (name: string) => String(name ?? '').trim().split(/\s+/)[0] || 'A student';
  const rideLabel = (p: any) => `${p.originArea} → ${p.destination}, ${p.departureDate} at ${p.departureTime}`;

  let lastCleanup = 0;
  /** Removes rides that left more than DELETE_RIDES_AFTER_DAYS ago (at most once an hour). */
  async function cleanupOldRides() {
    if (Date.now() - lastCleanup < 60 * 60 * 1000 || typeof prisma.carpoolPost.deleteMany !== 'function') return;
    lastCleanup = Date.now();
    const cutoff = new Date(now().getTime() - DELETE_RIDES_AFTER_DAYS * 86400000);
    await prisma.carpoolPost.deleteMany({ where: { departureDate: { lt: isoDate(cutoff) } } }).catch(() => {});
  }

  // GET /api/carpool/posts?originArea&destination&role&departureDate – all posts (newest first)
  router.get('/posts', async (req: Request, res: Response) => {
    try {
      await cleanupOldRides();
      const where: any = {};
      const { originArea, destination, role, departureDate } = req.query as Record<string, string | undefined>;
      if (originArea) where.originArea = { contains: originArea, mode: 'insensitive' };
      if (destination) where.destination = { contains: destination, mode: 'insensitive' };
      if (role === 'DRIVER' || role === 'RIDER') where.role = role;
      if (departureDate) where.departureDate = departureDate;
      const posts = await prisma.carpoolPost.findMany({
        where,
        include: { requests: { orderBy: { updatedAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({ success: true, data: posts.map(serializePost) });
    } catch (err) {
      console.error('Carpool list error:', err);
      return fail(res, 500, 'Failed to load carpool posts.');
    }
  });

  // POST /api/carpool/posts – publish a ride offer (DRIVER) or ride request (RIDER)
  router.post('/posts', async (req: Request, res: Response) => {
    const ids = await currentIds(req, String(req.body?.userId ?? '').trim());
    if (ids === null) return fail(res, 401, 'Sign in to post a ride.');
    // Store the post under the signed-in email (when auth is on).
    const body = options.getUserEmail ? { ...req.body, userId: ids[0] } : req.body;
    const parsed = validatePostInput(body, now());
    if (!parsed.ok) return fail(res, 400, parsed.error);
    try {
      const input = parsed.value;
      const candidates = await prisma.carpoolPost.findMany({
        where: { departureDate: input.departureDate, role: input.role === 'DRIVER' ? 'RIDER' : 'DRIVER' },
      });
      const matchCount = candidates.filter((p: PostLike) =>
        !ids.some((id) => owns([id], p.userId)) &&
        isCompatibleMatch(p, { ...input, role: input.role, userId: undefined }, now())
      ).length;
      const created = await prisma.carpoolPost.create({
        // savedAlert is the student's "Remind me before departure" choice.
        data: { ...input, savedAlert: Boolean(req.body?.savedAlert) },
        include: { requests: true },
      });
      return res.status(201).json({ success: true, data: serializePost(created), matchCount });
    } catch (err) {
      console.error('Carpool create error:', err);
      return fail(res, 500, 'Failed to publish carpool post.');
    }
  });

  // GET /api/carpool/matches?role&originArea&destination&departureDate&departureTime&userId
  router.get('/matches', async (req: Request, res: Response) => {
    const q = req.query as Record<string, string | undefined>;
    const role = String(q.role || 'RIDER').toUpperCase() as SearchRole;
    const query: MatchQuery = {
      role: role === 'DRIVER' || role === 'BOTH' ? role : 'RIDER',
      originArea: String(q.originArea || '').trim(),
      destination: String(q.destination || '').trim(),
      departureDate: String(q.departureDate || '').trim(),
      departureTime: String(q.departureTime || '').trim(),
      userId: q.userId ? String(q.userId) : undefined,
    };
    const myIds = (await currentIds(req, query.userId ?? '')) ?? [];
    const missing = [
      !query.originArea && 'travel location',
      !query.destination && 'destination',
      !DATE_RE.test(query.departureDate) && 'date',
      !TIME_RE.test(query.departureTime) && 'time',
    ].filter(Boolean);
    if (missing.length > 0) return fail(res, 400, `Please complete: ${missing.join(', ')}.`);
    try {
      const posts = await prisma.carpoolPost.findMany({
        where: { departureDate: query.departureDate },
        include: { requests: true },
        orderBy: { createdAt: 'desc' },
      });
      const target = timeToMinutes(query.departureTime) ?? 0;
      const km = (p: PostLike) => placeDistanceKm(p.originArea, query.originArea) ?? 0;
      const matches = posts
        .filter((p: PostLike) => !owns(myIds, p.userId) && isCompatibleMatch(p, query, now()))
        // Closest time first, then the closest pick-up area.
        .sort(
          (a: PostLike, b: PostLike) =>
            Math.abs((timeToMinutes(a.departureTime) ?? 0) - target) -
              Math.abs((timeToMinutes(b.departureTime) ?? 0) - target) || km(a) - km(b)
        );
      return res.json({ success: true, data: matches.map(serializePost) });
    } catch (err) {
      console.error('Carpool match error:', err);
      return fail(res, 500, 'Failed to search carpool matches.');
    }
  });

  // POST /api/carpool/posts/:postId/requests – send a ride request (UC #11 step 6)
  router.post('/posts/:postId/requests', async (req: Request, res: Response) => {
    const ids = await currentIds(req, String(req.body?.requesterId ?? '').trim());
    if (ids === null || ids.length === 0) return fail(res, 401, 'Sign in to send a ride request.');
    const requesterId = ids[0];
    const requesterName = String(req.body?.requesterName ?? '').trim().slice(0, 80) || 'CSULB Student';
    try {
      const post = await prisma.carpoolPost.findUnique({ where: { id: String(req.params.postId) } });
      if (!post) return fail(res, 404, 'This carpool post no longer exists.');
      if (owns(ids, post.userId)) return fail(res, 400, "You can't request your own carpool post.");
      if (isPastRide(post, now())) return fail(res, 409, 'This ride has already left.');
      if (post.role === 'DRIVER' && post.availableSeats <= 0) return fail(res, 409, 'This ride has no seats left.');
      const existing = await prisma.carpoolMatchRequest.findFirst({
        where: { postId: post.id, requesterId: { in: ids }, status: { in: ['PENDING', 'ACCEPTED'] } },
      });
      if (existing) return res.json({ success: true, data: serializeRequest(existing) });
      const created = await prisma.carpoolMatchRequest.create({
        data: { postId: post.id, requesterId, requesterName, status: 'PENDING' },
      });
      tell(
        post.userId,
        post.role === 'DRIVER' ? '🚗 New seat request' : '🚗 A driver offered you a ride',
        `${firstName(requesterName)} · ${rideLabel(post)}. Open Carpool to accept or decline.`,
        `carpool-request-${created.requestId}`
      );
      return res.status(201).json({ success: true, data: serializeRequest(created) });
    } catch (err) {
      console.error('Carpool request error:', err);
      return fail(res, 500, 'Failed to send ride request.');
    }
  });

  // GET /api/carpool/requests?requesterId= – requests this student sent, with the post
  router.get('/requests', async (req: Request, res: Response) => {
    const ids = await currentIds(req, String(req.query.requesterId ?? '').trim());
    if (ids === null) return fail(res, 401, 'Sign in to see your ride requests.');
    if (ids.length === 0) return fail(res, 400, 'requesterId is required.');
    try {
      const rows = await prisma.carpoolMatchRequest.findMany({
        where: { requesterId: { in: ids } },
        include: { post: true },
        orderBy: { updatedAt: 'desc' },
      });
      return res.json({
        success: true,
        data: rows.map((r: any) => ({ ...serializeRequest(r), post: r.post ? serializePost(r.post) : null })),
      });
    } catch (err) {
      console.error('Carpool my-requests error:', err);
      return fail(res, 500, 'Failed to load your ride requests.');
    }
  });

  // PATCH /api/carpool/requests/:requestId – post owner accepts/declines, requester cancels (step 7)
  router.patch('/requests/:requestId', async (req: Request, res: Response) => {
    const status = String(req.body?.status ?? '').toUpperCase() as RequestStatus;
    if (!['ACCEPTED', 'DECLINED', 'CANCELLED'].includes(status)) {
      return fail(res, 400, 'status must be ACCEPTED, DECLINED or CANCELLED.');
    }
    const ids = await currentIds(req, String(req.body?.actorId ?? '').trim());
    if (ids === null) return fail(res, 401, 'Sign in to respond to ride requests.');
    if (ids.length === 0) return fail(res, 400, 'Sign in to respond to ride requests.');
    try {
      const request = await prisma.carpoolMatchRequest.findUnique({
        where: { requestId: String(req.params.requestId) },
        include: { post: true },
      });
      if (!request) return fail(res, 404, 'Ride request not found.');
      if (request.status !== 'PENDING') return fail(res, 409, `This request is already ${request.status.toLowerCase()}.`);
      if (status === 'CANCELLED' && !owns(ids, request.requesterId)) {
        return fail(res, 403, 'Only the student who sent the request can cancel it.');
      }
      if (status !== 'CANCELLED' && !owns(ids, request.post.userId)) {
        return fail(res, 403, 'Only the student who posted this ride can accept or decline requests.');
      }

      if (status === 'ACCEPTED' && request.post.role === 'DRIVER') {
        if (request.post.availableSeats <= 0) return fail(res, 409, 'No seats left on this ride.');
        // Take a seat only if one is still free (two quick accepts can't overbook the car).
        const updated = await prisma.$transaction(async (tx: any) => {
          const seat = await tx.carpoolPost.updateMany({
            where: { id: request.postId, availableSeats: { gt: 0 } },
            data: { availableSeats: { decrement: 1 } },
          });
          if (seat.count === 0) return null;
          return tx.carpoolMatchRequest.update({ where: { requestId: request.requestId }, data: { status } });
        });
        if (!updated) return fail(res, 409, 'No seats left on this ride.');
        tell(request.requesterId, '✅ Ride confirmed', `${rideLabel(request.post)}. You can message each other in Carpool.`, `carpool-answer-${request.requestId}`);
        return res.json({ success: true, data: serializeRequest(updated) });
      }

      const updated = await prisma.carpoolMatchRequest.update({
        where: { requestId: request.requestId },
        data: { status },
      });
      if (status === 'ACCEPTED') {
        tell(request.requesterId, '✅ Ride confirmed', `${rideLabel(request.post)}. You can message each other in Carpool.`, `carpool-answer-${request.requestId}`);
      } else if (status === 'DECLINED') {
        tell(request.requesterId, 'Ride request declined', `${rideLabel(request.post)}. Search Carpool for another match.`, `carpool-answer-${request.requestId}`);
      } else {
        tell(request.post.userId, 'Ride request cancelled', `${firstName(request.requesterName)} cancelled · ${rideLabel(request.post)}.`, `carpool-answer-${request.requestId}`);
      }
      return res.json({ success: true, data: serializeRequest(updated) });
    } catch (err) {
      console.error('Carpool respond error:', err);
      return fail(res, 500, 'Failed to update ride request.');
    }
  });

  // PATCH /api/carpool/posts/:postId – the student who posted edits their ride
  router.patch('/posts/:postId', async (req: Request, res: Response) => {
    const ids = await currentIds(req, String(req.body?.userId ?? '').trim());
    if (ids === null || ids.length === 0) return fail(res, 401, 'Sign in to edit your ride.');
    try {
      const post = await prisma.carpoolPost.findUnique({
        where: { id: String(req.params.postId) },
        include: { requests: true },
      });
      if (!post) return fail(res, 404, 'This carpool post no longer exists.');
      if (!owns(ids, post.userId)) return fail(res, 403, 'Only the student who posted this ride can edit it.');

      // Validate the ride as it will look after the edit (the role can't change).
      const merged = { ...post, ...req.body, role: post.role, userId: post.userId };
      // Open seats may be 0 on an edit (a full car can still change its time).
      const seats = Number(merged.availableSeats);
      if (post.role === 'DRIVER' && (!Number.isInteger(seats) || seats < 0 || seats > 8)) {
        return fail(res, 400, 'Open seats must be a whole number from 0 to 8.');
      }
      const parsed = validatePostInput({ ...merged, availableSeats: post.role === 'DRIVER' ? Math.max(1, seats) : 0 }, now());
      if (!parsed.ok) return fail(res, 400, parsed.error);
      if (post.role === 'DRIVER') parsed.value.availableSeats = seats;

      const accepted = (post.requests ?? []).filter((r: any) => r.status === 'ACCEPTED').length;

      const updated = await prisma.carpoolPost.update({
        where: { id: post.id },
        data: {
          displayName: parsed.value.displayName,
          originArea: parsed.value.originArea,
          destination: parsed.value.destination,
          departureDate: parsed.value.departureDate,
          departureTime: parsed.value.departureTime,
          availableSeats: parsed.value.availableSeats,
          savedAlert: req.body?.savedAlert === undefined ? Boolean(post.savedAlert) : Boolean(req.body.savedAlert),
        },
        include: { requests: true },
      });

      // Let riders who are already in the car know that the plan changed.
      const changedPlan =
        updated.departureDate !== post.departureDate ||
        updated.departureTime !== post.departureTime ||
        updated.originArea !== post.originArea ||
        updated.destination !== post.destination;
      if (changedPlan && accepted > 0) {
        for (const r of post.requests ?? []) {
          if (r.status === 'ACCEPTED') {
            tell(r.requesterId, '🚗 Ride details changed', `${firstName(updated.displayName)} updated the ride: ${rideLabel(updated)}.`, `carpool-edit-${post.id}`);
          }
        }
      }
      return res.json({ success: true, data: serializePost(updated) });
    } catch (err) {
      console.error('Carpool edit error:', err);
      return fail(res, 500, 'Failed to update your ride.');
    }
  });

  // DELETE /api/carpool/posts/:postId – the student who posted removes their ride (and its requests)
  router.delete('/posts/:postId', async (req: Request, res: Response) => {
    const ids = await currentIds(req, String(req.body?.userId ?? req.query.userId ?? '').trim());
    if (ids === null || ids.length === 0) return fail(res, 401, 'Sign in to delete your ride.');
    try {
      const post = await prisma.carpoolPost.findUnique({
        where: { id: String(req.params.postId) },
        include: { requests: true },
      });
      if (!post) return fail(res, 404, 'This carpool post no longer exists.');
      if (!owns(ids, post.userId)) return fail(res, 403, 'Only the student who posted this ride can delete it.');
      await prisma.carpoolPost.delete({ where: { id: post.id } }); // requests and messages are removed with it
      if (!isPastRide(post, now())) {
        for (const r of post.requests ?? []) {
          if (r.status === 'ACCEPTED' || r.status === 'PENDING') {
            tell(r.requesterId, 'Ride cancelled', `${firstName(post.displayName)} removed the ride ${rideLabel(post)}.`, `carpool-delete-${post.id}`);
          }
        }
      }
      return res.json({ success: true, data: { id: post.id } });
    } catch (err) {
      console.error('Carpool delete error:', err);
      return fail(res, 500, 'Failed to delete your ride.');
    }
  });

  /** The request, if this student is its rider or the ride's poster; otherwise an error response. */
  async function requestForParticipant(req: Request, res: Response) {
    const ids = await currentIds(req, String(req.body?.senderId ?? req.query.userId ?? '').trim());
    if (ids === null || ids.length === 0) {
      fail(res, 401, 'Sign in to see messages.');
      return null;
    }
    const request = await prisma.carpoolMatchRequest.findUnique({
      where: { requestId: String(req.params.requestId) },
      include: { post: true },
    });
    if (!request || !request.post) {
      fail(res, 404, 'Ride request not found.');
      return null;
    }
    const isRider = owns(ids, request.requesterId);
    const isPoster = owns(ids, request.post.userId);
    if (!isRider && !isPoster) {
      fail(res, 403, 'Only the rider and the student who posted the ride can see these messages.');
      return null;
    }
    return { request, ids, isRider };
  }

  // GET /api/carpool/requests/:requestId/messages – chat between the rider and the driver
  router.get('/requests/:requestId/messages', async (req: Request, res: Response) => {
    try {
      const found = await requestForParticipant(req, res);
      if (!found) return;
      const rows = await prisma.carpoolMessage.findMany({
        where: { requestId: found.request.requestId },
        orderBy: { createdAt: 'asc' },
        take: 200,
      });
      return res.json({
        success: true,
        data: rows.map((m: any) => ({
          id: m.id,
          text: m.text,
          createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt ?? ''),
          mine: owns(found.ids, m.senderId),
        })),
      });
    } catch (err) {
      console.error('Carpool messages error:', err);
      return fail(res, 500, 'Failed to load messages.');
    }
  });

  // POST /api/carpool/requests/:requestId/messages – send a message (pending or confirmed rides only)
  router.post('/requests/:requestId/messages', async (req: Request, res: Response) => {
    const text = String(req.body?.text ?? '').trim();
    if (!text) return fail(res, 400, 'Type a message first.');
    if (text.length > 500) return fail(res, 400, 'Messages can be up to 500 characters.');
    try {
      const found = await requestForParticipant(req, res);
      if (!found) return;
      const { request, ids, isRider } = found;
      if (request.status !== 'PENDING' && request.status !== 'ACCEPTED') {
        return fail(res, 409, `This request was ${request.status.toLowerCase()}, so messaging is closed.`);
      }
      const created = await prisma.carpoolMessage.create({
        data: { requestId: request.requestId, senderId: ids[0], text },
      });
      const otherEmail = isRider ? request.post.userId : request.requesterId;
      const senderName = isRider ? request.requesterName : request.post.displayName;
      tell(otherEmail, `💬 ${firstName(senderName)} (Carpool)`, text, `carpool-msg-${request.requestId}`);
      return res.status(201).json({
        success: true,
        data: {
          id: created.id,
          text: created.text,
          createdAt: created.createdAt instanceof Date ? created.createdAt.toISOString() : String(created.createdAt ?? ''),
          mine: true,
        },
      });
    } catch (err) {
      console.error('Carpool send message error:', err);
      return fail(res, 500, 'Failed to send the message.');
    }
  });

  return router;
}

/**
 * "Remind me before departure": once a minute, finds rides with the reminder on that leave within
 * `minutesBefore` minutes and sends one push to the driver/poster and each confirmed rider.
 * Each reminder is recorded in carpool_reminders_sent so it is only sent once.
 * Returns a function that stops the timer.
 */
export function startCarpoolReminders(deps: {
  prisma: any;
  pool: { query: (sql: string, params?: any[]) => Promise<any> };
  notify: (email: string, payload: { title: string; body: string; url?: string; tag?: string }) => Promise<unknown>;
  minutesBefore?: number;
  now?: () => Date;
}): () => void {
  const minutesBefore = deps.minutesBefore ?? 30;
  const now = () => (deps.now ? deps.now() : new Date());
  let ready: Promise<void> | null = null;
  let running = false;

  const check = async () => {
    if (running) return;
    running = true;
    try {
      ready ??= deps.pool
        .query(
          `CREATE TABLE IF NOT EXISTS carpool_reminders_sent (
             post_id TEXT NOT NULL,
             email TEXT NOT NULL,
             sent_at TIMESTAMPTZ DEFAULT NOW(),
             PRIMARY KEY (post_id, email)
           )`
        )
        .then(() => undefined);
      await ready;

      const t = now();
      const days = [isoDate(t), isoDate(new Date(t.getTime() + 86400000))]; // rides just after midnight
      const posts = await deps.prisma.carpoolPost.findMany({
        where: { savedAlert: true, departureDate: { in: days } },
        include: { requests: true },
      });

      for (const post of posts) {
        const start = rideStartsAt(post.departureDate, post.departureTime);
        if (!start) continue;
        const minutesLeft = (start.getTime() - t.getTime()) / 60000;
        if (minutesLeft <= 0 || minutesLeft > minutesBefore) continue;

        const people = [
          post.userId,
          ...(post.requests ?? []).filter((r: any) => r.status === 'ACCEPTED').map((r: any) => r.requesterId),
        ].filter((e: string) => String(e ?? '').includes('@'));

        for (const email of people) {
          const inserted = await deps.pool.query(
            `INSERT INTO carpool_reminders_sent (post_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING post_id`,
            [post.id, email]
          );
          if (!inserted.rowCount) continue; // already reminded
          await deps
            .notify(email, {
              title: `⏰ Carpool leaves in ${Math.max(1, Math.round(minutesLeft))} min`,
              body: `${post.originArea} → ${post.destination} at ${post.departureTime}.`,
              url: '/?tab=carpool',
              tag: `carpool-reminder-${post.id}`,
            })
            .catch(() => {});
        }
      }
    } catch (err: any) {
      console.warn('Carpool reminder check failed:', err?.message ?? err);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(check, 60_000);
  const first = setTimeout(check, 5_000);
  return () => {
    clearInterval(timer);
    clearTimeout(first);
  };
}