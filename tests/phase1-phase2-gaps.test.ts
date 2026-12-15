// Phase 1 (UC #1, #3, #5) and Phase 2 (UC #7, #8) logic added to close requirement gaps.
import { describe, expect, test } from '@jest/globals';
import { checkPasswordStrength, checkUsername } from '../src/phase1/auth/passwordPolicy.js';
import { CATALOG, mergeCachedCourses, searchCatalog } from '../src/phase1/backend/courseCatalog.js';
import {
  PARKING_LOTS,
  findOverflowLot,
  historicalParkingSnapshot,
  rankLotsForDestination,
  resolveBuilding,
  getBuilding,
} from '../src/phase2/services/campusPlaces.js';
import {
  SAMPLE_CLASSES,
  activityFitsBreak,
  buildDayTimeline,
  eventsToActivities,
  getOpenWindows,
  getRouteDetails,
} from '../src/phase2/services/CampusIntelligenceService.js';

describe('UC #1 sign-up rules', () => {
  test('password needs 8+ characters, a letter and a number (ext. 4c)', () => {
    expect(checkPasswordStrength('short1')).toMatch(/8 characters/);
    expect(checkPasswordStrength('allletters')).toMatch(/number/);
    expect(checkPasswordStrength('beach2026')).toBeNull();
  });
  test('username length and characters', () => {
    expect(checkUsername('ab')).toMatch(/3–30/);
    expect(checkUsername('nadhirah<script>')).toMatch(/letters, numbers/);
    expect(checkUsername('Nadhirah M')).toBeNull();
  });
});

describe('UC #3 course catalog', () => {
  test('finds a course by code with or without the space, or by title words', () => {
    expect(searchCatalog(CATALOG, 'cecs 323')[0].code).toBe('CECS 323');
    expect(searchCatalog(CATALOG, 'CECS323')[0].code).toBe('CECS 323');
    expect(searchCatalog(CATALOG, 'database').map((c) => c.code)).toContain('CECS 323');
  });
  test('filters by subject and returns nothing for unknown classes (ext. 1a)', () => {
    expect(searchCatalog(CATALOG, '', 'MATH').every((c) => c.subject === 'MATH')).toBe(true);
    expect(searchCatalog(CATALOG, 'underwater basket weaving')).toEqual([]);
  });
  test('merges OCR/.ics imported courses without duplicating catalog ones', () => {
    const merged = mergeCachedCourses(CATALOG, [
      { course_code: 'CECS 323', course_name: 'dup' },
      { course_code: 'ART 110', course_name: 'Drawing', days: ['Fri'], start_time: '09:00', end_time: '11:45', building: 'FA4', room: '100' },
    ]);
    expect(merged.length).toBe(CATALOG.length + 1);
    expect(merged.find((c) => c.code === 'ART 110')?.sections[0].days).toEqual(['Fri']);
  });
});

describe('UC #8 parking', () => {
  const ecs = getBuilding('ecs')!;
  test('typical weekday 10 AM is busier than 10 PM', () => {
    const morning = historicalParkingSnapshot(new Date(2026, 11, 14, 10, 0));
    const night = historicalParkingSnapshot(new Date(2026, 11, 14, 22, 0));
    expect(morning[0].occupancyPercent).toBeGreaterThan(night[0].occupancyPercent);
    expect(morning).toHaveLength(PARKING_LOTS.length);
  });
  test('sort by distance puts the closest lot to the destination first', () => {
    const lots = historicalParkingSnapshot(new Date(2026, 11, 14, 10, 0));
    const ranked = rankLotsForDestination(lots, ecs, 'distance');
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i].walkMeters).toBeGreaterThanOrEqual(ranked[i - 1].walkMeters);
    }
  });
  test('overflow suggestion skips full lots (ext. 3a)', () => {
    const lots = historicalParkingSnapshot(new Date(2026, 11, 14, 10, 0)).map((l) =>
      l.id === 'g6' ? { ...l, occupancyPercent: 40, status: 'Green' as const } : { ...l, occupancyPercent: 95, status: 'Red' as const }
    );
    expect(findOverflowLot('g4', lots, ecs)?.id).toBe('g6');
  });
});

describe('UC #7 timeline', () => {
  test('open windows are the gaps between classes from 8 AM to 6 PM', () => {
    const windows = getOpenWindows(SAMPLE_CLASSES, 'Mon/Wed');
    expect(windows.map((w) => [w.startMinutes, w.endMinutes])).toEqual([
      [480, 540],
      [615, 780],
      [855, 1080],
    ]);
  });
  test('break filter: activity must fit inside a break of the chosen length', () => {
    const act = { id: 'x', title: 'x', category: 'Workshop' as const, building: 'USU', day: 'Mon/Wed' as const, startMinutes: 645, endMinutes: 750 };
    expect(activityFitsBreak(act, SAMPLE_CLASSES, 120)).toBe(true); // 10:15–1:00 is 2h45m
    expect(activityFitsBreak(act, SAMPLE_CLASSES, 180)).toBe(false);
  });
  test('daily timeline mixes classes, open windows and activities in time order', () => {
    const items = buildDayTimeline(SAMPLE_CLASSES, [], 'Mon/Wed');
    expect(items.map((i) => i.kind)).toEqual(['open', 'class', 'open', 'class', 'open']);
  });
  test('route details walk from the previous class building to the event', () => {
    const act = { id: 'y', title: 'Lunch', category: 'Club Meetup' as const, building: 'University Library 4F', day: 'Mon/Wed' as const, startMinutes: 700, endMinutes: 760 };
    const route = getRouteDetails(act, SAMPLE_CLASSES);
    expect(route.from?.id).toBe('ecs');
    expect(route.to?.id).toBe('lib');
    expect(route.minutes).toBeGreaterThan(0);
    expect(route.directionsUrl).toContain('travelmode=walking');
  });
  test('campus events in the next two weeks become timeline activities', () => {
    const now = new Date(2026, 11, 14, 9, 0); // Monday
    const acts = eventsToActivities(
      [
        { id: 1, eventName: 'Hack Night', eventDate: new Date(2026, 11, 16, 18, 0).toISOString(), location: 'ECS 302' },
        { id: 2, eventName: 'Old', eventDate: new Date(2026, 10, 1).toISOString() },
        { id: 3, eventName: 'Weekend', eventDate: new Date(2026, 11, 19, 12, 0).toISOString() },
      ],
      now
    );
    expect(acts.map((a) => a.title)).toEqual(['Hack Night']);
    expect(acts[0].day).toBe('Mon/Wed');
    expect(resolveBuilding(acts[0].building)?.id).toBe('ecs');
  });
});
