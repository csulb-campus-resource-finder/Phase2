export type CampusZoneId =
  | 'library'
  | 'horn-center'
  | 'usu'
  | 'engineering-ecs'
  | 'north-campus';

export interface CampusZone {
  id: CampusZoneId;
  label: string;
  lat: number;
  lng: number;
}

export interface FoodOption {
  id: string;
  name: string;
  type: 'Food Truck' | 'Restaurant' | 'Beach Bites';
  zoneId: CampusZoneId;
  locationLabel: string;
  distanceMeters: number;
  expiresAt?: string; // ISO string for Beach Bites alerts
  description: string;
  perksOrHours: string;
  /** Walking distance from the area the student picked (set for "Elsewhere on campus"). */
  metersFromSelectedZone?: number;
}

export type CrowdLevel = 'Quiet' | 'Moderate' | 'Busy' | 'Full' | 'Unavailable';

export interface StudySpot {
  id: 'university-library' | 'horn-center' | 'usu';
  name: string;
  zoneId: CampusZoneId;
  floorOrArea: string;
  occupancyPercent: number | null;
  crowdLevel: CrowdLevel;
  lastUpdated: string | null; // ISO time of the newest report, or a time label for the baseline
  notes?: string;
  reportCount?: number; // verified student reports in the last 45 minutes
  source?: 'reports' | 'baseline';
  verifiable?: boolean; // true when students can check in here
}

export type ReportedCrowdLevel = 'Quiet' | 'Moderate' | 'Busy' | 'Full';

// Zone centers from OpenStreetMap (same as campusPlaces.ts).
export const CAMPUS_ZONES: CampusZone[] = [
  { id: 'library', label: 'University Library', lat: 33.7771, lng: -118.1148 },
  { id: 'horn-center', label: 'Horn Center (UHC)', lat: 33.7833, lng: -118.1141 },
  { id: 'usu', label: 'University Student Union (USU)', lat: 33.7813, lng: -118.1135 },
  { id: 'engineering-ecs', label: 'Engineering & Computer Science (ECS)', lat: 33.7835, lng: -118.1103 },
  { id: 'north-campus', label: 'North Campus / Pyramid', lat: 33.7873, lng: -118.1144 },
];

/** Farther than this from every zone means the student isn't on campus. */
const ON_CAMPUS_METERS = 1200;

const INITIAL_FOOD_OPTIONS: FoodOption[] = [
  {
    id: 'bb-1',
    name: 'Beach Bites: Leftover Catering @ USU Ballroom',
    type: 'Beach Bites',
    zoneId: 'usu',
    locationLabel: 'USU East Patio',
    distanceMeters: 85,
    expiresAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
    description: 'Free boxed Mediterranean wraps, fruit cups, and bottled water for CSULB students.',
    perksOrHours: 'Claim while supplies last',
  },
  {
    id: 'bb-expired-1',
    name: 'Beach Bites: Morning Pastries @ Library Plaza',
    type: 'Beach Bites',
    zoneId: 'library',
    locationLabel: 'Library North Steps',
    distanceMeters: 40,
    expiresAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(), // Expired -> filtered out (Ext 5a)
    description: 'Assorted bagels and coffee carafes.',
    perksOrHours: 'Expired',
  },
  {
    id: 'ft-1',
    name: 'Seoul Street Taco Truck',
    type: 'Food Truck',
    zoneId: 'engineering-ecs',
    locationLabel: 'ECS Courtyard Curb',
    distanceMeters: 120,
    description: 'Korean BBQ tacos, loaded fries, and citrus refresher.',
    perksOrHours: '11:00 AM – 2:30 PM',
  },
  {
    id: 'rest-1',
    name: 'Outpost Grill & Coffee',
    type: 'Restaurant',
    zoneId: 'horn-center',
    locationLabel: 'Horn Center Ground Level',
    distanceMeters: 95,
    description: 'Breakfast burritos, iced lattes, and grab-and-go sandwiches.',
    perksOrHours: '7:30 AM – 5:00 PM',
  },
];

const INITIAL_STUDY_SPOTS: StudySpot[] = [
  {
    id: 'university-library',
    name: 'University Library',
    zoneId: 'library',
    floorOrArea: 'Floors 1–4 Quiet & Group Zones',
    occupancyPercent: 68,
    crowdLevel: 'Moderate',
    lastUpdated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    notes: '4th floor has open individual desks; 2nd floor group tables filling up.',
  },
  {
    id: 'horn-center',
    name: 'Horn Center',
    zoneId: 'horn-center',
    floorOrArea: 'Undergraduate Success & Study Labs',
    occupancyPercent: 34,
    crowdLevel: 'Quiet',
    lastUpdated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    notes: 'Plenty of seating and power outlets available.',
  },
  {
    id: 'usu',
    name: 'USU',
    zoneId: 'usu',
    floorOrArea: 'Student Union Lounges & Study Nooks',
    occupancyPercent: 89,
    crowdLevel: 'Busy',
    lastUpdated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    notes: 'High foot traffic near dining and lounge areas.',
  },
];

function metersBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Nearest campus zone to a point, with the distance in meters. */
export function findNearestZone(lat: number, lng: number): { zone: CampusZone; distanceMeters: number } {
  let best = CAMPUS_ZONES[0];
  let bestDist = Infinity;
  for (const z of CAMPUS_ZONES) {
    const d = metersBetween(lat, lng, z.lat, z.lng);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return { zone: best, distanceMeters: Math.round(bestDist) };
}

export function isOnCampus(distanceToNearestZone: number): boolean {
  return distanceToNearestZone <= ON_CAMPUS_METERS;
}

export async function detectStudentZone(): Promise<{
  zone: CampusZone;
  source: 'gps' | 'manual';
  errorMessage?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      zone: CAMPUS_ZONES[0],
      source: 'manual',
      errorMessage: 'Location service unavailable on this device. Select a campus zone manually.',
    };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const matched = findNearestZone(pos.coords.latitude, pos.coords.longitude);
        if (!isOnCampus(matched.distanceMeters)) {
          resolve({
            zone: CAMPUS_ZONES[0],
            source: 'manual',
            errorMessage: "You don't seem to be on campus right now. Choose a campus zone manually.",
          });
          return;
        }
        resolve({ zone: matched.zone, source: 'gps' });
      },
      () => {
        resolve({
          zone: CAMPUS_ZONES[0],
          source: 'manual',
          errorMessage: 'Location access denied or unavailable. Choose your location manually.',
        });
      },
      { timeout: 4000, maximumAge: 60000 }
    );
  });
}

export async function fetchNearbyFoodAndBeachBites(
  zoneId: CampusZoneId,
  onlyBeachBites = false
): Promise<FoodOption[]> {
  try {
    const res = await fetch(`/api/v1/food-alerts?zoneId=${encodeURIComponent(zoneId)}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.items)) {
        return filterActiveFood(data.items, zoneId, onlyBeachBites);
      }
    }
  } catch {
    // Fallback to local dataset during development
  }

  return filterActiveFood(INITIAL_FOOD_OPTIONS, zoneId, onlyBeachBites);
}

/**
 * Active food elsewhere on campus, for when the student's own area has nothing.
 * Returns [] if the server can't be reached (no sample data, so nothing fake is shown).
 */
export async function fetchFoodElsewhere(excludeZoneId: CampusZoneId, onlyBeachBites = false): Promise<FoodOption[]> {
  try {
    const res = await fetch('/api/v1/food-alerts?zoneId=all');
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data.items)) return [];
    const now = Date.now();
    const from = CAMPUS_ZONES.find((z) => z.id === excludeZoneId);
    return (data.items as FoodOption[])
      .filter(
        (item) =>
          item.zoneId !== excludeZoneId &&
          (!onlyBeachBites || item.type === 'Beach Bites') &&
          !(item.type === 'Beach Bites' && item.expiresAt && new Date(item.expiresAt).getTime() <= now)
      )
      .map((item) => {
        const zone = CAMPUS_ZONES.find((z) => z.id === item.zoneId);
        const meters = from && zone ? Math.round(metersBetween(from.lat, from.lng, zone.lat, zone.lng)) : undefined;
        return { ...item, metersFromSelectedZone: meters };
      })
      // Closest first, so each area you pick shows a different order.
      .sort((a, b) => (a.metersFromSelectedZone ?? Infinity) - (b.metersFromSelectedZone ?? Infinity));
  } catch {
    return [];
  }
}

function filterActiveFood(
  items: FoodOption[],
  zoneId: CampusZoneId,
  onlyBeachBites: boolean
): FoodOption[] {
  const now = Date.now();
  return items
    .filter((item) => {
      // Extension 5a: remove expired Beach Bites alerts
      if (item.type === 'Beach Bites' && item.expiresAt) {
        if (new Date(item.expiresAt).getTime() <= now) return false;
      }
      if (onlyBeachBites && item.type !== 'Beach Bites') return false;
      return item.zoneId === zoneId;
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export async function fetchStudySpotCrowdedness(): Promise<StudySpot[]> {
  try {
    const res = await fetch('/api/v1/study-spots/crowdedness');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.spots) && data.spots.length > 0) {
        return data.spots;
      }
    }
  } catch {
    // Fallback to local dataset during development
  }

  return INITIAL_STUDY_SPOTS;
}

// ---------------- UC #10: verified study spot check-in ----------------

/** One fresh location reading. Rejects with a readable message. */
export function getDevicePosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Location is not available on this device.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (err) => {
      reject(
        new Error(
          err.code === err.PERMISSION_DENIED
            ? 'Allow location access for this site to verify you are in the building.'
            : 'Could not get your location. Try again near a window or with Wi-Fi on.'
        )
      );
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  });
}

/**
 * Reads the student's location once, sends it with the report, and returns the
 * spot's updated crowd level. The server checks the location against the
 * building and does not store it.
 */
export async function submitStudySpotCheckIn(spotId: string, crowdLevel: ReportedCrowdLevel): Promise<StudySpot> {
  const pos = await getDevicePosition();
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('sso_token') : null;
  const res = await fetch(`/api/v1/study-spots/${encodeURIComponent(spotId)}/check-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({
      crowdLevel,
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not send your report.');
  return data.spot as StudySpot;
}

// ---------------- UC #9: post a Beach Bites / food alert ----------------

export interface NewFoodAlert {
  name: string;
  type: FoodOption['type'];
  zoneId: CampusZoneId;
  locationLabel: string;
  description: string;
  expiresInMinutes: number;
}

export async function postFoodAlert(input: NewFoodAlert): Promise<{ alert: FoodOption; notified: number }> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('sso_token') : null;
  if (!token) throw new Error('Sign in to post a food alert.');
  const res = await fetch('/api/v1/food-alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not post the food alert.');
  return data;
}
