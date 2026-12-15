// src/phase2/events/liveEventsService.ts
// Live CSULB Engage (BeachSync) events and organizations for the Events & Clubs tab.
// The data comes through the server (/api/v1/events/live and /api/v1/events/organizations),
// because Engage blocks direct requests from the browser.
export const CSULB_ENGAGE_EVENTS_URL = 'https://csulb.campuslabs.com/engage/events';
export const CSULB_ENGAGE_ORGS_URL = 'https://csulb.campuslabs.com/engage/organizations';

export interface CSULBEvent {
  id: string;
  title: string;
  date: string;
  startsOn?: string | null;
  endsOn?: string | null;
  location: string;
  organization?: string;
  description?: string;
  categories?: string[];
  imageUrl?: string | null;
  link: string;
  /** True for the placeholder cards shown when Engage can't be reached. */
  isFallback?: boolean;
}

export interface CSULBOrganization {
  id: string;
  name: string;
  category: string;
  summary: string;
  imageUrl?: string | null;
  link: string;
  isFallback?: boolean;
}

const FALLBACK_EVENTS: CSULBEvent[] = [
  {
    id: 'engage-evt-1',
    title: 'BeachSync Campus Events & Workshops',
    date: 'Upcoming • Check Live Schedule',
    location: 'University Student Union / CSULB Campus',
    organization: 'CSULB Events & Orgs',
    link: CSULB_ENGAGE_EVENTS_URL,
    isFallback: true,
  },
  {
    id: 'engage-evt-2',
    title: 'Student Life & Involvement Showcase',
    date: 'Upcoming • Check Live Schedule',
    location: 'Speaker’s Platform / Central Quad',
    organization: 'Student Life & Development',
    link: CSULB_ENGAGE_EVENTS_URL,
    isFallback: true,
  },
];

const FALLBACK_ORGS: CSULBOrganization[] = [
  {
    id: 'engage-org-1',
    name: 'Browse All CSULB Student Organizations',
    category: 'BeachSync Directory',
    summary: 'Explore academic, cultural, service, and special-interest clubs on CampusLabs Engage.',
    link: CSULB_ENGAGE_ORGS_URL,
    isFallback: true,
  },
];

async function fetchArray<T>(url: string): Promise<T[] | null> {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? (data as T[]) : null;
  } catch {
    return null;
  }
}

export class LiveEventsService {
  /** Upcoming CSULB events (empty array = Engage has no upcoming events). */
  public async fetchLiveEvents(): Promise<CSULBEvent[]> {
    const events = await fetchArray<CSULBEvent>('/api/v1/events/live');
    return events ?? FALLBACK_EVENTS;
  }

  public async fetchLiveOrganizations(): Promise<CSULBOrganization[]> {
    const orgs = await fetchArray<CSULBOrganization>('/api/v1/events/organizations');
    return orgs && orgs.length > 0 ? orgs : FALLBACK_ORGS;
  }
}
