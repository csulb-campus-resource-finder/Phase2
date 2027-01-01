// src/phase2/services/foodHours.ts
// Opening hours for food trucks and restaurants, in campus (Long Beach) time.
// Used by GET /api/v1/food-alerts so closed places don't show up.

const HOURS_PATTERN =
  /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–—-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i;

function toMinutes(hour: string, minute: string | undefined, ampm: string): number {
  let h = Number(hour) % 12;
  if (ampm.toUpperCase() === 'PM') h += 12;
  return h * 60 + Number(minute ?? 0);
}

/** Minutes since midnight on campus (Long Beach time), whatever time zone the server runs in. */
export function campusMinutesNow(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);

  return hour * 60 + minute;
}

/**
 * Reads hours like "11:00 AM – 2:30 PM" and says whether the place is open now.
 * Returns null when the text has no hours (for example "See details").
 */
export function isOpenNow(hoursText: string | null | undefined, now: Date = new Date()): boolean | null {
  const m = HOURS_PATTERN.exec(String(hoursText ?? ''));
  if (!m) return null;

  const open = toMinutes(m[1], m[2], m[3]);
  const close = toMinutes(m[4], m[5], m[6]);
  const current = campusMinutesNow(now);

  // Hours that run past midnight, e.g. 8:00 PM – 1:00 AM.
  return close > open
    ? current >= open && current < close
    : current >= open || current < close;
}
