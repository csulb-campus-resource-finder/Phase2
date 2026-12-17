// src/phase2/services/campusPlaces.ts
// Shared CSULB building + parking data used by the server (UC #8 telemetry) and the
// Campus Life dashboard (UC #7 route details, UC #8 destination filter).
// Coordinates match the pins in src/frontend/CampusMap.tsx.

export interface CampusBuilding {
  id: string;
  name: string;
  lat: number;
  lng: number;
  aliases: string[]; // codes students type in schedules, e.g. "ECS", "BH", "PH1"
}

export const CAMPUS_BUILDINGS: CampusBuilding[] = [
  { id: 'lib', name: 'University Library', lat: 33.7771, lng: -118.1148, aliases: ['LIB', 'LIBRARY', 'UNIVERSITY LIBRARY'] },
  { id: 'usu', name: 'University Student Union (USU)', lat: 33.7813, lng: -118.1135, aliases: ['USU', 'STUDENT UNION'] },
  { id: 'ecs', name: 'Engineering & Computer Science (ECS)', lat: 33.7835, lng: -118.1103, aliases: ['ECS', 'EN2', 'EN3', 'ENGINEERING'] },
  { id: 'vec', name: 'Vivian Engineering Center (VEC)', lat: 33.7828, lng: -118.1104, aliases: ['VEC'] },
  { id: 'horn', name: 'Horn Center', lat: 33.7833, lng: -118.1141, aliases: ['HC', 'HORN', 'HORN CENTER', 'UHC'] },
  { id: 'brotman', name: 'Brotman Hall', lat: 33.7827, lng: -118.115, aliases: ['BH', 'BROTMAN'] },
  { id: 'peterson', name: 'Peterson Hall 1 (PH1)', lat: 33.7789, lng: -118.1125, aliases: ['PH1', 'PH2', 'PETERSON'] },
  { id: 'hsci', name: 'Hall of Science (HSCI)', lat: 33.7798, lng: -118.1125, aliases: ['HSCI', 'HALL OF SCIENCE'] },
  { id: 'cob', name: 'College of Business (COB)', lat: 33.7841, lng: -118.1161, aliases: ['COB', 'BUSINESS'] },
  { id: 'srwc', name: 'Student Recreation & Wellness Center', lat: 33.7852, lng: -118.1091, aliases: ['SRWC', 'REC CENTER'] },
  { id: 'pyramid', name: 'Walter Pyramid', lat: 33.7873, lng: -118.1144, aliases: ['PYR', 'PYRAMID'] },
];

export function getBuilding(id: string): CampusBuilding | undefined {
  return CAMPUS_BUILDINGS.find((b) => b.id === id);
}

/** Matches free text like "ECS 302", "University Library 4F" or "BH-226" to a building. */
export function resolveBuilding(text: unknown): CampusBuilding | undefined {
  const upper = String(text ?? '').toUpperCase();
  if (!upper.trim()) return undefined;
  const tokens = upper.split(/[^A-Z0-9]+/).filter(Boolean);
  // Prefer an exact code match ("ECS"), then a longer alias contained in the text ("UNIVERSITY LIBRARY").
  for (const b of CAMPUS_BUILDINGS) {
    if (b.aliases.some((a) => !a.includes(' ') && tokens.includes(a))) return b;
  }
  for (const b of CAMPUS_BUILDINGS) {
    if (b.aliases.some((a) => a.includes(' ') && upper.includes(a))) return b;
  }
  return undefined;
}

export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Average walking pace on campus paths (~80 m per minute), at least 1 minute. */
export function walkMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / 80));
}

export function googleWalkingDirectionsUrl(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=walking`;
}

// --- UC #8: Parking lots & structures ---------------------------------------------------
export type CongestionStatus = 'Green' | 'Yellow' | 'Red';
export type ParkingDataSource = 'live' | 'cached' | 'historical';

export interface ParkingLotInfo {
  id: string;
  name: string;
  zone: string;
  lat: number;
  lng: number;
  capacity: number;
  peakFill: number; // share of the lot that fills at the busiest hour (0–1)
}

// Lot and building positions: OpenStreetMap (© OpenStreetMap contributors, ODbL).
export const PARKING_LOTS: ParkingLotInfo[] = [
  { id: 'g1', name: 'G1 Parking Lot', zone: 'West', lat: 33.7817, lng: -118.1192, capacity: 400, peakFill: 0.95 },
  { id: 'g2', name: 'G2 Parking Lot', zone: 'North / West', lat: 33.7839, lng: -118.1208, capacity: 650, peakFill: 0.9 },
  { id: 'g3', name: 'G3 Parking Lot', zone: 'Central / West', lat: 33.7829, lng: -118.1173, capacity: 300, peakFill: 0.98 },
  { id: 'g4', name: 'G4 Parking Lot', zone: 'North / West', lat: 33.7844, lng: -118.1184, capacity: 500, peakFill: 0.94 },
  { id: 'g6', name: 'G6 Parking Lot', zone: 'North', lat: 33.7849, lng: -118.1174, capacity: 550, peakFill: 0.8 },
  { id: 'palo-verde-structure', name: 'Palo Verde North Parking Structure', zone: 'North / East', lat: 33.7872, lng: -118.1094, capacity: 1200, peakFill: 0.86 },
];

export interface ParkingLotTelemetry {
  id: string;
  name: string;
  zone: string;
  lat: number;
  lng: number;
  occupancyPercent: number;
  estimatedSpots: number;
  status: CongestionStatus;
}

// Share of peak demand by hour of day on a class day (index = hour 0–23).
const WEEKDAY_CURVE = [
  0.03, 0.02, 0.02, 0.02, 0.02, 0.05, 0.12, 0.38, 0.72, 0.92, 1, 1,
  0.97, 0.93, 0.86, 0.72, 0.58, 0.48, 0.52, 0.46, 0.32, 0.16, 0.08, 0.05,
];

export function congestionStatus(occupancyPercent: number): CongestionStatus {
  if (occupancyPercent >= 90) return 'Red';
  if (occupancyPercent >= 70) return 'Yellow';
  return 'Green';
}

function toTelemetry(lot: ParkingLotInfo, occupancyPercent: number): ParkingLotTelemetry {
  const pct = Math.max(0, Math.min(100, Math.round(occupancyPercent)));
  return {
    id: lot.id,
    name: lot.name,
    zone: lot.zone,
    lat: lot.lat,
    lng: lot.lng,
    occupancyPercent: pct,
    estimatedSpots: Math.max(0, Math.round(lot.capacity * (1 - pct / 100))),
    status: congestionStatus(pct),
  };
}

/** UC #8 ext. 2a: typical (historical average) occupancy for this day of week and time. */
export function historicalParkingSnapshot(at: Date = new Date()): ParkingLotTelemetry[] {
  const weekend = at.getDay() === 0 || at.getDay() === 6;
  const hour = at.getHours();
  const next = WEEKDAY_CURVE[(hour + 1) % 24];
  const curve = WEEKDAY_CURVE[hour] + (next - WEEKDAY_CURVE[hour]) * (at.getMinutes() / 60);
  return PARKING_LOTS.map((lot) => toTelemetry(lot, lot.peakFill * curve * (weekend ? 0.25 : 1) * 100));
}

/**
 * Simulated live sensor reading: historical average plus a small, steady variation.
 * Replace with real sensor data when CSULB Parking & Transportation provides a feed.
 */
export function simulatedLiveParkingSnapshot(at: Date = new Date()): ParkingLotTelemetry[] {
  const base = historicalParkingSnapshot(at);
  const minuteOfDay = at.getHours() * 60 + at.getMinutes();
  return base.map((lot, i) => {
    const info = PARKING_LOTS[i];
    const variation = Math.sin((minuteOfDay + i * 37) / 23) * 4;
    return toTelemetry(info, lot.occupancyPercent + variation);
  });
}

export interface RankedLot extends ParkingLotTelemetry {
  walkMeters: number;
  walkMinutes: number;
}

export function rankLotsForDestination(
  lots: ParkingLotTelemetry[],
  destination: { lat: number; lng: number },
  sortBy: 'congestion' | 'distance'
): RankedLot[] {
  const ranked = lots.map((lot) => {
    const meters = distanceMeters(lot, destination);
    return { ...lot, walkMeters: meters, walkMinutes: walkMinutes(meters) };
  });
  return ranked.sort((a, b) =>
    sortBy === 'distance'
      ? a.walkMeters - b.walkMeters || a.occupancyPercent - b.occupancyPercent
      : a.occupancyPercent - b.occupancyPercent || a.walkMeters - b.walkMeters
  );
}

/** UC #8 ext. 3a: nearest lot to the destination that is not full. */
export function findOverflowLot(
  fullLotId: string,
  lots: ParkingLotTelemetry[],
  destination: { lat: number; lng: number }
): RankedLot | undefined {
  return rankLotsForDestination(
    lots.filter((l) => l.id !== fullLotId && l.occupancyPercent < 90),
    destination,
    'distance'
  )[0];
}