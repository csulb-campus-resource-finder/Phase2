// src/components/carpoolUi.ts
// Shared look and text helpers for the Carpool Hub (UC #11).
import type React from 'react';
import type { CarpoolPost, CarpoolRequestStatus } from '../phase2/services/carpool.service';

export const C = {
  navy: '#002B49',
  navySoft: '#E6EEF5',
  gold: '#FFC72C',
  goldSoft: '#FFF7DB',
  ink: '#0F172A',
  text: '#334155',
  muted: '#64748B',
  faint: '#94A3B8',
  line: '#E2E8F0',
  surface: '#FFFFFF',
  canvas: '#F8FAFC',
  green: '#047857',
  greenSoft: '#ECFDF5',
  red: '#B91C1C',
  redSoft: '#FEF2F2',
  amber: '#B45309',
  amberSoft: '#FFFBEB',
  blue: '#1D4ED8',
  blueSoft: '#EFF6FF',
};

export const FONT = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export const panel: React.CSSProperties = {
  background: C.surface,
  border: `1px solid ${C.line}`,
  borderRadius: '16px',
  padding: '22px',
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
};

export const sectionTitle: React.CSSProperties = {
  margin: 0,
  fontSize: '22px',
  fontWeight: 700,
  color: C.ink,
  letterSpacing: '-0.01em',
};

export const fieldLabel: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  fontSize: '14px',
  fontWeight: 600,
  color: C.text,
};

export const fieldInput: React.CSSProperties = {
  height: '48px',
  padding: '0 14px',
  borderRadius: '10px',
  border: `1px solid ${C.line}`,
  background: C.surface,
  fontSize: '16px',
  color: C.ink,
  fontFamily: FONT,
  boxSizing: 'border-box',
  width: '100%',
  outline: 'none',
};

export const primaryButton = (disabled = false): React.CSSProperties => ({
  height: '46px',
  padding: '0 20px',
  borderRadius: '10px',
  border: 'none',
  background: C.navy,
  color: '#FFFFFF',
  fontSize: '16px',
  fontWeight: 600,
  fontFamily: FONT,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.55 : 1,
  whiteSpace: 'nowrap',
});

export const secondaryButton = (disabled = false): React.CSSProperties => ({
  height: '42px',
  padding: '0 16px',
  borderRadius: '10px',
  border: `1px solid ${C.line}`,
  background: C.surface,
  color: C.ink,
  fontSize: '15px',
  fontWeight: 600,
  fontFamily: FONT,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.55 : 1,
  whiteSpace: 'nowrap',
});

export const pill = (bg: string, fg: string): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '3px 10px',
  borderRadius: '999px',
  background: bg,
  color: fg,
  fontSize: '14px',
  fontWeight: 600,
  lineHeight: 1.5,
  whiteSpace: 'nowrap',
});

export function segmented(active: boolean): React.CSSProperties {
  return {
    flex: 1,
    height: '40px',
    padding: '0 12px',
    border: 'none',
    borderRadius: '8px',
    background: active ? C.surface : 'transparent',
    color: active ? C.ink : C.muted,
    boxShadow: active ? '0 1px 3px rgba(15, 23, 42, 0.12)' : 'none',
    fontSize: '15px',
    fontWeight: 600,
    fontFamily: FONT,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  };
}

export const segmentedTrack: React.CSSProperties = {
  display: 'flex',
  gap: '2px',
  padding: '3px',
  borderRadius: '10px',
  background: '#F1F5F9',
};

// ---------------- text helpers ----------------

/** "2026-12-03" → Date at local midnight (not UTC). */
function localDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** "2026-12-03" → "Thu, Dec 3" (adds the year when it isn't this year). */
export function formatRideDate(iso: string): string {
  const d = localDate(iso);
  if (!d) return iso || '—';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** "08:00", "8:00 AM" or "13:30" → minutes after midnight. */
export function timeToMinutes(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec((value || '').trim());
  if (!m) return null;
  let h = Number(m[1]) % 24;
  const min = Number(m[2]);
  if (m[3]) {
    h = h % 12;
    if (m[3].toUpperCase() === 'PM') h += 12;
  }
  return h * 60 + min;
}

/** "08:00" or "08:00 AM" → "8:00 AM". */
export function formatRideTime(value: string): string {
  const mins = timeToMinutes(value);
  if (mins === null) return value || '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function rideStartsAt(post: Pick<CarpoolPost, 'departureDate' | 'departureTime'>): number {
  const d = localDate(post.departureDate);
  if (!d) return Number.POSITIVE_INFINITY;
  return d.getTime() + (timeToMinutes(post.departureTime) ?? 0) * 60_000;
}

export function isPastRide(post: Pick<CarpoolPost, 'departureDate' | 'departureTime'>, now = Date.now()): boolean {
  return rideStartsAt(post) < now;
}

/**
 * Cleans the name for display. The ✓ badge comes from the account (post.verified, set by the
 * server for CSULB emails), never from the name, so typing "(Verified CSULB)" earns nothing.
 */
export function splitDisplayName(displayName: string, verified = false): { name: string; verified: boolean } {
  const name = (displayName || 'CSULB Student').replace(/\(\s*verified[^)]*\)/gi, '').trim();
  return { name: name || 'CSULB Student', verified: Boolean(verified) };
}

export function initials(name: string): string {
  const parts = name.replace(/[^A-Za-z\s.]/g, ' ').split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function postedOn(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return `Posted ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

export const STATUS_STYLE: Record<CarpoolRequestStatus, { label: string; bg: string; fg: string }> = {
  PENDING: { label: 'Waiting for reply', bg: C.amberSoft, fg: C.amber },
  ACCEPTED: { label: 'Confirmed', bg: C.greenSoft, fg: C.green },
  DECLINED: { label: 'Declined', bg: C.redSoft, fg: C.red },
  CANCELLED: { label: 'Cancelled', bg: '#F1F5F9', fg: C.muted },
};
