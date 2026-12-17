
// src/phase2/routes/liveEngage.routes.ts
// Live CSULB events and student organizations from CSULB Engage (BeachSync, CampusLabs).

import { Router, Request, Response } from 'express';

const ENGAGE_BASE = 'https://csulb.campuslabs.com/engage';
const IMAGE_BASE = 'https://se-images.campuslabs.com/clink/images/';
const CACHE_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 8000;

export interface LiveEngageEvent {
  id: string;
  title: string;
  date: string;
  startsOn: string | null;
  endsOn: string | null;
  location: string;
  organization?: string;
  description: string;
  categories: string[];
  imageUrl: string | null;
  link: string;
}

export interface LiveEngageOrganization {
  id: string;
  name: string;
  category: string;
  summary: string;
  imageUrl: string | null;
  link: string;
}

export function toPlainText(html: unknown, max = 280): string {
  const text = String(html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text.length > max
    ? `${text.slice(0, max - 1).trimEnd()}…`
    : text;
}

function formatRange(
  startsOn?: string | null,
  endsOn?: string | null
): string {
  if (!startsOn) return 'Date to be announced';

  const start = new Date(startsOn);

  if (Number.isNaN(start.getTime())) {
    return 'Date to be announced';
  }

  const opts: Intl.DateTimeFormatOptions = {
    timeZone: 'America/Los_Angeles'
  };

  const day = start.toLocaleDateString('en-US', {
    ...opts,
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });

  const time = (d: Date) =>
    d.toLocaleTimeString('en-US', {
      ...opts,
      hour: 'numeric',
      minute: '2-digit'
    });

  const end = endsOn ? new Date(endsOn) : null;

  if (!end || Number.isNaN(end.getTime())) {
    return `${day}, ${time(start)}`;
  }

  const endDay = end.toLocaleDateString('en-US', {
    ...opts,
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });

  return endDay === day
    ? `${day}, ${time(start)} – ${time(end)}`
    : `${day}, ${time(start)} – ${endDay}, ${time(end)}`;
}

function imageUrl(path: unknown): string | null {
  const p = String(path ?? '').trim();

  if (!p) return null;

  return /^https?:\/\//i.test(p)
    ? p
    : `${IMAGE_BASE}${p}?preset=med-w`;
}

export function mapEngageEvent(
  item: any,
  index = 0
): LiveEngageEvent {
  const id = String(item?.id ?? `csulb-event-${index}`);

  return {
    id,
    title: String(item?.name ?? 'CSULB Campus Event'),
    date: formatRange(item?.startsOn, item?.endsOn),
    startsOn: item?.startsOn ?? null,
    endsOn: item?.endsOn ?? null,
    location: String(item?.location ?? '').trim() || 'CSULB Campus',
    organization: item?.organizationName
      ? String(item.organizationName)
      : undefined,
    description: toPlainText(item?.description),
    categories: Array.isArray(item?.categoryNames)
      ? item.categoryNames.map(String).slice(0, 3)
      : [],
    imageUrl: imageUrl(item?.imagePath),
    link: item?.id
      ? `${ENGAGE_BASE}/event/${item.id}`
      : `${ENGAGE_BASE}/events`
  };
}

export function mapEngageOrganization(
  org: any,
  index = 0
): LiveEngageOrganization {
  return {
    id: String(org?.id ?? `csulb-org-${index}`),
    name: String(org?.name ?? 'CSULB Student Organization'),
    category:
      Array.isArray(org?.categoryNames) && org.categoryNames.length > 0
        ? String(org.categoryNames[0])
        : 'Student Organization',
    summary:
      toPlainText(org?.summary || org?.description, 200) ||
      'Official CSULB student organization on BeachSync.',
    imageUrl: org?.profilePicture
      ? imageUrl(org.profilePicture)
      : null,
    link: org?.websiteKey
      ? `${ENGAGE_BASE}/organization/${org.websiteKey}`
      : `${ENGAGE_BASE}/organizations`
  };
}

async function fetchEngage(path: string): Promise<any[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${ENGAGE_BASE}/api/discovery/${path}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CSULB-Campus-Resource-Finder/1.0'
      },
      signal: controller.signal
    });

    if (!res.ok) {
      throw new Error(`Engage HTTP ${res.status}`);
    }

    const data: any = await res.json();

    return Array.isArray(data?.value) ? data.value : [];
  } finally {
    clearTimeout(timer);
  }
}

type CacheEntry<T> = {
  at: number;
  data: T[];
};

const cache: {
  events?: CacheEntry<LiveEngageEvent>;
  orgs?: CacheEntry<LiveEngageOrganization>;
} = {};

/**
 * Fetch upcoming approved CSULB Engage events.
 * Shared by the live events API and campus alerts service.
 * Uses the same 10-minute cache.
 */
export async function fetchUpcomingEngageEvents(): Promise<LiveEngageEvent[]> {
  if (cache.events && Date.now() - cache.events.at < CACHE_MS) {
    return cache.events.data;
  }

  const params = new URLSearchParams({
    endsAfter: new Date().toISOString(),
    orderByField: 'endsOn',
    orderByDirection: 'ascending',
    status: 'Approved',
    take: '30',
    query: ''
  });

  const items = await fetchEngage(`event/search?${params.toString()}`);

  const events = items.map(mapEngageEvent);

  cache.events = {
    at: Date.now(),
    data: events
  };

  return events;
}

export const liveEngageRouter = Router();

// GET /api/v1/events/live
liveEngageRouter.get(
  ['/api/v1/events/live', '/api/events/live'],
  async (_req: Request, res: Response) => {
    try {
      const events = await fetchUpcomingEngageEvents();
      return res.json(events);
    } catch (err: any) {
      console.warn(
        'CSULB Engage events unavailable:',
        err?.message || err
      );

      if (cache.events) {
        return res.json(cache.events.data);
      }

      return res.status(502).json({
        error: 'CSULB Engage events are unavailable right now.'
      });
    }
  }
);

// GET /api/v1/events/organizations
liveEngageRouter.get(
  ['/api/v1/events/organizations', '/api/events/organizations'],
  async (_req: Request, res: Response) => {
    if (cache.orgs && Date.now() - cache.orgs.at < CACHE_MS) {
      return res.json(cache.orgs.data);
    }

    try {
      const items = await fetchEngage(
        'organization/search?orderBy%5B0%5D=UpperName%20asc&status=Active&take=30&query='
      );

      const orgs = items.map(mapEngageOrganization);

      cache.orgs = {
        at: Date.now(),
        data: orgs
      };

      return res.json(orgs);
    } catch (err: any) {
      console.warn(
        'CSULB Engage organizations unavailable:',
        err?.message || err
      );

      if (cache.orgs) {
        return res.json(cache.orgs.data);
      }

      return res.status(502).json({
        error: 'CSULB Engage organizations are unavailable right now.'
      });
    }
  }
);
