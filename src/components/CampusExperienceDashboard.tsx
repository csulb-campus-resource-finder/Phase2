// src/components/CampusExperienceDashboard.tsx
// Phase 2 – Campus Life tab: UC #7 (schedule-synced timeline), UC #8 (parking traffic),
// UC #12 (community & engagement actions). Carpool (UC #11) stays in the Carpool tab.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  COMMUNITY_ACTION_LABELS,
  COMMUNITY_ACTION_POINTS,
  ClassBlock,
  CommunityActionRecord,
  CommunityActionType,
  CommunityActivity,
  DAY_GROUPS,
  DayGroup,
  ParkingDataSource,
  ParkingLotTelemetry,
  SAMPLE_ACTIVITIES,
  SAMPLE_CLASSES,
  ScheduleSource,
  TransitArrival,
  activityFitsBreak,
  buildDayTimeline,
  dayGroupForDate,
  fetchCampusEventActivities,
  fetchMyClassBlocks,
  fetchParkingTelemetry,
  fetchTransitArrivals,
  findNextClass,
  formatMinutes,
  getRouteDetails,
  hasClassConflict,
} from '../phase2/services/CampusIntelligenceService';
import {
  CAMPUS_BUILDINGS,
  CongestionStatus,
  findOverflowLot,
  rankLotsForDestination,
} from '../phase2/services/campusPlaces';
import { ParkingGoogleMap } from './ParkingGoogleMap';

const NAVY = '#002B49';
const GOLD = '#FFC72C';

function getCongestionColors(status: CongestionStatus): React.CSSProperties {
  if (status === 'Green') return { background: '#DCFCE7', color: '#166534' };
  if (status === 'Yellow') return { background: '#FEF9C3', color: '#854D0E' };
  return { background: '#FEE2E2', color: '#991B1B' };
}

const STATUS_DOT: Record<CongestionStatus, string> = { Green: '#16A34A', Yellow: '#CA8A04', Red: '#DC2626' };

const sectionStyle: React.CSSProperties = {
  background: '#FFFFFF',
  border: '1px solid #E5E7EB',
  borderRadius: '1rem',
  padding: '20px',
};

const headerRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '10px',
  marginBottom: '12px',
};

const cardGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: '12px',
};

const controlStyle: React.CSSProperties = {
  padding: '6px 10px',
  borderRadius: '0.5rem',
  border: '1px solid #D1D5DB',
  background: '#FFFFFF',
  fontSize: '13px',
};

function toggleButtonStyle(active: boolean): React.CSSProperties {
  return {
    padding: '6px 12px',
    borderRadius: '999px',
    border: active ? 'none' : '1px solid #D1D5DB',
    background: active ? NAVY : '#FFFFFF',
    color: active ? GOLD : '#374151',
    fontWeight: 800,
    fontSize: '12px',
    cursor: 'pointer',
  };
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export interface CampusExperienceDashboardProps {
  currentUserEmail?: string;
  /** Current reward balance, used to block redemptions the student can't afford. */
  currentPoints?: number;
  /**
   * Called for every UC #12 action. Return false to reject it (e.g. not signed in);
   * App.tsx uses this to go through rewardsEngine so the header, Rewards tab and
   * Postgres sync all see the same balance.
   */
  onPointsEarned?: (points: number, reason: string) => boolean | void;
  /** Lets the "Re-sync schedule" prompt open the Schedule tab. */
  onOpenSchedule?: () => void;
}

export const CampusExperienceDashboard: React.FC<CampusExperienceDashboardProps> = ({
  currentUserEmail = 'student@student.csulb.edu',
  currentPoints,
  onPointsEarned,
  onOpenSchedule,
}) => {
  // ---------------- UC #7 State ----------------
  const [classes, setClasses] = useState<ClassBlock[]>(SAMPLE_CLASSES);
  const [scheduleSource, setScheduleSource] = useState<ScheduleSource>('sample');
  const [eventActivities, setEventActivities] = useState<CommunityActivity[]>([]);
  const [timelineView, setTimelineView] = useState<'daily' | 'weekly'>('daily');
  const [selectedDay, setSelectedDay] = useState<DayGroup>(() => dayGroupForDate(new Date()) ?? 'Mon/Wed');
  const [minBreak, setMinBreak] = useState<number>(-1); // -1 = show everything
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [transit, setTransit] = useState<TransitArrival[]>([]);

  useEffect(() => {
    let active = true;
    fetchMyClassBlocks().then(({ classes: loaded, source }) => {
      if (!active) return;
      setClasses(loaded);
      setScheduleSource(source);
    });
    fetchCampusEventActivities().then((items) => {
      if (active) setEventActivities(items);
    });
    fetchTransitArrivals().then((stops) => {
      if (active) setTransit(stops);
    });
    return () => {
      active = false;
    };
  }, [currentUserEmail]);

  const allActivities = useMemo(() => [...eventActivities, ...SAMPLE_ACTIVITIES], [eventActivities]);

  const activityVisible = (act: CommunityActivity) =>
    minBreak < 0 || activityFitsBreak(act, classes, minBreak);

  const timeline = useMemo(
    () => buildDayTimeline(classes, allActivities, selectedDay),
    [classes, allActivities, selectedDay]
  );

  const selectedActivity = allActivities.find((a) => a.id === selectedActivityId) ?? null;
  const route = selectedActivity ? getRouteDetails(selectedActivity, classes) : null;

  const renderActivityCard = (act: CommunityActivity, compact = false) => {
    const conflict = hasClassConflict(act, classes);
    const active = selectedActivityId === act.id;
    return (
      <button
        type="button"
        key={act.id}
        onClick={() => setSelectedActivityId(active ? null : act.id)}
        aria-pressed={active}
        style={{
          width: '100%',
          textAlign: 'left',
          font: 'inherit',
          border: active ? `2px solid ${NAVY}` : '1px solid #E5E7EB',
          borderRadius: '0.8rem',
          padding: compact ? '10px' : '12px 14px',
          cursor: 'pointer',
          background: '#FAFAFA',
        }}
      >
        <span
          style={{
            fontSize: '11px',
            fontWeight: 800,
            padding: '2px 8px',
            borderRadius: '0.5rem',
            background: conflict ? '#FEE2E2' : '#DCFCE7',
            color: conflict ? '#991B1B' : '#166534',
          }}
        >
          {conflict ? `Conflict: ${conflict.courseCode}` : 'Fits Open Break'}
        </span>
        <div style={{ margin: '6px 0 2px', fontSize: compact ? '13px' : '15px', fontWeight: 800, color: '#111827' }}>
          {act.title}
        </div>
        <div style={{ fontSize: '12px', color: '#4B5563' }}>
          🕒 {formatMinutes(act.startMinutes)} – {formatMinutes(act.endMinutes)}
          {act.dateLabel ? ` • ${act.dateLabel}` : ''}
        </div>
        <div style={{ fontSize: '12px', color: '#4B5563' }}>📍 {act.building} • {act.category}</div>
      </button>
    );
  };

  // ---------------- UC #8 State ----------------
  const [lots, setLots] = useState<ParkingLotTelemetry[]>([]);
  const [loadingLots, setLoadingLots] = useState(true);
  const [parkingSource, setParkingSource] = useState<ParkingDataSource>('live');
  const [parkingUpdatedAt, setParkingUpdatedAt] = useState<string>('');
  const [sortBy, setSortBy] = useState<'congestion' | 'distance'>('congestion');
  const [parkingView, setParkingView] = useState<'list' | 'map'>('list');
  const [destinationId, setDestinationId] = useState<string>('ecs');
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [nextClassNote, setNextClassNote] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const autoDestinationDone = useRef(false);

  // The class that's on now or coming up next, from the same schedule the timeline uses.
  const nextClass = useMemo(() => findNextClass(classes), [classes]);
  const isOnParkingMap = (id: string | null): id is string => Boolean(id) && CAMPUS_BUILDINGS.some((b) => b.id === id);

  const applyNextClassDestination = (auto = false) => {
    const sampleNote = scheduleSource === 'sample' ? ' (sample schedule)' : '';
    if (!nextClass) {
      if (!auto) setNextClassNote({ kind: 'warn', text: `No upcoming classes found in your schedule this week${sampleNote}.` });
      return;
    }
    if (!isOnParkingMap(nextClass.buildingId)) {
      if (!auto) {
        setNextClassNote({ kind: 'warn', text: `Your next class is ${nextClass.summary}, but that building isn't on the parking map yet. Pick the closest building instead.` });
      }
      return;
    }
    setDestinationId(nextClass.buildingId);
    setSelectedLotId(null);
    setNextClassNote({ kind: 'ok', text: `🎓 Parking for your next class: ${nextClass.summary}${sampleNote}.` });
  };

  // Once the real schedule loads, point the parking map at the next class automatically.
  useEffect(() => {
    if (autoDestinationDone.current || scheduleSource === 'sample') return;
    autoDestinationDone.current = true;
    applyNextClassDestination(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleSource, nextClass]);

  const loadParking = React.useCallback(() => {
    setLoadingLots(true);
    return fetchParkingTelemetry().then(({ lots: loaded, source, updatedAt }) => {
      setLots(loaded);
      setParkingSource(source);
      setParkingUpdatedAt(updatedAt);
      setLoadingLots(false);
    });
  }, []);

  useEffect(() => {
    let active = true;
    fetchParkingTelemetry().then(({ lots: loaded, source, updatedAt }) => {
      if (!active) return;
      setLots(loaded);
      setParkingSource(source);
      setParkingUpdatedAt(updatedAt);
      setLoadingLots(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const destination = CAMPUS_BUILDINGS.find((b) => b.id === destinationId) ?? CAMPUS_BUILDINGS[0];
  const rankedLots = useMemo(
    () => rankLotsForDestination(lots, destination, sortBy),
    [lots, destination, sortBy]
  );
  const selectedLot = rankedLots.find((l) => l.id === selectedLotId) ?? null;
  const selectedOverflow =
    selectedLot && selectedLot.occupancyPercent >= 90
      ? findOverflowLot(selectedLot.id, lots, destination)
      : undefined;

  // ---------------- UC #12 State ----------------
  const [actionType, setActionType] = useState<CommunityActionType>('event_rsvp');
  const [actionTitle, setActionTitle] = useState('CSULB Career & Tech Mixer');
  const [actionHistory, setActionHistory] = useState<CommunityActionRecord[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleCommunityAction = (e: React.FormEvent) => {
    e.preventDefault();
    const title = actionTitle.trim();
    if (!title) {
      setActionError('Please enter an action title or item name before submitting.');
      return;
    }
    // One reward per action + item, so repeated clicks can't farm points.
    const duplicate = actionHistory.some(
      (item) => item.type === actionType && item.title.toLowerCase() === title.toLowerCase()
    );
    if (duplicate && actionType !== 'redeem_reward') {
      setActionError('You already earned points for this action.');
      return;
    }
    const delta = COMMUNITY_ACTION_POINTS[actionType];
    if (delta < 0 && typeof currentPoints === 'number' && currentPoints + delta < 0) {
      setActionError(`Not enough points. Need ${-delta} PTS, have ${currentPoints} PTS.`);
      return;
    }
    const accepted = onPointsEarned?.(delta, `${COMMUNITY_ACTION_LABELS[actionType]}: ${title}`);
    if (accepted === false) {
      setActionError('Please sign in with your CSULB email to earn or redeem points.');
      return;
    }
    setActionError(null);
    const record: CommunityActionRecord = {
      id: `${Date.now()}`,
      type: actionType,
      title,
      pointsDelta: delta,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setActionHistory((prev) => [record, ...prev]);
    setActionTitle('');
  };

  // ---------------- Map overlay projection (UC #8 sub-variation 1) ----------------
  const mapBounds = useMemo(() => {
    const pts = [...lots, ...CAMPUS_BUILDINGS];
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    return {
      minLat: Math.min(...lats) - 0.0006,
      maxLat: Math.max(...lats) + 0.0006,
      minLng: Math.min(...lngs) - 0.0008,
      maxLng: Math.max(...lngs) + 0.0008,
    };
  }, [lots]);
  const MAP_W = 640;
  const MAP_H = 340;
  const project = (p: { lat: number; lng: number }) => ({
    x: ((p.lng - mapBounds.minLng) / (mapBounds.maxLng - mapBounds.minLng || 1)) * MAP_W,
    y: MAP_H - ((p.lat - mapBounds.minLat) / (mapBounds.maxLat - mapBounds.minLat || 1)) * MAP_H,
  });

  const parkingBanner =
    parkingSource === 'cached'
      ? `Cached Traffic Data — live parking sensors are unavailable. Showing the last reading from ${new Date(parkingUpdatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
      : parkingSource === 'historical'
        ? `Cached Traffic Data — live parking sensors are unavailable. Showing typical congestion for ${new Date().toLocaleDateString([], { weekday: 'long' })} at this time.`
        : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* ======================= USE CASE #7 ======================= */}
      <section style={sectionStyle} aria-labelledby="uc7-title">
        <div style={headerRowStyle}>
          <div>
            <h3 id="uc7-title" style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
              📅 Schedule-Synced Campus Community Timeline (UC #7)
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#4B5563' }}>
              Signed in as <strong>{currentUserEmail}</strong> •{' '}
              {scheduleSource === 'live'
                ? `Synced with your ${classes.length} class meeting${classes.length === 1 ? '' : 's'}`
                : scheduleSource === 'cached'
                  ? 'Showing your last saved schedule'
                  : 'Sample schedule'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '6px' }} role="group" aria-label="Timeline view">
            <button type="button" style={toggleButtonStyle(timelineView === 'daily')} onClick={() => setTimelineView('daily')}>
              Daily Timeline
            </button>
            <button type="button" style={toggleButtonStyle(timelineView === 'weekly')} onClick={() => setTimelineView('weekly')}>
              Weekly Overview
            </button>
          </div>
        </div>

        {scheduleSource !== 'live' && (
          <div
            role="status"
            style={{ background: '#FEF3C7', color: '#92400E', padding: '8px 12px', borderRadius: '0.5rem', fontSize: '12px', fontWeight: 700, marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
          >
            <span>
              {scheduleSource === 'cached'
                ? "Couldn't reach your CSULB schedule, so this uses the copy saved on this device. Re-sync to get any changes."
                : 'No synced schedule found. Add or re-sync your classes to see conflicts with your real schedule.'}
            </span>
            {onOpenSchedule && (
              <button type="button" onClick={onOpenSchedule} style={{ ...toggleButtonStyle(true), fontSize: '11px' }}>
                Re-sync schedule
              </button>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '14px' }}>
          {timelineView === 'daily' && (
            <label style={{ fontSize: '12px', fontWeight: 700, color: NAVY }}>
              Day{' '}
              <select value={selectedDay} onChange={(e) => setSelectedDay(e.target.value as DayGroup)} style={controlStyle}>
                {DAY_GROUPS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
          )}
          <label style={{ fontSize: '12px', fontWeight: 700, color: NAVY }}>
            Show events{' '}
            <select value={minBreak} onChange={(e) => setMinBreak(Number(e.target.value))} style={controlStyle}>
              <option value={-1}>at any time</option>
              <option value={0}>only during my open breaks</option>
              <option value={60}>during a break of 1+ hour</option>
              <option value={120}>during a break of 2+ hours</option>
            </select>
          </label>
        </div>

        {timelineView === 'daily' ? (
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {timeline.filter((item) => item.kind !== 'activity' || activityVisible(item.activity)).length === 0 && (
              <li style={{ fontSize: '13px', color: '#6B7280' }}>Nothing scheduled for {selectedDay}.</li>
            )}
            {timeline.map((item, i) => {
              if (item.kind === 'class') {
                return (
                  <li key={`c-${i}`} style={{ display: 'flex', gap: '12px', alignItems: 'stretch' }}>
                    <span style={{ width: '120px', flexShrink: 0, fontSize: '12px', fontWeight: 800, color: NAVY, paddingTop: '10px' }}>
                      {formatMinutes(item.startMinutes)} – {formatMinutes(item.endMinutes)}
                    </span>
                    <div style={{ flex: 1, background: NAVY, color: '#FFFFFF', borderRadius: '0.8rem', padding: '10px 14px' }}>
                      <strong>📘 {item.cls.courseCode}</strong> — {item.cls.title}
                      <div style={{ fontSize: '12px', color: '#BFDBFE' }}>📍 {item.cls.building}</div>
                    </div>
                  </li>
                );
              }
              if (item.kind === 'open') {
                return (
                  <li key={`o-${i}`} style={{ display: 'flex', gap: '12px' }}>
                    <span style={{ width: '120px', flexShrink: 0, fontSize: '12px', fontWeight: 700, color: '#166534' }}>
                      {formatMinutes(item.startMinutes)} – {formatMinutes(item.endMinutes)}
                    </span>
                    <div style={{ flex: 1, border: '1.5px dashed #86EFAC', background: '#F0FDF4', color: '#166534', borderRadius: '0.8rem', padding: '6px 14px', fontSize: '12px', fontWeight: 700 }}>
                      Open window • {formatDuration(item.endMinutes - item.startMinutes)}
                    </div>
                  </li>
                );
              }
              if (!activityVisible(item.activity)) return null;
              return (
                <li key={`a-${item.activity.id}`} style={{ display: 'flex', gap: '12px' }}>
                  <span style={{ width: '120px', flexShrink: 0, fontSize: '12px', fontWeight: 700, color: '#4B5563', paddingTop: '10px' }}>
                    {formatMinutes(item.startMinutes)}
                  </span>
                  <div style={{ flex: 1 }}>{renderActivityCard(item.activity)}</div>
                </li>
              );
            })}
          </ol>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {DAY_GROUPS.map((day) => {
              const dayClasses = classes.filter((c) => c.day === day).sort((a, b) => a.startMinutes - b.startMinutes);
              const dayActivities = allActivities
                .filter((a) => a.day === day && activityVisible(a))
                .sort((a, b) => a.startMinutes - b.startMinutes);
              return (
                <div key={day} style={{ border: '1px solid #E5E7EB', borderRadius: '0.8rem', padding: '12px', background: '#FFFFFF' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 900, color: NAVY }}>{day}</h4>
                  {dayClasses.length === 0 && dayActivities.length === 0 && (
                    <p style={{ fontSize: '12px', color: '#6B7280', margin: 0 }}>No classes or activities.</p>
                  )}
                  {dayClasses.map((c) => (
                    <div key={c.id} style={{ fontSize: '12px', background: '#EFF6FF', color: NAVY, borderRadius: '0.5rem', padding: '6px 8px', marginBottom: '6px' }}>
                      <strong>{c.courseCode}</strong> {formatMinutes(c.startMinutes)}–{formatMinutes(c.endMinutes)}
                    </div>
                  ))}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {dayActivities.map((a) => renderActivityCard(a, true))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedActivity && route && (
          <div style={{ marginTop: '14px', background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '0.8rem', padding: '14px' }} aria-live="polite">
            <div style={{ fontSize: '14px', fontWeight: 900, color: NAVY, marginBottom: '6px' }}>
              🧭 Route to {selectedActivity.title}
            </div>
            <div style={{ fontSize: '13px', color: '#1F2937' }}>
              From <strong>{route.fromLabel}</strong> to <strong>{route.toLabel}</strong>
              {route.minutes !== undefined && route.meters !== undefined
                ? route.from && route.to && route.from.id === route.to.id
                  ? ' — same building, no walk needed.'
                  : ` — about ${route.minutes} min walk (${route.meters} m).`
                : route.to
                  ? '.'
                  : ' — this location is not on the campus map yet.'}
            </div>
            <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '4px' }}>
              {hasClassConflict(selectedActivity, classes)
                ? `⚠️ Overlaps ${hasClassConflict(selectedActivity, classes)!.courseCode}.`
                : '✅ Fits in an open break in your schedule.'}
            </div>
            {route.directionsUrl && (
              <a
                href={route.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'inline-block', marginTop: '8px', background: NAVY, color: GOLD, textDecoration: 'none', padding: '6px 12px', borderRadius: '0.5rem', fontWeight: 800, fontSize: '12px' }}
              >
                Open walking directions ↗
              </a>
            )}
            {transit.length > 0 && (
              <div style={{ marginTop: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: NAVY }}>🚌 Shuttle & bus options nearby</div>
                <ul style={{ margin: '4px 0 0', paddingLeft: '18px', fontSize: '12px', color: '#374151' }}>
                  {transit.slice(0, 3).map((t) => (
                    <li key={`${t.routeNumber}-${t.stopName}`}>
                      Route {t.routeNumber} → {t.destination} at {t.stopName}: {t.etaMinutes} min ({t.status})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ======================= USE CASE #8 ======================= */}
      <section style={sectionStyle} aria-labelledby="uc8-title">
        <div style={headerRowStyle}>
          <h3 id="uc8-title" style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
            🅿️ Campus Resource Discovery — Parking Traffic (UC #8)
          </h3>
          <div style={{ display: 'flex', gap: '6px' }} role="group" aria-label="Parking view">
            <button type="button" style={toggleButtonStyle(parkingView === 'list')} onClick={() => setParkingView('list')}>
              Structure List
            </button>
            <button type="button" style={toggleButtonStyle(parkingView === 'map')} onClick={() => setParkingView('map')}>
              Map Overlay
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
          <label style={{ fontSize: '12px', fontWeight: 700, color: NAVY }}>
            Destination{' '}
            <select
              value={destinationId}
              onChange={(e) => {
                setDestinationId(e.target.value);
                setNextClassNote(null);
              }}
              style={controlStyle}
            >
              {CAMPUS_BUILDINGS.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => applyNextClassDestination(false)}
            style={{ ...controlStyle, background: GOLD, borderColor: GOLD, color: NAVY, fontWeight: 800, cursor: 'pointer' }}
          >
            🎓 Next class
          </button>
          <label style={{ fontSize: '12px', fontWeight: 700, color: NAVY }}>
            Sort{' '}
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'congestion' | 'distance')} style={controlStyle}>
              <option value="congestion">Lowest congestion</option>
              <option value="distance">Shortest walk to destination</option>
            </select>
          </label>
          <button type="button" onClick={() => loadParking()} disabled={loadingLots} style={{ ...controlStyle, fontWeight: 700, cursor: 'pointer' }}>
            {loadingLots ? 'Loading…' : '↻ Refresh'}
          </button>
        </div>

        {nextClassNote && (
          <div
            role="status"
            style={{
              background: nextClassNote.kind === 'ok' ? '#ECFDF5' : '#FFFBEB',
              color: nextClassNote.kind === 'ok' ? '#065F46' : '#92400E',
              padding: '8px 12px',
              borderRadius: '0.5rem',
              fontSize: '12px',
              fontWeight: 700,
              marginBottom: '12px',
            }}
          >
            {nextClassNote.text}
          </div>
        )}

        {parkingBanner && !loadingLots && (
          <div role="status" style={{ background: '#FEF3C7', color: '#92400E', padding: '8px 12px', borderRadius: '0.5rem', fontSize: '12px', fontWeight: 700, marginBottom: '12px' }}>
            {parkingBanner}
          </div>
        )}

        {selectedLot && selectedOverflow && (
          <div role="alert" style={{ background: '#FEE2E2', color: '#7F1D1D', padding: '10px 12px', borderRadius: '0.5rem', fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}>
            {selectedLot.name} is full ({selectedLot.occupancyPercent}%). Nearest overflow:{' '}
            <strong>{selectedOverflow.name}</strong> — about {selectedOverflow.walkMinutes} min walk to {destination.name}.
          </div>
        )}

        {loadingLots && lots.length === 0 ? (
          <p style={{ fontSize: '13px', color: '#6B7280' }}>Loading parking traffic…</p>
        ) : parkingView === 'list' ? (
          <div style={cardGridStyle}>
            {rankedLots.map((lot) => {
              const isSelected = selectedLotId === lot.id;
              const isOverflow = selectedOverflow?.id === lot.id;
              const overflow = lot.occupancyPercent >= 90 ? findOverflowLot(lot.id, lots, destination) : undefined;
              return (
                <button
                  type="button"
                  key={lot.id}
                  onClick={() => setSelectedLotId(isSelected ? null : lot.id)}
                  aria-pressed={isSelected}
                  style={{
                    textAlign: 'left',
                    font: 'inherit',
                    cursor: 'pointer',
                    border: isOverflow ? '2px solid #16A34A' : isSelected ? `2px solid ${NAVY}` : '1px solid #E5E7EB',
                    borderRadius: '0.8rem',
                    padding: '14px',
                    background: isOverflow ? '#F0FDF4' : '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '14px', color: '#111827' }}>{lot.name}</strong>
                    <span style={{ ...getCongestionColors(lot.status), fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '0.5rem', whiteSpace: 'nowrap' }}>
                      {lot.status} • {lot.occupancyPercent}%
                    </span>
                  </div>
                  <p style={{ margin: '8px 0 2px', fontSize: '12px', color: '#4B5563' }}>
                    Est. spots: <strong>{lot.estimatedSpots}</strong> • ~{lot.walkMinutes} min walk to {destination.name}
                  </p>
                  {isOverflow && (
                    <p style={{ margin: '6px 0 0', fontSize: '11px', fontWeight: 800, color: '#166534' }}>⭐ Suggested overflow lot</p>
                  )}
                  {overflow && !isOverflow && (
                    <p style={{ margin: '6px 0 0', fontSize: '11px', fontWeight: 700, color: '#B45309' }}>
                      Near full: try {overflow.name} (~{overflow.walkMinutes} min walk)
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <ParkingGoogleMap
              lots={rankedLots}
              destination={destination}
              selectedLotId={selectedLotId}
              overflowLotId={selectedOverflow?.id}
              onSelectLot={setSelectedLotId}
              fallback={
              <div style={{ border: '1px solid #CBD5E1', borderRadius: '0.8rem', background: '#F8FAFC', padding: '8px' }}>
                <svg
                  viewBox={`0 0 ${MAP_W} ${MAP_H}`}
                  width="100%"
                  role="img"
                  aria-label={`Parking map. Destination ${destination.name}. ${rankedLots.map((l) => `${l.name} ${l.status} ${l.occupancyPercent}%`).join(', ')}`}
                >
                  {CAMPUS_BUILDINGS.map((b) => {
                    const p = project(b);
                    const isDest = b.id === destination.id;
                    return (
                      <g key={b.id}>
                        <rect x={p.x - (isDest ? 9 : 5)} y={p.y - (isDest ? 9 : 5)} width={isDest ? 18 : 10} height={isDest ? 18 : 10} rx={3} fill={isDest ? GOLD : '#CBD5E1'} stroke={isDest ? NAVY : 'none'} strokeWidth={2}>
                          <title>{b.name}</title>
                        </rect>
                        {isDest && (
                          <text
                            x={p.x > MAP_W * 0.6 ? p.x - 14 : p.x + 14}
                            y={p.y + 4}
                            textAnchor={p.x > MAP_W * 0.6 ? 'end' : 'start'}
                            fontSize={12}
                            fontWeight={800}
                            fill={NAVY}
                          >
                            ★ {b.name}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  {selectedOverflow && (() => {
                    const a = project(selectedOverflow);
                    const b = project(destination);
                    return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#16A34A" strokeWidth={3} strokeDasharray="6 5" />;
                  })()}
                  {rankedLots.map((lot) => {
                    const p = project(lot);
                    const isSelected = selectedLotId === lot.id;
                    return (
                      <g
                        key={lot.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${lot.name}, ${lot.status}, ${lot.occupancyPercent}% full, ${lot.walkMinutes} minute walk`}
                        onClick={() => setSelectedLotId(isSelected ? null : lot.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedLotId(isSelected ? null : lot.id);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle cx={p.x} cy={p.y} r={isSelected ? 15 : 12} fill={STATUS_DOT[lot.status]} stroke={isSelected ? NAVY : '#FFFFFF'} strokeWidth={3} />
                        <text x={p.x} y={p.y - 18} fontSize={11} fontWeight={800} textAnchor="middle" fill="#111827">
                          {lot.name.replace(' Parking Lot', '').replace(' Parking Structure', ' Str.')} {lot.occupancyPercent}%
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div style={{ display: 'flex', gap: '14px', fontSize: '11px', color: '#4B5563', padding: '4px 8px', flexWrap: 'wrap' }}>
                  <span><span style={{ color: STATUS_DOT.Green }}>●</span> Under 70%</span>
                  <span><span style={{ color: STATUS_DOT.Yellow }}>●</span> 70–89%</span>
                  <span><span style={{ color: STATUS_DOT.Red }}>●</span> 90%+ (near full)</span>
                  <span>★ Destination • tap a lot for details</span>
                </div>
                {selectedLot && (
                  <p style={{ margin: '6px 8px', fontSize: '13px', color: '#1F2937' }}>
                    <strong>{selectedLot.name}</strong>: {selectedLot.occupancyPercent}% full, ~{selectedLot.estimatedSpots} spots, {selectedLot.walkMinutes} min walk to {destination.name}.
                  </p>
                )}
              </div>
              }
            />
          </>
        )}
      </section>

      {/* ======================= USE CASE #12 ======================= */}
      <section style={sectionStyle} aria-labelledby="uc12-title">
        <div style={headerRowStyle}>
          <h3 id="uc12-title" style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
            🏅 Campus Community & Engagement Actions (UC #12)
          </h3>
          {typeof currentPoints === 'number' && (
            <span style={{ fontSize: '13px', fontWeight: 800, color: NAVY }}>Balance: {currentPoints} PTS</span>
          )}
        </div>

        <form onSubmit={handleCommunityAction} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value as CommunityActionType)}
            aria-label="Community action"
            style={{ padding: '8px 10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }}
          >
            {(Object.keys(COMMUNITY_ACTION_LABELS) as CommunityActionType[]).map((type) => (
              <option key={type} value={type}>
                {COMMUNITY_ACTION_LABELS[type]} ({COMMUNITY_ACTION_POINTS[type] > 0 ? '+' : ''}
                {COMMUNITY_ACTION_POINTS[type]} pts)
              </option>
            ))}
          </select>
          <input
            value={actionTitle}
            onChange={(e) => setActionTitle(e.target.value)}
            placeholder="Action detail (e.g., CS Textbook or Club Name)"
            aria-label="Action detail"
            style={{ flex: 1, minWidth: '200px', padding: '8px 10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB' }}
          />
          <button type="submit" style={{ padding: '8px 16px', borderRadius: '0.5rem', border: 'none', background: GOLD, color: NAVY, fontWeight: 800, cursor: 'pointer' }}>
            Submit Action
          </button>
        </form>

        {actionError && (
          <p role="alert" style={{ margin: '0 0 10px', fontSize: '12px', fontWeight: 700, color: '#DC2626' }}>{actionError}</p>
        )}

        {actionHistory.length > 0 && (
          <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: '#374151' }}>
            {actionHistory.map((item) => (
              <li key={item.id} style={{ marginBottom: '4px' }}>
                <strong>{item.title}</strong> ({COMMUNITY_ACTION_LABELS[item.type]}) —{' '}
                <span style={{ fontWeight: 700, color: item.pointsDelta >= 0 ? '#059669' : '#B45309' }}>
                  {item.pointsDelta >= 0 ? `+${item.pointsDelta} pts` : `${item.pointsDelta} pts`}
                </span>{' '}
                at {item.timestamp}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default CampusExperienceDashboard;
