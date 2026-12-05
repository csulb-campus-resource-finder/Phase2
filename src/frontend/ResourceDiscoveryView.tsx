import React, { useEffect, useState } from 'react';

const fetchCampusDiscovery = (params: {
  destLat: number;
  destLng: number;
  destLabel: string;
  sortBy: 'congestion' | 'distance';
  selectedLotId?: string;
  simulateFailure: boolean;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) query.set(key, String(value));
  });

  return fetch(`/api/campus-discovery?${query.toString()}`).then((response) => {
    if (!response.ok) throw new Error('Failed to fetch campus discovery data');
    return response.json();
  });
};

const DESTINATION_PRESETS = [
  { label: 'University Library', lat: 33.7772, lng: -118.1144 },
  { label: 'ECS / VEC (Engineering)', lat: 33.7824, lng: -118.1116 },
  { label: 'Horn Center', lat: 33.7805, lng: -118.1155 },
  { label: 'University Student Union (USU)', lat: 33.7812, lng: -118.1137 },
];

export const ResourceDiscoveryView: React.FC = () => {
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [sortBy, setSortBy] = useState<'congestion' | 'distance'>('congestion');
  const [destIndex, setDestIndex] = useState<number>(0);
  const [selectedLotId, setSelectedLotId] = useState<string | undefined>(undefined);
  const [simulateFailure, setSimulateFailure] = useState<boolean>(false);
  const [data, setData] = useState<any>(null);

  const dest = DESTINATION_PRESETS[destIndex];

  useEffect(() => {
    fetchCampusDiscovery({
      destLat: dest.lat,
      destLng: dest.lng,
      destLabel: dest.label,
      sortBy,
      selectedLotId,
      simulateFailure,
    })
      .then((json) => {
        if (json?.success) setData(json.data);
      })
      .catch(() => {});
  }, [dest.lat, dest.lng, dest.label, sortBy, selectedLotId, simulateFailure]);

  const badgeColor = (level: string) => {
    if (level === 'RED') return '#DC2626';
    if (level === 'YELLOW') return '#D97706';
    return '#059669';
  };

  return (
    <div style={{ padding: '24px 20px', maxWidth: '1100px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h2>Campus Resource Discovery & Live Parking Traffic</h2>

      {data?.bannerMessage && (
        <div
          style={{
            background: '#FEF3C7',
            border: '1.5px solid #F59E0B',
            color: '#92400E',
            padding: '12px 16px',
            borderRadius: '0.75rem',
            fontWeight: 700,
            marginBottom: '16px',
          }}
        >
          {data.bannerMessage}
        </div>
      )}

      {data?.overflowRecommendation?.triggered && (
        <div
          style={{
            background: '#FEE2E2',
            border: '1.5px solid #DC2626',
            color: '#7F1D1D',
            padding: '12px 16px',
            borderRadius: '0.75rem',
            fontWeight: 700,
            marginBottom: '16px',
          }}
        >
          {data.overflowRecommendation.fullLotName} is full — Nearest overflow:{' '}
          <strong>{data.overflowRecommendation.nearestOverflowLot.name}</strong> (
          {data.overflowRecommendation.walkingTimeFromOverflowMinutes} min walk to {dest.label})
        </div>
      )}

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <select
          value={destIndex}
          onChange={(e) => setDestIndex(Number(e.target.value))}
          style={{ padding: '8px 12px', borderRadius: '0.5rem' }}
        >
          {DESTINATION_PRESETS.map((p, idx) => (
            <option key={p.label} value={idx}>
              Destination: {p.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setSortBy(sortBy === 'congestion' ? 'distance' : 'congestion')}
          style={{ padding: '8px 14px', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer' }}
        >
          Sort: {sortBy === 'congestion' ? 'Lowest Traffic Congestion' : 'Shortest Distance to Class'}
        </button>

        <button
          type="button"
          onClick={() => setViewMode(viewMode === 'list' ? 'map' : 'list')}
          style={{ padding: '8px 14px', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer' }}
        >
          Switch to {viewMode === 'list' ? 'Map Overlay View' : 'Itemized Structure List'}
        </button>

        <button
          type="button"
          onClick={() => setSimulateFailure((prev) => !prev)}
          style={{ padding: '8px 14px', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer' }}
        >
          {simulateFailure ? 'Restore Live Telemetry' : 'Test Sensor Offline Fallback'}
        </button>
      </div>

      {viewMode === 'map' ? (
        <div
          style={{
            border: '1.5px solid #CBD5E1',
            borderRadius: '1rem',
            padding: '20px',
            background: '#F8FAFC',
            marginBottom: '16px',
          }}
        >
          <strong>Interactive Map Overlay ({dest.label})</strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
            {(data?.lots ?? []).map((lot: any) => (
              <button
                key={lot.lotId}
                type="button"
                onClick={() => setSelectedLotId(lot.lotId)}
                style={{
                  padding: '10px 14px',
                  borderRadius: '0.75rem',
                  border: `2px solid ${badgeColor(lot.congestion)}`,
                  background: selectedLotId === lot.lotId ? '#FEF3C7' : '#FFFFFF',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                {lot.name} • {lot.congestion} ({lot.occupancyPercent}%) • {lot.estimatedWalkMinutes}m walk
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '12px' }}>
          {(data?.lots ?? []).map((lot: any) => (
            <div
              key={lot.lotId}
              onClick={() => setSelectedLotId(lot.lotId)}
              style={{
                border: '1px solid #E5E7EB',
                borderRadius: '0.85rem',
                padding: '14px 18px',
                background: '#FFFFFF',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: 'pointer',
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: '16px' }}>
                  {lot.name}{' '}
                  <span style={{ color: badgeColor(lot.congestion), marginLeft: '8px' }}>
                    [{lot.congestion}]
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#4B5563', marginTop: '4px' }}>
                  {lot.occupancyPercent}% full (~{lot.estimatedSpotsAvailable} spots est.) •{' '}
                  {lot.estimatedWalkMinutes} min walk ({lot.distanceMeters}m) to {dest.label}
                </div>
              </div>
              <span style={{ fontSize: '12px', color: '#6B7280' }}>
                {lot.isFull ? 'FULL' : 'Select'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};