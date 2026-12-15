import { describe, expect, test } from '@jest/globals';
import {
  SAMPLE_ACTIVITIES,
  SAMPLE_CLASSES,
  coursesToClassBlocks,
  formatMinutes,
  hasClassConflict,
  parseTimeToMinutes,
} from '../src/phase2/services/CampusIntelligenceService.js';

describe('Phase 2 – UC #7 schedule-synced timeline', () => {
  test('formats minutes as 12-hour time', () => {
    expect(formatMinutes(540)).toBe('9:00 AM');
    expect(formatMinutes(780)).toBe('1:00 PM');
    expect(formatMinutes(0)).toBe('12:00 AM');
  });

  test('parses 12-hour and 24-hour times', () => {
    expect(parseTimeToMinutes('10:00 AM')).toBe(600);
    expect(parseTimeToMinutes('1:15pm')).toBe(795);
    expect(parseTimeToMinutes('13:15')).toBe(795);
    expect(parseTimeToMinutes('12:30 AM')).toBe(30);
    expect(parseTimeToMinutes('not a time')).toBeNull();
  });

  test('flags activities that overlap a class and allows ones in open breaks', () => {
    const byId = Object.fromEntries(SAMPLE_ACTIVITIES.map((a) => [a.id, a]));
    expect(hasClassConflict(byId['act-1'], SAMPLE_CLASSES)).toBeUndefined();
    expect(hasClassConflict(byId['act-2'], SAMPLE_CLASSES)?.courseCode).toBe('CECS 457');
    expect(hasClassConflict(byId['act-3'], SAMPLE_CLASSES)).toBeUndefined();
  });

  test('converts /api/schedules/my-schedule rows into class blocks per day group', () => {
    const blocks = coursesToClassBlocks([
      { code: 'CECS 343', name: 'Software Eng', days: ['Tue', 'Thu'], startTime: '12:30 PM', endTime: '1:45 PM', building: 'ECS', room: '308' },
      { code: 'BAD', days: ['Mon'], startTime: 'nope', endTime: '1:00 PM' },
    ]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ courseCode: 'CECS 343', day: 'Tue/Thu', startMinutes: 750, endMinutes: 825, building: 'ECS 308' });
    const lunch = SAMPLE_ACTIVITIES.find((a) => a.id === 'act-4')!;
    expect(hasClassConflict(lunch, blocks)?.courseCode).toBe('CECS 343');
  });
});
