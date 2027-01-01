// src/phase2/services/CampusIntelligenceService.ts
// Phase 2 – Campus Life tab:
//   UC #7  Schedule-synced campus community timeline
//   UC #8  Campus resource discovery (parking traffic)
//   UC #12 Campus community & engagement actions
// UC #9/#10 live in campusAlertsService.ts and UC #11 (carpool) lives in carpool.service.ts.
import {
  CampusBuilding,
  ParkingDataSource,
  ParkingLotTelemetry,
  distanceMeters,
  googleWalkingDirectionsUrl,
  historicalParkingSnapshot,
  resolveBuilding,
  walkMinutes,
} from './campusPlaces';

export type { ParkingLotTelemetry, ParkingDataSource, CongestionStatus } from './campusPlaces';

// --- Use Case #7: Schedule & Campus Community Timeline ---------------------------------
export type DayGroup = 'Mon/Wed' | 'Tue/Thu' | 'Fri';
export const DAY_GROUPS: DayGroup[] = ['Mon/Wed', 'Tue/Thu', 'Fri'];

export interface ClassBlock {
  id: string;
  courseCode: string;
  title: string;
  building: string;
  day: DayGroup;
  startMinutes: number; // minutes from midnight (e.g., 540 = 9:00 AM)
  endMinutes: number;
}

export interface CommunityActivity {
  id: string;
  title: string;
  category: 'Workshop' | 'Club Meetup' | 'Career / Info' | 'Campus Event';
  building: string;
  day: DayGroup;
  startMinutes: number;
  endMinutes: number;
  dateLabel?: string; // set for real events from /api/v1/events
}

export const SAMPLE_CLASSES: ClassBlock[] = [
  { id: 'cls-1', courseCode: 'CECS 491A', title: 'CS Senior Project I', building: 'ECS 302', day: 'Mon/Wed', startMinutes: 540, endMinutes: 615 },
  { id: 'cls-2', courseCode: 'CECS 457', title: 'Applied Machine Learning', building: 'ECS 412', day: 'Mon/Wed', startMinutes: 780, endMinutes: 855 },
];

export const SAMPLE_ACTIVITIES: CommunityActivity[] = [
  { id: 'act-1', title: 'ACM Coding & Resume Review', category: 'Club Meetup', building: 'ECS Courtyard', day: 'Mon/Wed', startMinutes: 645, endMinutes: 750 },
  { id: 'act-2', title: 'Midday ML Study Circle', category: 'Workshop', building: 'University Library 4F', day: 'Mon/Wed', startMinutes: 750, endMinutes: 810 },
  { id: 'act-3', title: 'Beach Perks Student Showcase', category: 'Career / Info', building: 'USU Ballroom', day: 'Mon/Wed', startMinutes: 870, endMinutes: 960 },
  { id: 'act-4', title: 'Women in Computing Lunch Social', category: 'Club Meetup', building: 'USU 2nd Floor Lounge', day: 'Tue/Thu', startMinutes: 720, endMinutes: 780 },
  { id: 'act-5', title: 'Career Center Résumé Drop-In', category: 'Career / Info', building: 'Brotman Hall', day: 'Tue/Thu', startMinutes: 900, endMinutes: 960 },
  { id: 'act-6', title: 'Friday Study Jam', category: 'Workshop', building: 'Horn Center', day: 'Fri', startMinutes: 600, endMinutes: 720 },
];

export function formatMinutes(mins: number): string {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/** Parses "10:00 AM", "1:15pm" or 24-hour "13:15" into minutes from midnight. */
export function parseTimeToMinutes(value: unknown): number | null {
  const text = String(value ?? '').trim();
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3]?.toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function toDayGroups(days: unknown): DayGroup[] {
  const list = Array.isArray(days) ? days.map(String) : String(days ?? '').split(/[,\s/]+/);
  const normalized = list.map((d) => d.trim().slice(0, 2).toLowerCase());
  const groups: DayGroup[] = [];
  if (normalized.some((d) => d === 'mo' || d === 'we')) groups.push('Mon/Wed');
  if (normalized.some((d) => d === 'tu' || d === 'th')) groups.push('Tue/Thu');
  if (normalized.some((d) => d === 'fr')) groups.push('Fri');
  return groups;
}

export function dayGroupForDate(date: Date): DayGroup | null {
  const d = date.getDay();
  if (d === 1 || d === 3) return 'Mon/Wed';
  if (d === 2 || d === 4) return 'Tue/Thu';
  if (d === 5) return 'Fri';
  return null;
}

/**
 * Converts rows from GET /api/schedules/my-schedule (the same endpoint ScheduleViewer uses)
 * into ClassBlocks, so the timeline checks conflicts against the student's real schedule.
 */
export function coursesToClassBlocks(courses: any[]): ClassBlock[] {
  const blocks: ClassBlock[] = [];
  courses.forEach((course, index) => {
    const start = parseTimeToMinutes(course?.startTime);
    const end = parseTimeToMinutes(course?.endTime);
    if (start === null || end === null || end <= start) return;
    const building = [course?.building, course?.room].filter(Boolean).join(' ');
    toDayGroups(course?.days).forEach((day) => {
      blocks.push({
        id: `my-${index}-${day}`,
        courseCode: String(course?.code || 'Class'),
        title: String(course?.name || course?.code || 'Class'),
        building: building || 'TBA',
        day,
        startMinutes: start,
        endMinutes: end,
      });
    });
  });
  return blocks;
}

export function hasClassConflict(
  activity: CommunityActivity,
  classes: ClassBlock[]
): ClassBlock | undefined {
  return classes.find(
    (cls) =>
      cls.day === activity.day &&
      activity.startMinutes < cls.endMinutes &&
      activity.endMinutes > cls.startMinutes
  );
}

export const DAY_START_MINUTES = 8 * 60; // 8:00 AM
export const DAY_END_MINUTES = 18 * 60; // 6:00 PM
const MIN_OPEN_WINDOW = 30;

export interface OpenWindow {
  day: DayGroup;
  startMinutes: number;
  endMinutes: number;
}

/** Gaps of 30+ minutes between classes from 8 AM to 6 PM. */
export function getOpenWindows(classes: ClassBlock[], day: DayGroup): OpenWindow[] {
  const sorted = classes
    .filter((c) => c.day === day)
    .sort((a, b) => a.startMinutes - b.startMinutes);
  const windows: OpenWindow[] = [];
  let cursor = DAY_START_MINUTES;
  for (const cls of sorted) {
    if (cls.startMinutes - cursor >= MIN_OPEN_WINDOW) {
      windows.push({ day, startMinutes: cursor, endMinutes: cls.startMinutes });
    }
    cursor = Math.max(cursor, cls.endMinutes);
  }
  if (DAY_END_MINUTES - cursor >= MIN_OPEN_WINDOW) {
    windows.push({ day, startMinutes: cursor, endMinutes: DAY_END_MINUTES });
  }
  return windows;
}

/** UC #7 sub-variation 2: the activity fits inside an open break at least `minBreak` minutes long. */
export function activityFitsBreak(
  activity: CommunityActivity,
  classes: ClassBlock[],
  minBreakMinutes = 0
): boolean {
  return getOpenWindows(classes, activity.day).some(
    (w) =>
      w.endMinutes - w.startMinutes >= minBreakMinutes &&
      activity.startMinutes >= w.startMinutes &&
      activity.endMinutes <= w.endMinutes
  );
}

export type TimelineItem =
  | { kind: 'class'; startMinutes: number; endMinutes: number; cls: ClassBlock }
  | { kind: 'open'; startMinutes: number; endMinutes: number }
  | { kind: 'activity'; startMinutes: number; endMinutes: number; activity: CommunityActivity; conflict?: ClassBlock };

/** UC #7 step 3: classes, open windows and activities for one day, in time order. */
export function buildDayTimeline(
  classes: ClassBlock[],
  activities: CommunityActivity[],
  day: DayGroup
): TimelineItem[] {
  const items: TimelineItem[] = [
    ...classes
      .filter((c) => c.day === day)
      .map((cls) => ({ kind: 'class' as const, startMinutes: cls.startMinutes, endMinutes: cls.endMinutes, cls })),
    ...getOpenWindows(classes, day).map((w) => ({ kind: 'open' as const, startMinutes: w.startMinutes, endMinutes: w.endMinutes })),
    ...activities
      .filter((a) => a.day === day)
      .map((activity) => ({
        kind: 'activity' as const,
        startMinutes: activity.startMinutes,
        endMinutes: activity.endMinutes,
        activity,
        conflict: hasClassConflict(activity, classes),
      })),
  ];
  const order = { class: 0, open: 1, activity: 2 };
  return items.sort((a, b) => a.startMinutes - b.startMinutes || order[a.kind] - order[b.kind]);
}

export interface RouteDetails {
  from?: CampusBuilding;
  fromLabel: string;
  to?: CampusBuilding;
  toLabel: string;
  meters?: number;
  minutes?: number;
  directionsUrl?: string;
}

/** UC #7 step 4: walking route from the class before the activity to the activity. */
export function getRouteDetails(activity: CommunityActivity, classes: ClassBlock[]): RouteDetails {
  const previous = classes
    .filter((c) => c.day === activity.day && c.endMinutes <= activity.startMinutes)
    .sort((a, b) => b.endMinutes - a.endMinutes)[0];
  const to = resolveBuilding(activity.building);
  const from = previous ? resolveBuilding(previous.building) : undefined;
  const details: RouteDetails = {
    from,
    fromLabel: previous ? `${previous.courseCode} (${previous.building})` : 'Your location',
    to,
    toLabel: activity.building,
  };
  if (from && to) {
    details.meters = distanceMeters(from, to);
    details.minutes = walkMinutes(details.meters);
    details.directionsUrl = googleWalkingDirectionsUrl(from, to);
  } else if (to) {
    details.directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=walking`;
  }
  return details;
}

/** Turns campus events from GET /api/v1/events in the next 14 days into timeline activities. */
export function eventsToActivities(events: any[], now: Date = new Date()): CommunityActivity[] {
  const horizon = now.getTime() + 14 * 24 * 60 * 60 * 1000;
  const result: CommunityActivity[] = [];
  for (const ev of Array.isArray(events) ? events : []) {
    const raw = ev?.eventDate ?? ev?.startsAt ?? ev?.date;
    const when = raw ? new Date(raw) : null;
    if (!when || Number.isNaN(when.getTime())) continue;
    if (when.getTime() < now.getTime() - 60 * 60 * 1000 || when.getTime() > horizon) continue;
    const day = dayGroupForDate(when);
    if (!day) continue;
    const start = when.getHours() * 60 + when.getMinutes();
    result.push({
      id: `ev-${ev.id ?? result.length}`,
      title: String(ev.eventName ?? ev.title ?? 'Campus Event'),
      category: 'Campus Event',
      building: String(ev.location ?? 'Campus'),
      day,
      startMinutes: start,
      endMinutes: Math.min(start + 60, 23 * 60 + 59),
      dateLabel: when.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
    });
  }
  return result;
}

const SCHEDULE_CACHE_KEY = 'crf_cached_schedule_courses';
export type ScheduleSource = 'live' | 'cached' | 'sample';

/**
 * Loads the signed-in student's schedule (UC #7 step 2).
 * Ext. 2a: if it can't load, uses the last copy saved on this device, then the sample schedule.
 */
export async function fetchMyClassBlocks(): Promise<{ classes: ClassBlock[]; source: ScheduleSource; isSample: boolean }> {
  let token: string | null = null;
  try {
    token = localStorage.getItem('sso_token');
  } catch {
    token = null;
  }
  if (token) {
    try {
      const res = await fetch('/api/schedules/my-schedule', { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const courses = Array.isArray(data?.courses) ? data.courses : [];
      try {
        localStorage.setItem(SCHEDULE_CACHE_KEY, JSON.stringify(courses));
      } catch {
        // storage full / private mode
      }
      const blocks = coursesToClassBlocks(courses);
      if (blocks.length > 0) return { classes: blocks, source: 'live', isSample: false };
      return { classes: SAMPLE_CLASSES, source: 'sample', isSample: true };
    } catch {
      try {
        const cached = JSON.parse(localStorage.getItem(SCHEDULE_CACHE_KEY) || 'null');
        const blocks = coursesToClassBlocks(Array.isArray(cached) ? cached : []);
        if (blocks.length > 0) return { classes: blocks, source: 'cached', isSample: false };
      } catch {
        // ignore bad cache
      }
    }
  }
  return { classes: SAMPLE_CLASSES, source: 'sample', isSample: true };
}

// --- Next class (used by the Campus Map and the Campus Life parking map) -----------------

export interface NextClass {
  block: ClassBlock;
  /** When this meeting of the class starts. */
  startsAt: Date;
  /** True when the class has started but not ended yet. */
  inProgress: boolean;
  /** Matching campus building id (e.g. "ecs"), or null if the building isn't on our maps. */
  buildingId: string | null;
  buildingName: string | null;
  /** "Today", "Tomorrow" or a weekday like "Thursday". */
  dayLabel: string;
  /** Short sentence for the UI, e.g. "CECS 491A today at 2:00 PM in ECS 308". */
  summary: string;
}

/**
 * The class that is in progress now, or else the next one in the coming week.
 * Mon/Wed classes meet on both days, Tue/Thu on both, Fri on Fridays.
 */
export function findNextClass(classes: ClassBlock[], now: Date = new Date()): NextClass | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (let offset = 0; offset <= 7; offset += 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const group = dayGroupForDate(date);
    if (!group) continue;

    const candidates = classes
      .filter((c) => c.day === group && (offset > 0 || c.endMinutes > nowMinutes))
      .sort((a, b) => a.startMinutes - b.startMinutes);
    const block = candidates[0];
    if (!block) continue;

    const startsAt = new Date(date.getTime() + block.startMinutes * 60_000);
    const inProgress = offset === 0 && block.startMinutes <= nowMinutes;
    const building = resolveBuilding(block.building);
    const dayLabel =
      offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : date.toLocaleDateString('en-US', { weekday: 'long' });
    const time = formatMinutes(block.startMinutes);
    const when = inProgress
      ? `now (until ${formatMinutes(block.endMinutes)})`
      : offset === 0
        ? `today at ${time}`
        : offset === 1
          ? `tomorrow at ${time}`
          : `on ${dayLabel} at ${time}`;

    return {
      block,
      startsAt,
      inProgress,
      buildingId: building?.id ?? null,
      buildingName: building?.name ?? null,
      dayLabel,
      summary: `${block.courseCode} ${when} in ${block.building}`,
    };
  }
  return null;
}

/** Loads the student's schedule and returns their next class (and whether it's the sample schedule). */
export async function fetchNextClass(now: Date = new Date()): Promise<{ next: NextClass | null; isSample: boolean }> {
  const { classes, isSample } = await fetchMyClassBlocks();
  return { next: findNextClass(classes, now), isSample };
}

export async function fetchCampusEventActivities(): Promise<CommunityActivity[]> {
  try {
    const res = await fetch('/api/v1/events');
    if (!res.ok) return [];
    return eventsToActivities(await res.json());
  } catch {
    return [];
  }
}

export interface TransitArrival {
  routeNumber: string;
  destination: string;
  etaMinutes: number;
  stopName: string;
  status: string;
}

/** Live shuttle / Long Beach Transit arrivals near campus (GET /api/bus/arrivals). */
export async function fetchTransitArrivals(): Promise<TransitArrival[]> {
  try {
    const res = await fetch('/api/bus/arrivals');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.stops) ? data.stops : [];
  } catch {
    return [];
  }
}

// --- Use Case #8: Campus Resource Discovery (Parking Lots & Structures) -------------------
const PARKING_CACHE_KEY = 'crf_cached_parking_lots_v2';

/**
 * UC #8 step 2 + ext. 2a: live telemetry first; if the feed is down, the last reading saved
 * on this device; if there is none, typical (historical) congestion for this day and time.
 */
export async function fetchParkingTelemetry(): Promise<{
  lots: ParkingLotTelemetry[];
  source: ParkingDataSource;
  isCachedFallback: boolean;
  updatedAt: string;
}> {
  try {
    const res = await fetch('/api/v1/parking/telemetry');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.lots) && data.lots.length > 0) {
        const updatedAt = String(data.updatedAt || new Date().toISOString());
        try {
          localStorage.setItem(PARKING_CACHE_KEY, JSON.stringify({ lots: data.lots, updatedAt }));
        } catch {
          // storage full / private mode: still show live data
        }
        return { lots: data.lots, source: 'live', isCachedFallback: false, updatedAt };
      }
    }
    throw new Error('Telemetry unavailable');
  } catch {
    try {
      const cached = JSON.parse(localStorage.getItem(PARKING_CACHE_KEY) || 'null');
      const ageMs = cached?.updatedAt ? Date.now() - new Date(cached.updatedAt).getTime() : Infinity;
      // A reading older than 2 hours says little about now; use the typical pattern instead.
      if (Array.isArray(cached?.lots) && cached.lots.length > 0 && ageMs < 2 * 60 * 60 * 1000) {
        return { lots: cached.lots, source: 'cached', isCachedFallback: true, updatedAt: cached.updatedAt };
      }
    } catch {
      // ignore bad cache
    }
    return {
      lots: historicalParkingSnapshot(new Date()),
      source: 'historical',
      isCachedFallback: true,
      updatedAt: new Date().toISOString(),
    };
  }
}

// --- Use Case #12: Campus Community & Engagement Action -----------------------------------
export type CommunityActionType =
  | 'marketplace_post'
  | 'event_rsvp'
  | 'view_club'
  | 'earn_badge'
  | 'redeem_reward';

export interface CommunityActionRecord {
  id: string;
  type: CommunityActionType;
  title: string;
  pointsDelta: number;
  timestamp: string;
}

export const COMMUNITY_ACTION_POINTS: Record<CommunityActionType, number> = {
  marketplace_post: 15,
  event_rsvp: 15,
  view_club: 5,
  earn_badge: 15,
  redeem_reward: -50,
};

export const COMMUNITY_ACTION_LABELS: Record<CommunityActionType, string> = {
  marketplace_post: 'Create Marketplace Post',
  event_rsvp: 'Event Sign-Up',
  view_club: 'View Club Profile',
  earn_badge: 'Claim Community Badge',
  redeem_reward: 'Redeem Campus Reward',
};
