// src/phase2/routes/carpoolPosts.routes.ts
// UC #11 Carpool Matching and Ride Request – the routes the Carpool tab calls
// (src/phase2/services/carpool.service.ts and src/components/CarpoolMatchSearch.tsx).
// Stored in NeonDB through the existing Prisma models CarpoolPost and CarpoolMatchRequest.
// Mounted in server.ts with: app.use('/api/carpool', createCarpoolRouter(prisma));
import { Router, Request, Response } from 'express';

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
export function validatePostInput(body: any): { ok: true; value: PostInput } | { ok: false; error: string } {
  const value = {
    userId: String(body?.userId ?? '').trim(),
    displayName: String(body?.displayName ?? '').trim(),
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
  if (!value.destination) missing.push('destination');
  if (!DATE_RE.test(value.departureDate)) missing.push('date');
  if (!TIME_RE.test(value.departureTime)) missing.push('time');
  if (value.role === 'DRIVER' && (!Number.isInteger(value.availableSeats) || value.availableSeats < 1 || value.availableSeats > 8)) {
    missing.push('available seats (1–8)');
  }
  if (missing.length > 0) {
    return { ok: false, error: `Please complete: ${missing.join(', ')}.` };
  }
  if (value.role === 'RIDER') value.availableSeats = 0;
  return { ok: true, value };
}

export function timeToMinutes(time: string): number | null {
  const m = String(time ?? '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function words(text: string): string[] {
  return String(text ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && w !== 'csulb' && w !== 'lot');
}

/** Places match if one contains the other, or they share a meaningful word ("Torrance", "ECS", "90501"). */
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
export function isCompatibleMatch(post: PostLike, q: MatchQuery): boolean {
  if (q.userId && post.userId === q.userId) return false;
  if (q.role === 'RIDER' && post.role !== 'DRIVER') return false;
  if (q.role === 'DRIVER' && post.role !== 'RIDER') return false;
  if (post.role === 'DRIVER' && post.availableSeats <= 0) return false;
  if (q.departureDate && post.departureDate !== q.departureDate) return false;
  const a = timeToMinutes(post.departureTime);
  const b = timeToMinutes(q.departureTime);
  if (a !== null && b !== null && Math.abs(a - b) > MATCH_WINDOW_MINUTES) return false;
  return placesMatch(post.destination, q.destination) && placesMatch(post.originArea, q.originArea);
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
    createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt ?? ''),
    requests: Array.isArray(p.requests) ? p.requests.map(serializeRequest) : [],
  };
}

function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ success: false, error });
}

// `prisma` is the server's PrismaClient (typed loosely so this file compiles before `prisma generate`).
export function createCarpoolRouter(prisma: any): Router {
  const router = Router();

  // GET /api/carpool/posts?originArea&destination&role&departureDate – all posts (newest first)
  router.get('/posts', async (req: Request, res: Response) => {
    try {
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
    const parsed = validatePostInput(req.body);
    if (!parsed.ok) return fail(res, 400, parsed.error);
    try {
      const input = parsed.value;
      const candidates = await prisma.carpoolPost.findMany({
        where: { departureDate: input.departureDate, role: input.role === 'DRIVER' ? 'RIDER' : 'DRIVER' },
      });
      const hasMatch = candidates.some((p: PostLike) =>
        isCompatibleMatch(p, { ...input, role: input.role })
      );
      const created = await prisma.carpoolPost.create({
        data: { ...input, savedAlert: !hasMatch },
        include: { requests: true },
      });
      return res.status(201).json({ success: true, data: serializePost(created) });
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
      const matches = posts
        .filter((p: PostLike) => isCompatibleMatch(p, query))
        .sort(
          (a: PostLike, b: PostLike) =>
            Math.abs((timeToMinutes(a.departureTime) ?? 0) - target) -
            Math.abs((timeToMinutes(b.departureTime) ?? 0) - target)
        );
      return res.json({ success: true, data: matches.map(serializePost) });
    } catch (err) {
      console.error('Carpool match error:', err);
      return fail(res, 500, 'Failed to search carpool matches.');
    }
  });

  // POST /api/carpool/posts/:postId/requests – send a ride request (UC #11 step 6)
  router.post('/posts/:postId/requests', async (req: Request, res: Response) => {
    const requesterId = String(req.body?.requesterId ?? '').trim();
    const requesterName = String(req.body?.requesterName ?? '').trim() || 'CSULB Student';
    if (!requesterId) return fail(res, 400, 'Sign in to send a ride request.');
    try {
      const post = await prisma.carpoolPost.findUnique({ where: { id: req.params.postId } });
      if (!post) return fail(res, 404, 'This carpool post no longer exists.');
      if (post.userId === requesterId) return fail(res, 400, "You can't request your own carpool post.");
      if (post.role === 'DRIVER' && post.availableSeats <= 0) return fail(res, 409, 'This ride has no seats left.');
      const existing = await prisma.carpoolMatchRequest.findFirst({
        where: { postId: post.id, requesterId, status: { in: ['PENDING', 'ACCEPTED'] } },
      });
      if (existing) return res.json({ success: true, data: serializeRequest(existing) });
      const created = await prisma.carpoolMatchRequest.create({
        data: { postId: post.id, requesterId, requesterName, status: 'PENDING' },
      });
      return res.status(201).json({ success: true, data: serializeRequest(created) });
    } catch (err) {
      console.error('Carpool request error:', err);
      return fail(res, 500, 'Failed to send ride request.');
    }
  });

  // GET /api/carpool/requests?requesterId= – requests this student sent, with the post
  router.get('/requests', async (req: Request, res: Response) => {
    const requesterId = String(req.query.requesterId ?? '').trim();
    if (!requesterId) return fail(res, 400, 'requesterId is required.');
    try {
      const rows = await prisma.carpoolMatchRequest.findMany({
        where: { requesterId },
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
    const actorId = String(req.body?.actorId ?? '').trim();
    if (!['ACCEPTED', 'DECLINED', 'CANCELLED'].includes(status)) {
      return fail(res, 400, 'status must be ACCEPTED, DECLINED or CANCELLED.');
    }
    if (!actorId) return fail(res, 400, 'Sign in to respond to ride requests.');
    try {
      const request = await prisma.carpoolMatchRequest.findUnique({
        where: { requestId: req.params.requestId },
        include: { post: true },
      });
      if (!request) return fail(res, 404, 'Ride request not found.');
      if (request.status !== 'PENDING') return fail(res, 409, `This request is already ${request.status.toLowerCase()}.`);
      if (status === 'CANCELLED' && request.requesterId !== actorId) {
        return fail(res, 403, 'Only the student who sent the request can cancel it.');
      }
      if (status !== 'CANCELLED' && request.post.userId !== actorId) {
        return fail(res, 403, 'Only the student who posted this ride can accept or decline requests.');
      }

      if (status === 'ACCEPTED' && request.post.role === 'DRIVER') {
        if (request.post.availableSeats <= 0) return fail(res, 409, 'No seats left on this ride.');
        const [updated] = await prisma.$transaction([
          prisma.carpoolMatchRequest.update({ where: { requestId: request.requestId }, data: { status } }),
          prisma.carpoolPost.update({
            where: { id: request.postId },
            data: { availableSeats: { decrement: 1 } },
          }),
        ]);
        return res.json({ success: true, data: serializeRequest(updated) });
      }

      const updated = await prisma.carpoolMatchRequest.update({
        where: { requestId: request.requestId },
        data: { status },
      });
      return res.json({ success: true, data: serializeRequest(updated) });
    } catch (err) {
      console.error('Carpool respond error:', err);
      return fail(res, 500, 'Failed to update ride request.');
    }
  });

  return router;
}