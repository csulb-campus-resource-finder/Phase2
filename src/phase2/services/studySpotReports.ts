// src/phase2/services/studySpotReports.ts
// UC #10 – Live Study Spot Crowd-Density Verification.
// A student reports how crowded a study spot is. The report only counts if the
// student's device is inside that building's geofence at that moment. Only the
// spot, crowd level and time are stored – never the student's coordinates.

import { distanceMeters, getBuilding } from './campusPlaces';

export type ReportedCrowdLevel = 'Quiet' | 'Moderate' | 'Busy' | 'Full';
export const REPORTED_CROWD_LEVELS: ReportedCrowdLevel[] = ['Quiet', 'Moderate', 'Busy', 'Full'];

/** Reports older than this no longer count toward the live crowd level. */
export const REPORT_WINDOW_MINUTES = 45;
/** One report per student per spot in this many minutes. */
export const REPORT_COOLDOWN_MINUTES = 10;
/** Reports are deleted from the database after this many minutes. */
export const REPORT_RETENTION_MINUTES = 120;
/** Phone GPS can be off by a lot indoors; accept at most this much extra accuracy slack. */
const MAX_ACCURACY_SLACK_METERS = 75;

export interface StudySpotGeofence {
  spotId: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

function fence(spotId: string, buildingId: string, radiusMeters: number): StudySpotGeofence {
  const b = getBuilding(buildingId);
  if (!b) throw new Error(`Unknown building ${buildingId}`);
  return { spotId, name: b.name, lat: b.lat, lng: b.lng, radiusMeters };
}

// Spot ids match the study_spots table. Centers come from campusPlaces (OpenStreetMap).
export const STUDY_SPOT_GEOFENCES: StudySpotGeofence[] = [
  fence('university-library', 'lib', 90),
  fence('horn-center', 'horn', 80),
  fence('usu', 'usu', 80),
];

export function getGeofence(spotId: string): StudySpotGeofence | undefined {
  return STUDY_SPOT_GEOFENCES.find((g) => g.spotId === spotId);
}

export interface GeofenceCheck {
  inside: boolean;
  distanceMeters: number;
  allowedMeters: number;
}

export function checkGeofence(
  spotId: string,
  lat: number,
  lng: number,
  accuracyMeters?: number | null
): GeofenceCheck | null {
  const g = getGeofence(spotId);
  if (!g || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const slack = Math.min(Math.max(Number(accuracyMeters) || 0, 0), MAX_ACCURACY_SLACK_METERS);
  const distance = Math.round(distanceMeters({ lat, lng }, g));
  const allowed = g.radiusMeters + Math.round(slack);
  return { inside: distance <= allowed, distanceMeters: distance, allowedMeters: allowed };
}

export function isReportedCrowdLevel(value: unknown): value is ReportedCrowdLevel {
  return REPORTED_CROWD_LEVELS.includes(value as ReportedCrowdLevel);
}

const LEVEL_SCORE: Record<ReportedCrowdLevel, number> = { Quiet: 25, Moderate: 55, Busy: 80, Full: 97 };

export function levelFromPercent(percent: number): ReportedCrowdLevel {
  if (percent >= 90) return 'Full';
  if (percent >= 70) return 'Busy';
  if (percent >= 40) return 'Moderate';
  return 'Quiet';
}

export interface CrowdReport {
  crowdLevel: ReportedCrowdLevel;
  reportedAt: Date | string;
}

export interface CrowdAggregate {
  occupancyPercent: number;
  crowdLevel: ReportedCrowdLevel;
  reportCount: number;
  lastReportAt: string;
}

/**
 * Combines recent verified reports into one crowd level. Newer reports count
 * more: a report's weight falls from 1 (just now) to 0.1 (end of the window).
 * Returns null when there are no reports inside the window.
 */
export function aggregateReports(
  reports: CrowdReport[],
  now: Date = new Date(),
  windowMinutes = REPORT_WINDOW_MINUTES
): CrowdAggregate | null {
  const windowMs = windowMinutes * 60_000;
  let weighted = 0;
  let totalWeight = 0;
  let count = 0;
  let latest = 0;

  for (const r of reports) {
    if (!isReportedCrowdLevel(r.crowdLevel)) continue;
    const at = new Date(r.reportedAt).getTime();
    const age = now.getTime() - at;
    if (!Number.isFinite(at) || age < 0 || age > windowMs) continue;
    const weight = Math.max(0.1, 1 - age / windowMs);
    weighted += LEVEL_SCORE[r.crowdLevel] * weight;
    totalWeight += weight;
    count += 1;
    latest = Math.max(latest, at);
  }

  if (count === 0) return null;
  const percent = Math.round(weighted / totalWeight);
  return {
    occupancyPercent: percent,
    crowdLevel: levelFromPercent(percent),
    reportCount: count,
    lastReportAt: new Date(latest).toISOString(),
  };
}
