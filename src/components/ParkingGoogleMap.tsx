// src/components/ParkingGoogleMap.tsx
// UC #8 sub-variation 1: parking lots on the real CSULB Google map, colored by congestion.
// Uses the same API key and loader as CampusMap.tsx (VITE_GOOGLE_MAPS_API_KEY).
// If Google Maps can't load (no key, offline), it shows `fallback` instead.
import React, { useEffect, useRef, useState } from 'react';
import { setOptions, importLibrary } from '@googlemaps/js-api-loader';
import type { CampusBuilding, CongestionStatus, RankedLot } from '../phase2/services/campusPlaces';

const STATUS_COLOR: Record<CongestionStatus, string> = { Green: '#16A34A', Yellow: '#CA8A04', Red: '#DC2626' };

function getGoogleMapsApiKey(): string {
  const env = (import.meta as { env?: Record<string, string> }).env;
  return String(env?.VITE_GOOGLE_MAPS_API_KEY || '').trim();
}

export const ParkingGoogleMap: React.FC<{
  lots: RankedLot[];
  destination: CampusBuilding;
  selectedLotId: string | null;
  overflowLotId?: string;
  onSelectLot: (id: string | null) => void;
  fallback: React.ReactNode;
}> = ({ lots, destination, selectedLotId, overflowLotId, onSelectLot, fallback }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const overlaysRef = useRef<Array<google.maps.Marker | google.maps.Polyline>>([]);
  const infoRef = useRef<google.maps.InfoWindow | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(() =>
    getGoogleMapsApiKey() ? null : 'Add VITE_GOOGLE_MAPS_API_KEY to .env to show the Google map.'
  );

  // Load Google Maps once (same options as CampusMap, so the shared loader is reused).
  useEffect(() => {
    const key = getGoogleMapsApiKey();
    if (!key) return;
    let cancelled = false;
    (async () => {
      try {
        setOptions({ key, v: 'weekly' });
        const { Map, InfoWindow } = (await importLibrary('maps')) as google.maps.MapsLibrary;
        if (cancelled || !containerRef.current) return;
        mapRef.current = new Map(containerRef.current, {
          center: destination,
          zoom: 16,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: 'cooperative',
          clickableIcons: false,
        });
        infoRef.current = new InfoWindow();
        setReady(true);
      } catch (err) {
        if (!cancelled) setFailed(err instanceof Error ? err.message : 'Google Maps could not load.');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw lots, destination and overflow route whenever the data or selection changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    overlaysRef.current.forEach((o) => o.setMap(null));
    overlaysRef.current = [];

    const bounds = new google.maps.LatLngBounds();
    bounds.extend(destination);

    const destMarker = new google.maps.Marker({
      map,
      position: destination,
      title: `Destination: ${destination.name}`,
      zIndex: 900,
      label: { text: '★', color: '#002B49', fontSize: '16px', fontWeight: '900' },
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 14,
        fillColor: '#FFC72C',
        fillOpacity: 1,
        strokeColor: '#002B49',
        strokeWeight: 3,
      },
    });
    overlaysRef.current.push(destMarker);

    for (const lot of lots) {
      bounds.extend(lot);
      const selected = lot.id === selectedLotId;
      const marker = new google.maps.Marker({
        map,
        position: { lat: lot.lat, lng: lot.lng },
        title: `${lot.name}: ${lot.status}, ${lot.occupancyPercent}% full, ${lot.walkMinutes} min walk`,
        zIndex: selected ? 1000 : 500,
        label: { text: `${lot.occupancyPercent}%`, color: '#FFFFFF', fontSize: '11px', fontWeight: '800' },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: selected ? 20 : 17,
          fillColor: STATUS_COLOR[lot.status],
          fillOpacity: 0.95,
          strokeColor: selected ? '#002B49' : '#FFFFFF',
          strokeWeight: selected ? 4 : 2,
        },
      });
      marker.addListener('click', () => onSelectLot(selected ? null : lot.id));
      overlaysRef.current.push(marker);

      if (selected && infoRef.current) {
        const box = document.createElement('div');
        box.style.cssText = 'font: 13px system-ui, sans-serif; line-height: 1.4; color: #111827;';
        const title = document.createElement('strong');
        title.textContent = lot.name;
        const details = document.createElement('div');
        details.textContent = `${lot.status} • ${lot.occupancyPercent}% full • ~${lot.estimatedSpots} spots • ${lot.walkMinutes} min walk to ${destination.name}`;
        box.append(title, details);
        infoRef.current.setContent(box);
        infoRef.current.open({ map, anchor: marker });
      }
    }
    if (!selectedLotId) infoRef.current?.close();

    const overflow = lots.find((l) => l.id === overflowLotId);
    if (overflow) {
      const line = new google.maps.Polyline({
        map,
        path: [{ lat: overflow.lat, lng: overflow.lng }, destination],
        strokeOpacity: 0,
        icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#16A34A', strokeWeight: 4, scale: 3 }, offset: '0', repeat: '14px' }],
      });
      overlaysRef.current.push(line);
    }

    map.fitBounds(bounds, 48);
  }, [ready, lots, destination, selectedLotId, overflowLotId, onSelectLot]);

  useEffect(
    () => () => {
      overlaysRef.current.forEach((o) => o.setMap(null));
      infoRef.current?.close();
    },
    []
  );

  if (failed) {
    return (
      <>
        <p style={{ margin: '0 0 8px', fontSize: '12px', color: '#6B7280' }}>Showing the simple map: {failed}</p>
        {fallback}
      </>
    );
  }

  return (
    <div>
      <div
        ref={containerRef}
        role="region"
        aria-label={`Google map of campus parking. Destination ${destination.name}.`}
        style={{ width: '100%', height: '380px', borderRadius: '0.8rem', border: '1px solid #CBD5E1', background: '#E5E7EB' }}
      />
      {!ready && <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#6B7280' }}>Loading Google map…</p>}
      <div style={{ display: 'flex', gap: '14px', fontSize: '11px', color: '#4B5563', padding: '6px 2px 0', flexWrap: 'wrap' }}>
        <span><span style={{ color: STATUS_COLOR.Green }}>●</span> Under 70%</span>
        <span><span style={{ color: STATUS_COLOR.Yellow }}>●</span> 70–89%</span>
        <span><span style={{ color: STATUS_COLOR.Red }}>●</span> 90%+ (near full)</span>
        <span>★ Destination • tap a lot for details • green dashes = route from the overflow lot</span>
      </div>
    </div>
  );
};

export default ParkingGoogleMap;
