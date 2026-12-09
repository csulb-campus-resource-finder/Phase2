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
}

export type CrowdLevel = 'Quiet' | 'Moderate' | 'Busy' | 'Full' | 'Unavailable';

export interface StudySpot {
  id: 'university-library' | 'horn-center' | 'usu';
  name: string;
  zoneId: CampusZoneId;
  floorOrArea: string;
  occupancyPercent: number | null;
  crowdLevel: CrowdLevel;
  lastUpdated: string | null;
  notes?: string;
}

export const CAMPUS_ZONES: CampusZone[] = [
  { id: 'library', label: 'University Library', lat: 33.7776, lng: -118.1145 },
  { id: 'horn-center', label: 'Horn Center (UHC)', lat: 33.7794, lng: -118.1132 },
  { id: 'usu', label: 'University Student Union (USU)', lat: 33.7802, lng: -118.1149 },
  { id: 'engineering-ecs', label: 'Engineering & Computer Science (ECS)', lat: 33.7824, lng: -118.1125 },
  { id: 'north-campus', label: 'North Campus / Pyramid', lat: 33.7875, lng: -118.1182 },
];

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

function findNearestZone(lat: number, lng: number): CampusZone {
  let best = CAMPUS_ZONES[0];
  let bestDist = Infinity;
  for (const z of CAMPUS_ZONES) {
    const d = Math.hypot(z.lat - lat, z.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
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
        resolve({ zone: matched, source: 'gps' });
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
