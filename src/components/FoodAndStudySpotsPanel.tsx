// src/phase2/components/FoodAndStudySpotsPanel.tsx
import React, { useEffect, useState } from 'react';
import {
  CAMPUS_ZONES,
  CampusZoneId,
  CrowdLevel,
  FoodOption,
  StudySpot,
  detectStudentZone,
  fetchNearbyFoodAndBeachBites,
  fetchStudySpotCrowdedness,
} from '../phase2/services/campusAlertsService';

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

export const FoodAndStudySpotsPanel: React.FC = () => {
  // Use Case #9 state: Geofenced Food Broadcasts & Beach Bite Alerts
  const [selectedZone, setSelectedZone] = useState<CampusZoneId>('library');
  const [locationMode, setLocationMode] = useState<'gps' | 'manual'>('gps');
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [onlyBeachBites, setOnlyBeachBites] = useState(false);
  const [foodItems, setFoodItems] = useState<FoodOption[]>([]);
  const [selectedFood, setSelectedFood] = useState<FoodOption | null>(null);
  const [loadingFood, setLoadingFood] = useState(true);
  const [foodError, setFoodError] = useState<string | null>(null);

  // Use Case #10 state: Live Study Spot Crowd-Density Verification
  const [studySpots, setStudySpots] = useState<StudySpot[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<StudySpot | null>(null);
  const [loadingSpots, setLoadingSpots] = useState(true);
  const [spotsError, setSpotsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const detected = await detectStudentZone();
      if (!active) return;
      setSelectedZone(detected.zone.id);
      setLocationMode(detected.source);
      if (detected.errorMessage) {
        setLocationNotice(detected.errorMessage);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingFood(true);
    setFoodError(null);

    const timer = setTimeout(async () => {
      try {
        const results = await fetchNearbyFoodAndBeachBites(selectedZone, onlyBeachBites);
        if (!active) return;
        setFoodItems(results);
        setSelectedFood((prev) =>
          prev && results.some((r) => r.id === prev.id) ? prev : results[0] ?? null
        );
      } catch {
        if (!active) return;
        setFoodError('Food information is currently unavailable.');
        setFoodItems([]);
      } finally {
        if (active) setLoadingFood(false);
      }
    }, 100);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [selectedZone, onlyBeachBites]);

  useEffect(() => {
    let active = true;
    setLoadingSpots(true);
    setSpotsError(null);

    fetchStudySpotCrowdedness()
      .then((spots) => {
        if (!active) return;
        setStudySpots(spots);
        setSelectedSpot((prev) =>
          prev ? spots.find((s) => s.id === prev.id) ?? spots[0] ?? null : spots[0] ?? null
        );
      })
      .catch(() => {
        if (!active) return;
        setSpotsError('Unable to display current crowdedness information.');
      })
      .finally(() => {
        if (active) setLoadingSpots(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const currentZoneLabel =
    CAMPUS_ZONES.find((z) => z.id === selectedZone)?.label ?? 'CSULB Campus';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* USE CASE #9: Geofenced Food Broadcasts and Beach Bite Alerts */}
      <section
        style={{
          background: '#FFFFFF',
          border: '1px solid #E5E7EB',
          borderRadius: '1rem',
          padding: '20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '12px',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
              🍽️ Geofenced Food & Beach Bites Alerts
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#4B5563' }}>
              Active Zone: <strong>{currentZoneLabel}</strong> ({locationMode === 'gps' ? 'GPS Detected' : 'Manual Selection'})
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
                  setLocationNotice(null);
                }}
                style={{
                  marginLeft: '4px',
                  padding: '6px 10px',
                  borderRadius: '0.5rem',
                  border: '1px solid #D1D5DB',
                  background: '#FFFFFF',
                }}
              >
                {CAMPUS_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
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

        {locationNotice && (
          <div
            style={{
              background: '#FEF3C7',
              color: '#92400E',
              padding: '10px 12px',
              borderRadius: '0.5rem',
              fontSize: '12px',
              fontWeight: 600,
              marginBottom: '12px',
            }}
          >
            {locationNotice}
          </div>
        )}

        {loadingFood ? (
          <p style={{ fontSize: '13px', color: '#6B7280' }}>Checking nearby food options and alerts...</p>
        ) : foodError ? (
          <p style={{ fontSize: '13px', color: '#B91C1C', fontWeight: 700 }}>{foodError}</p>
        ) : foodItems.length === 0 ? (
          <div
            style={{
              background: '#F9FAFB',
              border: '1px dashed #D1D5DB',
              borderRadius: '0.75rem',
              padding: '16px',
              fontSize: '13px',
              color: '#4B5563',
            }}
          >
            No active food options or Beach Bites alerts near <strong>{currentZoneLabel}</strong> right now. Try selecting another campus zone.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
            {foodItems.map((item) => {
              const isSelected = selectedFood?.id === item.id;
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
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '0.5rem',
                      background: item.type === 'Beach Bites' ? '#FFC72C' : '#E0F2FE',
                      color: '#002B49',
                    }}
                  >
                    {item.type}
                  </span>
                  <h4 style={{ margin: '8px 0 4px', fontSize: '15px', fontWeight: 800, color: '#111827' }}>
                    {item.name}
                  </h4>
                  <p style={{ margin: '2px 0', fontSize: '12px', color: '#4B5563' }}>
                    📍 {item.locationLabel} (~{item.distanceMeters}m away)
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#374151' }}>{item.description}</p>
                  <p style={{ margin: '6px 0 0', fontSize: '11px', fontWeight: 700, color: '#059669' }}>
                    {item.perksOrHours}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {selectedFood && (
          <div
            style={{
              marginTop: '14px',
              padding: '12px 14px',
              borderRadius: '0.75rem',
              background: '#F3F4F6',
              fontSize: '13px',
              color: '#111827',
            }}
          >
            <strong>Selected Alert / Option:</strong> {selectedFood.name} — {selectedFood.description}
          </div>
        )}
      </section>

      {/* USE CASE #10: Live Study Spot Crowd-Density Verification */}
      <section
        style={{
          background: '#FFFFFF',
          border: '1px solid #E5E7EB',
          borderRadius: '1rem',
          padding: '20px',
        }}
      >
        <h3 style={{ margin: '0 0 12px', fontSize: '18px', fontWeight: 800, color: '#111827' }}>
          📚 Live Study Spot Crowd-Density Verification
        </h3>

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

              return (
                <div
                  key={spot.id}
                  onClick={() => setSelectedSpot(spot)}
                  style={{
                    border: isSelected ? '2px solid #002B49' : '1px solid #E5E7EB',
                    borderRadius: '0.85rem',
                    padding: '14px',
                    cursor: 'pointer',
                    background: '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#111827' }}>
                      {spot.name}
                    </h4>
                    <span
                      style={{
                        ...badgeStyle,
                        fontSize: '11px',
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: '0.5rem',
                      }}
                    >
                      {hasData ? `${spot.crowdLevel} (${spot.occupancyPercent}%)` : 'Unavailable'}
                    </span>
                  </div>
                  <p style={{ margin: '8px 0 4px', fontSize: '12px', color: '#4B5563' }}>
                    {spot.floorOrArea}
                  </p>
                  <p style={{ margin: 0, fontSize: '11px', color: '#6B7280' }}>
                    {hasData && spot.lastUpdated
                      ? `Updated at ${spot.lastUpdated}`
                      : 'No current crowdedness data available'}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {selectedSpot && (
          <div
            style={{
              marginTop: '14px',
              padding: '12px 14px',
              borderRadius: '0.75rem',
              background: '#F3F4F6',
              fontSize: '13px',
              color: '#111827',
            }}
          >
            <strong>{selectedSpot.name} Details:</strong>{' '}
            {selectedSpot.occupancyPercent !== null && selectedSpot.crowdLevel !== 'Unavailable'
              ? `${selectedSpot.crowdLevel} (${selectedSpot.occupancyPercent}% full) — ${selectedSpot.notes ?? 'Current capacity active.'}`
              : 'Crowdedness information is currently unavailable for this location.'}
          </div>
        )}
      </section>
    </div>
  );
};

