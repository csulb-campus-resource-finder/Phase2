// src/components/FoodAndStudySpotsPanel.tsx
// UC #9  – Geofenced Food Broadcasts & Beach Bites Alerts
// UC #10 – Live Study Spot Crowd-Density Verification
// Location is only read when the student asks (or turns on "follow me" while this
// page is open). It is never tracked in the background or stored.
import React, { useEffect, useRef, useState } from 'react';
import {
  CAMPUS_ZONES,
  CampusZoneId,
  CrowdLevel,
  FoodOption,
  ReportedCrowdLevel,
  StudySpot,
  detectStudentZone,
  fetchFoodElsewhere,
  fetchNearbyFoodAndBeachBites,
  fetchStudySpotCrowdedness,
  findNearestZone,
  isOnCampus,
  postFoodAlert,
  submitStudySpotCheckIn,
} from '../phase2/services/campusAlertsService';
import { NotificationSettings } from './NotificationSettings';

const REFRESH_MS = 60_000;
const REPORT_LEVELS: ReportedCrowdLevel[] = ['Quiet', 'Moderate', 'Busy', 'Full'];

function getCrowdBadgeStyle(level: CrowdLevel): React.CSSProperties {
  switch (level) {
    case 'Quiet':
      return { background: '#DCFCE7', color: '#166534' };
    case 'Moderate':
      return { background: '#FEF9C3', color: '#854D0E' };
    case 'Busy':
      return { background: '#FFEDD5', color: '#9A3412' };
    case 'Full':
      return { background: '#FEE2E2', color: '#991B1B' };
    default:
      return { background: '#F3F4F6', color: '#4B5563' };
  }
}

function minutesAgo(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return iso; // baseline rows store a time label like "09:41 AM"
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
  return mins === 0 ? 'just now' : `${mins} min ago`;
}

function endsIn(iso?: string): string | null {
  if (!iso) return null;
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (!Number.isFinite(mins) || mins <= 0) return null;
  return mins >= 60 ? `ends in ${Math.floor(mins / 60)} h ${mins % 60} min` : `ends in ${mins} min`;
}

const card: React.CSSProperties = { background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '20px' };
const input: React.CSSProperties = { padding: '7px 10px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', fontSize: '13px', background: '#FFFFFF' };
const primaryBtn: React.CSSProperties = {
  padding: '8px 14px', borderRadius: '0.5rem', border: 'none', background: '#002B49', color: '#FFFFFF', fontWeight: 800, fontSize: '12px', cursor: 'pointer',
};

export const FoodAndStudySpotsPanel: React.FC = () => {
  // ---------------- UC #9 state ----------------
  const [selectedZone, setSelectedZone] = useState<CampusZoneId>('library');
  const [locationMode, setLocationMode] = useState<'gps' | 'manual' | 'following'>('gps');
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [onlyBeachBites, setOnlyBeachBites] = useState(false);
  const [foodItems, setFoodItems] = useState<FoodOption[]>([]);
  const [selectedFood, setSelectedFood] = useState<FoodOption | null>(null);
  const [loadingFood, setLoadingFood] = useState(true);
  const [foodError, setFoodError] = useState<string | null>(null);
  const [newAlertBanner, setNewAlertBanner] = useState<FoodOption | null>(null);
  const [foodElsewhere, setFoodElsewhere] = useState<FoodOption[]>([]);
  const [followMe, setFollowMe] = useState(false);
  const seenFoodIds = useRef<Set<string> | null>(null);

  const [showPostForm, setShowPostForm] = useState(false);
  const [postDraft, setPostDraft] = useState({ name: '', locationLabel: '', description: '', expiresInMinutes: 60 });
  const [postStatus, setPostStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [posting, setPosting] = useState(false);
  const [foodRefreshKey, setFoodRefreshKey] = useState(0);

  // ---------------- UC #10 state ----------------
  const [studySpots, setStudySpots] = useState<StudySpot[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<StudySpot | null>(null);
  const [loadingSpots, setLoadingSpots] = useState(true);
  const [spotsError, setSpotsError] = useState<string | null>(null);
  const [reportLevel, setReportLevel] = useState<ReportedCrowdLevel | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportStatus, setReportStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Detect the student's zone once when the panel opens.
  useEffect(() => {
    let active = true;
    (async () => {
      const detected = await detectStudentZone();
      if (!active) return;
      setSelectedZone(detected.zone.id);
      setLocationMode(detected.source);
      if (detected.errorMessage) setLocationNotice(detected.errorMessage);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Optional: keep the zone updated while this page is open. Stops when turned off or the page closes.
  useEffect(() => {
    if (!followMe) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice('Location is not available on this device.');
      setFollowMe(false);
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { zone, distanceMeters } = findNearestZone(pos.coords.latitude, pos.coords.longitude);
        if (!isOnCampus(distanceMeters)) {
          setLocationNotice("You don't seem to be on campus. Showing the zone you last picked.");
          return;
        }
        setLocationNotice(null);
        setLocationMode('following');
        setSelectedZone((prev) => (prev === zone.id ? prev : zone.id));
      },
      () => {
        setLocationNotice('Location access was blocked, so "Follow me" is off.');
        setFollowMe(false);
      },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [followMe]);

  // Load food for the zone, then refresh every minute and flag new Beach Bites alerts.
  useEffect(() => {
    let active = true;
    seenFoodIds.current = null;

    const load = async (first: boolean) => {
      if (first) {
        setLoadingFood(true);
        setFoodError(null);
      }
      try {
        const results = await fetchNearbyFoodAndBeachBites(selectedZone, onlyBeachBites);
        if (!active) return;
        if (seenFoodIds.current) {
          const fresh = results.find((r) => r.type === 'Beach Bites' && !seenFoodIds.current!.has(r.id));
          if (fresh) setNewAlertBanner(fresh);
        }
        seenFoodIds.current = new Set(results.map((r) => r.id));
        setFoodItems(results);
        // Nothing in this area: show what's active elsewhere on campus instead of an empty box.
        const elsewhere = results.length === 0 ? await fetchFoodElsewhere(selectedZone, onlyBeachBites) : [];
        if (active) setFoodElsewhere(elsewhere);
        setSelectedFood((prev) => (prev && results.some((r) => r.id === prev.id) ? prev : results[0] ?? null));
      } catch {
        if (active && first) {
          setFoodError('Food information is currently unavailable.');
          setFoodItems([]);
        }
      } finally {
        if (active && first) setLoadingFood(false);
      }
    };

    load(true);
    const timer = setInterval(() => load(false), REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedZone, onlyBeachBites, foodRefreshKey]);

  // Study spots: load now, then refresh every minute.
  useEffect(() => {
    let active = true;
    const load = async (first: boolean) => {
      if (first) {
        setLoadingSpots(true);
        setSpotsError(null);
      }
      try {
        const spots = await fetchStudySpotCrowdedness();
        if (!active) return;
        setStudySpots(spots);
        setSelectedSpot((prev) => (prev ? spots.find((s) => s.id === prev.id) ?? spots[0] ?? null : spots[0] ?? null));
      } catch {
        if (active && first) setSpotsError('Unable to display current crowdedness information.');
      } finally {
        if (active && first) setLoadingSpots(false);
      }
    };
    load(true);
    const timer = setInterval(() => load(false), REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const currentZoneLabel = CAMPUS_ZONES.find((z) => z.id === selectedZone)?.label ?? 'CSULB Campus';

  const handleReport = async () => {
    if (!selectedSpot || !reportLevel) return;
    setReporting(true);
    setReportStatus(null);
    try {
      const updated = await submitStudySpotCheckIn(selectedSpot.id, reportLevel);
      setStudySpots((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setSelectedSpot(updated);
      setReportLevel(null);
      setReportStatus({ kind: 'ok', text: `Thanks! Your report for ${updated.name} was verified and counted.` });
    } catch (err: any) {
      setReportStatus({ kind: 'error', text: err?.message || 'Could not send your report.' });
    } finally {
      setReporting(false);
    }
  };

  const handlePostFood = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    setPostStatus(null);
    try {
      const { notified } = await postFoodAlert({
        name: postDraft.name.trim(),
        type: 'Beach Bites',
        zoneId: selectedZone,
        locationLabel: postDraft.locationLabel.trim(),
        description: postDraft.description.trim(),
        expiresInMinutes: Number(postDraft.expiresInMinutes),
      });
      setPostStatus({
        kind: 'ok',
        text: notified > 0 ? `Posted! ${notified} student${notified === 1 ? '' : 's'} got a notification.` : 'Posted! It now shows for this area.',
      });
      setPostDraft({ name: '', locationLabel: '', description: '', expiresInMinutes: 60 });
      setFoodRefreshKey((k) => k + 1);
    } catch (err: any) {
      setPostStatus({ kind: 'error', text: err?.message || 'Could not post the alert.' });
    } finally {
      setPosting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* USE CASE #9: Geofenced Food Broadcasts and Beach Bite Alerts */}
      <section style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>🍽️ Geofenced Food & Beach Bites Alerts</h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#4B5563' }}>
              Active Zone: <strong>{currentZoneLabel}</strong> (
              {locationMode === 'following' ? 'Following you while this page is open' : locationMode === 'gps' ? 'GPS Detected' : 'Manual Selection'})
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151' }}>
              Campus Location:{' '}
              <select
                value={selectedZone}
                onChange={(e) => {
                  setSelectedZone(e.target.value as CampusZoneId);
                  setLocationMode('manual');
                  setFollowMe(false);
                  setLocationNotice(null);
                }}
                style={{ ...input, marginLeft: '4px' }}
              >
                {CAMPUS_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input type="checkbox" checked={followMe} onChange={(e) => setFollowMe(e.target.checked)} />
              Follow me while open
            </label>

            <button
              type="button"
              onClick={() => setOnlyBeachBites((prev) => !prev)}
              style={{
                padding: '6px 12px',
                borderRadius: '0.5rem',
                border: '1px solid #002B49',
                background: onlyBeachBites ? '#FFC72C' : '#FFFFFF',
                color: '#002B49',
                fontWeight: 800,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              {onlyBeachBites ? '✓ Beach Bites Only' : 'Show Beach Bites Only'}
            </button>
          </div>
        </div>

        {newAlertBanner && (
          <div
            role="status"
            style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'center', background: '#FFC72C', color: '#002B49', padding: '10px 12px', borderRadius: '0.5rem', fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}
          >
            <span>🔔 New Beach Bites alert: {newAlertBanner.name} — {newAlertBanner.locationLabel}</span>
            <button type="button" onClick={() => setNewAlertBanner(null)} style={{ background: 'transparent', border: 'none', fontWeight: 800, cursor: 'pointer', color: '#002B49' }} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        {locationNotice && (
          <div style={{ background: '#FEF3C7', color: '#92400E', padding: '10px 12px', borderRadius: '0.5rem', fontSize: '12px', fontWeight: 600, marginBottom: '12px' }}>
            {locationNotice}
          </div>
        )}

        {loadingFood ? (
          <p style={{ fontSize: '13px', color: '#6B7280' }}>Checking nearby food options and alerts...</p>
        ) : foodError ? (
          <p style={{ fontSize: '13px', color: '#B91C1C', fontWeight: 700 }}>{foodError}</p>
        ) : foodItems.length === 0 ? (
          <div style={{ background: '#F9FAFB', border: '1px dashed #D1D5DB', borderRadius: '0.75rem', padding: '16px', fontSize: '13px', color: '#4B5563' }}>
            <div>
              No active food options or Beach Bites alerts near <strong>{currentZoneLabel}</strong> right now.
              {foodElsewhere.length === 0 && ' Nothing is posted anywhere else on campus either — check back later, or post one below.'}
            </div>
            {foodElsewhere.length > 0 && (
              <div style={{ marginTop: '12px' }}>
                <p style={{ margin: '0 0 8px', fontWeight: 800, color: '#111827' }}>Open now elsewhere on campus (closest first)</p>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {foodElsewhere.slice(0, 4).map((item) => {
                    const zoneLabel = CAMPUS_ZONES.find((z) => z.id === item.zoneId)?.label ?? item.zoneId;
                    return (
                      <li key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '0.6rem', padding: '8px 12px' }}>
                        <span>
                          <strong style={{ color: '#111827' }}>{item.name}</strong> · {zoneLabel} — {item.locationLabel}
                          {typeof item.metersFromSelectedZone === 'number' && (
                            <span style={{ color: '#6B7280' }}>
                              {' '}· ~{item.metersFromSelectedZone < 1000 ? `${Math.round(item.metersFromSelectedZone / 10) * 10} m` : `${(item.metersFromSelectedZone / 1000).toFixed(1)} km`} away
                              {' '}(~{Math.max(1, Math.round(item.metersFromSelectedZone / 80))} min walk)
                            </span>
                          )}
                          {item.type !== 'Beach Bites' && item.perksOrHours && (
                            <span style={{ color: '#047857', fontWeight: 700 }}> · {item.perksOrHours}</span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedZone(item.zoneId);
                            setLocationMode('manual');
                            setFollowMe(false);
                          }}
                          style={{ padding: '4px 10px', borderRadius: '0.5rem', border: '1px solid #002B49', background: '#FFFFFF', color: '#002B49', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                        >
                          Show this area
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
            {foodItems.map((item) => {
              const isSelected = selectedFood?.id === item.id;
              const ending = item.type === 'Beach Bites' ? endsIn(item.expiresAt) : null;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedFood(item)}
                  style={{
                    border: isSelected ? '2px solid #002B49' : '1px solid #E5E7EB',
                    borderRadius: '0.85rem',
                    padding: '14px',
                    cursor: 'pointer',
                    background: item.type === 'Beach Bites' ? '#FFFBEB' : '#FFFFFF',
                  }}
                >
                  <span
                    style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '0.5rem', background: item.type === 'Beach Bites' ? '#FFC72C' : '#E0F2FE', color: '#002B49' }}
                  >
                    {item.type}
                  </span>
                  <h4 style={{ margin: '8px 0 4px', fontSize: '15px', fontWeight: 800, color: '#111827' }}>{item.name}</h4>
                  <p style={{ margin: '2px 0', fontSize: '12px', color: '#4B5563' }}>
                    📍 {item.locationLabel}
                    {item.distanceMeters > 0 ? ` (~${item.distanceMeters}m away)` : ''}
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#374151' }}>{item.description}</p>
                  <p style={{ margin: '6px 0 0', fontSize: '11px', fontWeight: 700, color: '#059669' }}>
                    {item.perksOrHours}
                    {ending ? ` · ${ending}` : ''}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {selectedFood && (
          <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '0.75rem', background: '#F3F4F6', fontSize: '13px', color: '#111827' }}>
            <strong>Selected Alert / Option:</strong> {selectedFood.name} — {selectedFood.description}
          </div>
        )}

        <div style={{ marginTop: '16px' }}>
          <button type="button" onClick={() => setShowPostForm((v) => !v)} style={{ ...primaryBtn, background: '#FFFFFF', color: '#002B49', border: '1px solid #002B49' }}>
            {showPostForm ? 'Close' : '➕ Post a free food alert'}
          </button>

          {showPostForm && (
            <form onSubmit={handlePostFood} style={{ marginTop: '12px', display: 'grid', gap: '10px', maxWidth: '520px' }}>
              <p style={{ margin: 0, fontSize: '12px', color: '#4B5563' }}>
                Posting for <strong>{currentZoneLabel}</strong>. Students subscribed to this area get a notification.
              </p>
              <input
                style={input}
                placeholder="Title (e.g. Leftover pizza from club meeting)"
                value={postDraft.name}
                onChange={(e) => setPostDraft((d) => ({ ...d, name: e.target.value }))}
                maxLength={120}
                required
              />
              <input
                style={input}
                placeholder="Exact spot (e.g. USU East Patio)"
                value={postDraft.locationLabel}
                onChange={(e) => setPostDraft((d) => ({ ...d, locationLabel: e.target.value }))}
                maxLength={120}
                required
              />
              <textarea
                style={{ ...input, minHeight: '60px' }}
                placeholder="What's there and how much is left"
                value={postDraft.description}
                onChange={(e) => setPostDraft((d) => ({ ...d, description: e.target.value }))}
                maxLength={500}
                required
              />
              <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151' }}>
                Available for{' '}
                <select style={input} value={postDraft.expiresInMinutes} onChange={(e) => setPostDraft((d) => ({ ...d, expiresInMinutes: Number(e.target.value) }))}>
                  {[15, 30, 60, 90, 120].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={posting} style={{ ...primaryBtn, justifySelf: 'start', cursor: posting ? 'wait' : 'pointer' }}>
                {posting ? 'Posting…' : 'Post alert'}
              </button>
              {postStatus && (
                <p role="status" style={{ margin: 0, fontSize: '12px', fontWeight: 700, color: postStatus.kind === 'ok' ? '#166534' : '#B91C1C' }}>
                  {postStatus.text}
                </p>
              )}
            </form>
          )}
        </div>
      </section>

      {/* USE CASE #10: Live Study Spot Crowd-Density Verification */}
      <section style={card}>
        <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 800, color: '#111827' }}>📚 Live Study Spot Crowd-Density Verification</h3>
        <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#4B5563' }}>
          Crowd levels come from students who check in. Each report is verified by your location at that moment; your location isn't saved.
        </p>

        {loadingSpots ? (
          <p style={{ fontSize: '13px', color: '#6B7280' }}>Loading study spot crowdedness...</p>
        ) : spotsError ? (
          <p style={{ fontSize: '13px', color: '#B91C1C', fontWeight: 700 }}>{spotsError}</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
            {studySpots.map((spot) => {
              const hasData = spot.occupancyPercent !== null && spot.crowdLevel !== 'Unavailable';
              const badgeStyle = getCrowdBadgeStyle(hasData ? spot.crowdLevel : 'Unavailable');
              const isSelected = selectedSpot?.id === spot.id;
              const live = spot.source === 'reports' && (spot.reportCount ?? 0) > 0;

              return (
                <div
                  key={spot.id}
                  onClick={() => {
                    setSelectedSpot(spot);
                    setReportStatus(null);
                  }}
                  style={{ border: isSelected ? '2px solid #002B49' : '1px solid #E5E7EB', borderRadius: '0.85rem', padding: '14px', cursor: 'pointer', background: '#FFFFFF' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#111827' }}>{spot.name}</h4>
                    <span style={{ ...badgeStyle, fontSize: '11px', fontWeight: 800, padding: '3px 8px', borderRadius: '0.5rem' }}>
                      {hasData ? `${spot.crowdLevel} (${spot.occupancyPercent}%)` : 'Unavailable'}
                    </span>
                  </div>
                  <p style={{ margin: '8px 0 4px', fontSize: '12px', color: '#4B5563' }}>{spot.floorOrArea}</p>
                  <p style={{ margin: 0, fontSize: '11px', color: live ? '#166534' : '#6B7280', fontWeight: live ? 700 : 400 }}>
                    {live
                      ? `🟢 ${spot.reportCount} verified report${spot.reportCount === 1 ? '' : 's'} · updated ${minutesAgo(spot.lastUpdated)}`
                      : hasData
                        ? 'Estimate — no student reports in the last 45 min'
                        : 'No current crowdedness data available'}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {selectedSpot && (
          <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '0.75rem', background: '#F3F4F6', fontSize: '13px', color: '#111827' }}>
            <strong>{selectedSpot.name} Details:</strong>{' '}
            {selectedSpot.occupancyPercent !== null && selectedSpot.crowdLevel !== 'Unavailable'
              ? `${selectedSpot.crowdLevel} (${selectedSpot.occupancyPercent}% full) — ${selectedSpot.notes ?? 'Current capacity active.'}`
              : 'Crowdedness information is currently unavailable for this location.'}

            {selectedSpot.verifiable !== false && (
              <div style={{ marginTop: '12px', borderTop: '1px solid #E5E7EB', paddingTop: '12px' }}>
                <p style={{ margin: '0 0 8px', fontWeight: 800 }}>Are you at {selectedSpot.name}? How crowded is it?</p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {REPORT_LEVELS.map((level) => {
                    const on = reportLevel === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setReportLevel(level)}
                        aria-pressed={on}
                        style={{
                          ...getCrowdBadgeStyle(level),
                          padding: '6px 12px',
                          borderRadius: '999px',
                          border: on ? '2px solid #002B49' : '1px solid transparent',
                          fontWeight: 800,
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        {level}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleReport}
                    disabled={!reportLevel || reporting}
                    style={{ ...primaryBtn, opacity: !reportLevel || reporting ? 0.6 : 1, cursor: !reportLevel ? 'not-allowed' : reporting ? 'wait' : 'pointer' }}
                  >
                    {reporting ? 'Verifying location…' : "📍 Verify I'm here & report"}
                  </button>
                </div>
                {reportStatus && (
                  <p role="status" style={{ margin: '8px 0 0', fontSize: '12px', fontWeight: 700, color: reportStatus.kind === 'ok' ? '#166534' : '#B91C1C' }}>
                    {reportStatus.text}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <NotificationSettings />
    </div>
  );
};
