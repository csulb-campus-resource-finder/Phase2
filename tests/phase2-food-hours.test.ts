// Food trucks and restaurants only show while open (Long Beach time).
import { describe, expect, test } from '@jest/globals';
import { isOpenNow, campusMinutesNow } from '../src/phase2/services/foodHours';

// 2026-12-29 is in winter, so Long Beach is UTC-8.
const at = (hhmm: string) => new Date(`2026-12-29T${hhmm}:00-08:00`);

describe('food opening hours', () => {
  test('reads Long Beach time whatever the server time zone is', () => {
    expect(campusMinutesNow(at('15:25'))).toBe(15 * 60 + 25);
    expect(campusMinutesNow(at('00:05'))).toBe(5);
  });

  test('a lunch truck is closed after 2:30 PM', () => {
    expect(isOpenNow('11:00 AM – 2:30 PM', at('12:00'))).toBe(true);
    expect(isOpenNow('11:00 AM – 2:30 PM', at('15:25'))).toBe(false);
    expect(isOpenNow('11:00 AM – 2:30 PM', at('10:59'))).toBe(false);
  });

  test('handles hyphens, missing minutes and hours past midnight', () => {
    expect(isOpenNow('7:30 AM - 5:00 PM', at('16:59'))).toBe(true);
    expect(isOpenNow('8 PM – 1 AM', at('00:30'))).toBe(true);
    expect(isOpenNow('8 PM – 1 AM', at('13:00'))).toBe(false);
    expect(isOpenNow('12:00 PM – 1:00 PM', at('12:30'))).toBe(true);
  });

  test('text without hours is treated as unknown, not closed', () => {
    expect(isOpenNow('See details', at('12:00'))).toBeNull();
    expect(isOpenNow('Claim while supplies last', at('12:00'))).toBeNull();
  });
});
