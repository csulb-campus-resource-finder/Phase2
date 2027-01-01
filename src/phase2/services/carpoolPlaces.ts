// src/phase2/services/carpoolPlaces.ts
// UC #11: decides whether two carpool routes are close enough to share a ride.
// Students type places freely ("Torrance", "90501", "Gardena", "CSULB ECS"), so we look up
// approximate city centers and compare distances instead of only comparing words.
import { distanceMeters, resolveBuilding } from './campusPlaces';

export interface KnownPlace {
  name: string;
  lat: number;
  lng: number;
  /** ZIP codes, or ZIP prefixes ending in "*", that belong to this place. */
  zips?: string[];
  /** Other names students use for it. */
  alt?: string[];
}

/** Two origins this close (city center to city center) count as the same pick-up area. */
export const PICKUP_RADIUS_KM = 10;

// Approximate city/neighborhood centers around CSULB (good to ~1–2 km, enough for carpooling).
export const KNOWN_PLACES: KnownPlace[] = [
  { name: 'Long Beach', lat: 33.7701, lng: -118.1937, zips: ['9080*', '9081*'], alt: ['lb', 'downtown long beach'] },
  { name: 'Belmont Shore', lat: 33.7586, lng: -118.1386, alt: ['belmont heights'] },
  { name: 'Naples', lat: 33.7539, lng: -118.1196 },
  { name: 'Bixby Knolls', lat: 33.8361, lng: -118.1911 },
  { name: 'North Long Beach', lat: 33.87, lng: -118.189 },
  { name: 'Signal Hill', lat: 33.8044, lng: -118.1678, zips: ['90755'] },
  { name: 'Lakewood', lat: 33.8536, lng: -118.134, zips: ['90711', '90712', '90713', '90714', '90715'] },
  { name: 'Seal Beach', lat: 33.7414, lng: -118.1048, zips: ['90740'] },
  { name: 'Los Alamitos', lat: 33.8031, lng: -118.0726, zips: ['90720', '90721'] },
  { name: 'Rossmoor', lat: 33.7856, lng: -118.0817 },
  { name: 'Cypress', lat: 33.817, lng: -118.0373, zips: ['90630'] },
  { name: 'Hawaiian Gardens', lat: 33.8314, lng: -118.0728, zips: ['90716'] },
  { name: 'Cerritos', lat: 33.8583, lng: -118.0648, zips: ['90703'] },
  { name: 'Artesia', lat: 33.8658, lng: -118.0831, zips: ['90701', '90702'] },
  { name: 'La Palma', lat: 33.8464, lng: -118.0467, zips: ['90623'] },
  { name: 'Bellflower', lat: 33.8817, lng: -118.117, zips: ['90706', '90707'] },
  { name: 'Paramount', lat: 33.8895, lng: -118.1598, zips: ['90723'] },
  { name: 'Downey', lat: 33.9401, lng: -118.1332, zips: ['90239', '90240', '90241', '90242'] },
  { name: 'Norwalk', lat: 33.9022, lng: -118.0817, zips: ['90650', '90651', '90652'] },
  { name: 'Compton', lat: 33.8958, lng: -118.2201, zips: ['90220', '90221', '90222', '90223', '90224'] },
  { name: 'Lynwood', lat: 33.9303, lng: -118.2115, zips: ['90262'] },
  { name: 'South Gate', lat: 33.9547, lng: -118.212, zips: ['90280'] },
  { name: 'Carson', lat: 33.8317, lng: -118.282, zips: ['90745', '90746', '90747', '90749', '90810'] },
  { name: 'Wilmington', lat: 33.7803, lng: -118.2626, zips: ['90744', '90748'] },
  { name: 'Harbor City', lat: 33.79, lng: -118.299, zips: ['90710'] },
  { name: 'San Pedro', lat: 33.7361, lng: -118.2923, zips: ['90731', '90732', '90733'] },
  { name: 'Lomita', lat: 33.7922, lng: -118.3151, zips: ['90717'] },
  { name: 'Torrance', lat: 33.8358, lng: -118.3406, zips: ['90501', '90502', '90503', '90504', '90505', '90506', '90507', '90508', '90509', '90510'] },
  { name: 'Gardena', lat: 33.8883, lng: -118.309, zips: ['90247', '90248', '90249'] },
  { name: 'Lawndale', lat: 33.8872, lng: -118.3526, zips: ['90260'] },
  { name: 'Hawthorne', lat: 33.9164, lng: -118.3526, zips: ['90250', '90251'] },
  { name: 'Redondo Beach', lat: 33.8492, lng: -118.3884, zips: ['90277', '90278'], alt: ['redondo'] },
  { name: 'Hermosa Beach', lat: 33.8622, lng: -118.3995, zips: ['90254'], alt: ['hermosa'] },
  { name: 'Manhattan Beach', lat: 33.8847, lng: -118.4109, zips: ['90266', '90267'] },
  { name: 'El Segundo', lat: 33.9192, lng: -118.4165, zips: ['90245'] },
  { name: 'Inglewood', lat: 33.9617, lng: -118.3531, zips: ['90301', '90302', '90303', '90304', '90305'] },
  { name: 'Palos Verdes', lat: 33.7745, lng: -118.388, zips: ['90274', '90275'], alt: ['rancho palos verdes', 'palos verdes estates', 'rpv'] },
  { name: 'Buena Park', lat: 33.8675, lng: -117.9981, zips: ['90620', '90621', '90622'] },
  { name: 'La Mirada', lat: 33.9172, lng: -118.012, zips: ['90637', '90638'] },
  { name: 'Santa Fe Springs', lat: 33.9472, lng: -118.0853, zips: ['90670'] },
  { name: 'Whittier', lat: 33.9792, lng: -118.0328, zips: ['90601', '90602', '90603', '90604', '90605', '90606'] },
  { name: 'Pico Rivera', lat: 33.9831, lng: -118.0967, zips: ['90660'] },
  { name: 'Fullerton', lat: 33.8704, lng: -117.9242, zips: ['92831', '92832', '92833', '92835'] },
  { name: 'Anaheim', lat: 33.8366, lng: -117.9143, zips: ['92801', '92802', '92804', '92805', '92806', '92807', '92808'] },
  { name: 'Stanton', lat: 33.8025, lng: -117.9931, zips: ['90680'] },
  { name: 'Garden Grove', lat: 33.7743, lng: -117.938, zips: ['92840', '92841', '92843', '92844', '92845'] },
  { name: 'Westminster', lat: 33.7514, lng: -117.994, zips: ['92683'] },
  { name: 'Fountain Valley', lat: 33.7092, lng: -117.9536, zips: ['92708'] },
  { name: 'Huntington Beach', lat: 33.6595, lng: -117.9988, zips: ['92646', '92647', '92648', '92649'], alt: ['hb'] },
  { name: 'Santa Ana', lat: 33.7455, lng: -117.8677, zips: ['92701', '92703', '92704', '92705', '92706', '92707'] },
  { name: 'Costa Mesa', lat: 33.6411, lng: -117.9187, zips: ['92626', '92627'] },
  { name: 'Irvine', lat: 33.6846, lng: -117.8265, zips: ['92602', '92603', '92604', '92606', '92612', '92614', '92617', '92618', '92620'] },
  { name: 'Orange', lat: 33.7879, lng: -117.8531, zips: ['92865', '92866', '92867', '92868', '92869'] },
  { name: 'Los Angeles', lat: 34.0522, lng: -118.2437, alt: ['la', 'downtown la', 'dtla'] },
];

function normalize(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function zipMatches(zip: string, patterns: string[] = []): boolean {
  return patterns.some((p) => (p.endsWith('*') ? zip.startsWith(p.slice(0, -1)) : zip === p));
}

/** Finds the place a student typed. A 5-digit ZIP wins; otherwise the longest place name in the text. */
export function findPlace(text: string): KnownPlace | null {
  const raw = String(text ?? '');
  const zip = raw.match(/\b(9\d{4})\b/)?.[1];
  if (zip) {
    const byZip = KNOWN_PLACES.find((p) => zipMatches(zip, p.zips));
    if (byZip) return byZip;
  }
  const t = ` ${normalize(raw)} `;
  let best: KnownPlace | null = null;
  let bestLength = 0;
  for (const p of KNOWN_PLACES) {
    for (const name of [p.name, ...(p.alt ?? [])]) {
      const n = normalize(name);
      if (n.length > bestLength && t.includes(` ${n} `)) {
        best = p;
        bestLength = n.length;
      }
    }
  }
  return best;
}

/** True for anything on campus: "CSULB", "Cal State Long Beach", a building ("ECS", "University Library") or a lot ("G4"). */
export function isCampusPlace(text: string): boolean {
  const t = normalize(text);
  if (!t) return false;
  if (/\bcsulb\b|\bcal state long beach\b|\bcampus\b|\bbeach campus\b/.test(t)) return true;
  if (/\blot [a-z]?\d+\b|\b[eg]\d{1,2}\b|\bparking structure\b/.test(t)) return true;
  return Boolean(resolveBuilding(text));
}

/** Kilometres between two typed places, or null when either isn't recognised. */
export function placeDistanceKm(a: string, b: string): number | null {
  const pa = findPlace(a);
  const pb = findPlace(b);
  if (!pa || !pb) return null;
  return distanceMeters(pa, pb) / 1000;
}

function words(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((w) => w.length >= 3 && w !== 'csulb' && w !== 'lot');
}

/** Same place by wording: one contains the other, or they share a meaningful word ("Torrance", "90501"). */
export function wordsMatch(a: string, b: string): boolean {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return true;
  if (x.includes(y) || y.includes(x)) return true;
  const wy = new Set(words(y));
  return words(x).some((w) => wy.has(w));
}

/** Pick-up areas match when they are within PICKUP_RADIUS_KM, or (if we can't place them) share a word. */
export function originsMatch(a: string, b: string): boolean {
  const km = placeDistanceKm(a, b);
  if (km !== null) return km <= PICKUP_RADIUS_KM;
  return wordsMatch(a, b);
}

/** Drop-offs match when both are on campus (it is all walkable), or when they match like origins. */
export function destinationsMatch(a: string, b: string): boolean {
  if (isCampusPlace(a) && isCampusPlace(b)) return true;
  return originsMatch(a, b);
}
