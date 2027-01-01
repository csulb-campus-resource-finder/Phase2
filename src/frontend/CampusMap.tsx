import React, { useEffect, useRef, useState } from 'react';
import { setOptions, importLibrary } from '@googlemaps/js-api-loader';
import { fetchNextClass } from '../phase2/services/CampusIntelligenceService';

interface CampusResource {
  id: string;
  name: string;
  shortLabel: string;
  mapCode?: string;
  category: 'study' | 'food' | 'services' | 'parking';
  status: string;
  walkTime: string;
  amenities: string;
  address: string;
  description: string;
  lat: number;
  lng: number;
  zoom: number;
  concept3dLocationId?: string;
}

const CSULB_MAP_ID = '1314';
const CSULB_CENTER: google.maps.LatLngLiteral = { lat: 33.7812, lng: -118.1145 };
const ROUTE_ORIGIN: google.maps.LatLngLiteral = { lat: 33.7771, lng: -118.1148 }; // University Library
const STORAGE_KEY = 'csulb_campus_map_resources_v2';

const INITIAL_RESOURCES: CampusResource[] = [
  {
    id: 'lib',
    name: 'University Library',
    shortLabel: 'LIB',
    mapCode: 'LIB',
    category: 'study',
    status: 'Open until 11 PM',
    walkTime: '4 min walk',
    amenities: 'Wi-Fi • Quiet Study • Computer Labs',
    address: 'University Library, CSULB',
    description: 'Main campus library at California State University, Long Beach.',
    lat: 33.7771,
    lng: -118.1148,
    zoom: 18,
    concept3dLocationId: '91209',
  },
  {
    id: 'usu',
    name: 'University Student Union (USU)',
    shortLabel: 'USU',
    mapCode: 'USU',
    category: 'food',
    status: 'Open until 9 PM',
    walkTime: '7 min walk',
    amenities: 'Food Court • Lounge • Games Room',
    address: 'University Student Union, CSULB',
    description: 'Central student union hub near University Dining Plaza.',
    lat: 33.7813,
    lng: -118.1135,
    zoom: 18,
    concept3dLocationId: '91380',
  },
  {
    id: 'bookstore',
    name: 'CSULB Bookstore',
    shortLabel: 'BKS',
    mapCode: 'BKS',
    category: 'services',
    status: 'Open until 6 PM',
    walkTime: '6 min walk',
    amenities: 'Textbooks • Supplies • Beach Gear',
    address: 'CSULB Bookstore, Long Beach',
    description: 'Official campus bookstore on W Campus Dr.',
    lat: 33.7798,
    lng: -118.1142,
    zoom: 18,
    concept3dLocationId: '91382',
  },
  {
    id: 'vec',
    name: 'Vivian Engineering Center (VEC)',
    shortLabel: 'VEC',
    mapCode: 'VEC',
    category: 'study',
    status: 'Open until 10 PM',
    walkTime: '5 min walk',
    amenities: 'CECS Labs • Study Lounges • Tutoring',
    address: 'Vivian Engineering Center, CSULB',
    description: 'Engineering facility near The Outpost Grill and ECS.',
    lat: 33.7828,
    lng: -118.1104,
    zoom: 18,
  },
  {
    id: 'ecs',
    name: 'Engineering & Computer Science (ECS)',
    shortLabel: 'ECS',
    mapCode: 'ECS',
    category: 'study',
    status: 'Open until 10 PM',
    walkTime: '5 min walk',
    amenities: 'CS Labs • Lecture Halls • Faculty Offices',
    address: 'Engineering and Computer Science, CSULB',
    description: 'Computer science and engineering building on east campus.',
    lat: 33.7835,
    lng: -118.1103,
    zoom: 18,
  },
  {
    id: 'horn',
    name: 'Horn Center',
    shortLabel: 'Horn Center',
    category: 'study',
    status: 'Open Weekday Hours',
    walkTime: '4 min walk',
    amenities: 'Computer Labs • Study Rooms • Advising',
    address: 'Horn Center, CSULB',
    description: 'Academic computing and study center near Coast Guard Dr.',
    lat: 33.7833,
    lng: -118.1141,
    zoom: 18,
  },
  {
    id: 'brotman',
    name: 'Brotman Hall',
    shortLabel: 'BH',
    mapCode: 'BH',
    category: 'services',
    status: 'Open Weekday Hours',
    walkTime: '5 min walk',
    amenities: 'Enrollment Services • Financial Aid • Advising',
    address: 'Brotman Hall, CSULB',
    description: 'Administrative building along Brotman Dr.',
    lat: 33.7827,
    lng: -118.115,
    zoom: 18,
  },
  {
    id: 'peterson',
    name: 'Peterson Hall 1 (PH1)',
    shortLabel: 'PH1',
    mapCode: 'PH1',
    category: 'study',
    status: 'Open Weekday Hours',
    walkTime: '5 min walk',
    amenities: 'Lecture Halls • Classrooms • Study Areas',
    address: 'Peterson Hall 1, CSULB',
    description: 'Classroom building near W Campus Dr and East Rd.',
    lat: 33.7789,
    lng: -118.1125,
    zoom: 18,
  },
  {
    id: 'hsci',
    name: 'Hall of Science (HSCI)',
    shortLabel: 'HSCI',
    mapCode: 'HSCI',
    category: 'study',
    status: 'Open Weekday Hours',
    walkTime: '6 min walk',
    amenities: 'Science Labs • Lecture Halls • Faculty Labs',
    address: 'Hall of Science, CSULB',
    description: 'Natural sciences building near University Dining Plaza.',
    lat: 33.7798,
    lng: -118.1125,
    zoom: 18,
  },
  {
    id: 'cob',
    name: 'College of Business (COB)',
    shortLabel: 'COB',
    mapCode: 'COB',
    category: 'study',
    status: 'Open Weekday Hours',
    walkTime: '6 min walk',
    amenities: 'Classrooms • Advising • Career Center',
    address: 'College of Business, CSULB',
    description: 'College of Business building on campus.',
    lat: 33.7841,
    lng: -118.1161,
    zoom: 18,
  },
  {
    id: 'srwc',
    name: 'Student Recreation & Wellness Center (SRWC)',
    shortLabel: 'SRWC',
    mapCode: 'SRWC',
    category: 'services',
    status: 'Open Daily',
    walkTime: '8 min walk',
    amenities: 'Fitness Center • Indoor Pool • Climbing Wall',
    address: 'Student Recreation & Wellness Center, CSULB',
    description: 'Campus recreation and wellness center.',
    lat: 33.7852,
    lng: -118.1091,
    zoom: 18,
  },
  {
    id: 'pyramid',
    name: 'Walter Pyramid',
    shortLabel: 'PYR',
    mapCode: 'PYR',
    category: 'services',
    status: 'Open Event Hours',
    walkTime: '8 min walk',
    amenities: 'Athletics • Fitness • Arena',
    address: 'Walter Pyramid, Long Beach',
    description: 'Indoor arena on north campus.',
    lat: 33.7873,
    lng: -118.1144,
    zoom: 18,
  },
  {
    id: 'outpost',
    name: 'The Outpost Grill & Dining',
    shortLabel: 'OP',
    mapCode: 'OP',
    category: 'food',
    status: 'Open Campus Hours',
    walkTime: '7 min walk',
    amenities: 'Dining • Casual Meals • Seating',
    address: 'The Outpost Grill, CSULB',
    description: 'Campus dining location near VEC and Design Center.',
    lat: 33.7823,
    lng: -118.1103,
    zoom: 18,
  },
  {
    id: 'g1',
    name: 'G1 Parking Lot',
    shortLabel: 'G1',
    mapCode: 'G1',
    category: 'parking',
    status: 'Student Permit Parking',
    walkTime: '6 min walk',
    amenities: 'Student/General Parking',
    address: 'G1 Parking Lot, CSULB',
    description: 'Campus parking lot G1.',
    lat: 33.7817,
    lng: -118.1192,
    zoom: 18,
  },
  {
    id: 'g2',
    name: 'G2 Parking Lot',
    shortLabel: 'G2',
    mapCode: 'G2',
    category: 'parking',
    status: 'Student Permit Parking',
    walkTime: '5 min walk',
    amenities: 'Student/General Parking • Near Japanese Garden',
    address: 'G2 Parking Lot, CSULB',
    description: 'Campus parking lot G2 near Earl Burns Miller Japanese Garden.',
    lat: 33.7839,
    lng: -118.1208,
    zoom: 18,
    concept3dLocationId: '91383',
  },
  {
    id: 'g3',
    name: 'G3 Parking Lot',
    shortLabel: 'G3',
    mapCode: 'G3',
    category: 'parking',
    status: 'Student Permit Parking',
    walkTime: '5 min walk',
    amenities: 'Student/General Parking',
    address: 'G3 Parking Lot, CSULB',
    description: 'Campus parking lot G3.',
    lat: 33.7829,
    lng: -118.1173,
    zoom: 18,
  },
  {
    id: 'g4',
    name: 'G4 Parking Lot',
    shortLabel: 'G4',
    mapCode: 'G4',
    category: 'parking',
    status: 'Student Permit Parking',
    walkTime: '5 min walk',
    amenities: 'Student/General Parking',
    address: 'G4 Parking Lot, CSULB',
    description: 'Campus parking lot G4.',
    lat: 33.7844,
    lng: -118.1184,
    zoom: 18,
  },
  {
    id: 'g6',
    name: 'G6 Parking Lot',
    shortLabel: 'G6',
    mapCode: 'G6',
    category: 'parking',
    status: 'Student Permit Parking',
    walkTime: '6 min walk',
    amenities: 'Student/General Parking',
    address: 'G6 Parking Lot, CSULB',
    description: 'Campus parking lot G6.',
    lat: 33.7849,
    lng: -118.1174,
    zoom: 18,
  },
  {
    id: 'palo-verde-structure',
    name: 'Palo Verde North Parking Structure',
    shortLabel: 'PV PKG',
    mapCode: 'PV PKG',
    category: 'parking',
    status: 'Multi-Level Permit Parking',
    walkTime: '6 min walk',
    amenities: 'Covered Parking • EV Stations',
    address: 'Palo Verde North Parking Structure, CSULB',
    description: 'Multi-level campus parking structure on Palo Verde Ave.',
    lat: 33.7872,
    lng: -118.1094,
    zoom: 18,
  },
];

const normalizeSearchText = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const formatLocationTitle = (res: CampusResource): string => {
  if (!res.mapCode) return res.name;
  const codeTag = `(${res.mapCode})`.toLowerCase();
  return res.name.toLowerCase().includes(codeTag) ? res.name : `${res.name} (${res.mapCode})`;
};

const getCanonicalLocationKey = (res: CampusResource): string => {
  const code = normalizeSearchText(res.mapCode ?? '');
  if (code) return `code:${code}`;
  const withoutParens = normalizeSearchText(res.name.replace(/\([^)]*\)/g, ' '));
  return `name:${withoutParens || normalizeSearchText(res.name)}`;
};

const deduplicateResources = (items: CampusResource[]): CampusResource[] => {
  const seen = new Set<string>();
  const result: CampusResource[] = [];

  for (const item of items) {
    if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') continue;
    const key = getCanonicalLocationKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }

  return result;
};

const persistResources = (items: CampusResource[]): void => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(deduplicateResources(items)));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
};

const loadSavedResources = (): CampusResource[] => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return INITIAL_RESOURCES;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_RESOURCES;
    const parsed = JSON.parse(raw) as CampusResource[];
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_RESOURCES;

    const validSaved = parsed.filter(
      (item): item is CampusResource =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.lat === 'number' &&
        Number.isFinite(item.lat) &&
        typeof item.lng === 'number' &&
        Number.isFinite(item.lng)
    );

    const savedById = new Map<string, CampusResource>();
    validSaved.forEach((item) => {
      savedById.set(item.id, item);
    });

    const mergedInitial = INITIAL_RESOURCES.map((base) => {
      const saved = savedById.get(base.id);
      return saved ? { ...base, lat: saved.lat, lng: saved.lng } : base;
    });

    const initialIds = new Set(INITIAL_RESOURCES.map((r) => r.id));
    const initialKeys = new Set(INITIAL_RESOURCES.map((r) => getCanonicalLocationKey(r)));

    const customSaved = deduplicateResources(
      validSaved.filter(
        (item) => !initialIds.has(item.id) && !initialKeys.has(getCanonicalLocationKey(item))
      )
    );

    const combined = deduplicateResources([...customSaved, ...mergedInitial]);
    persistResources(combined);
    return combined;
  } catch {
    return INITIAL_RESOURCES;
  }
};

const getGoogleMapsApiKey = (): string => {
  const viteKey =
    typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env
      ? (import.meta as { env?: Record<string, string> }).env?.VITE_GOOGLE_MAPS_API_KEY
      : undefined;
  const craKey =
    typeof process !== 'undefined' && process.env
      ? process.env.REACT_APP_GOOGLE_MAPS_API_KEY
      : undefined;
  return (viteKey || craKey || '').trim();
};

const levenshteinDistance = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
};

const scoreResourceMatch = (res: CampusResource, rawQuery: string): number => {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 1;

  const codeNorm = normalizeSearchText(res.mapCode ?? '');
  const labelNorm = normalizeSearchText(res.shortLabel);
  const nameNorm = normalizeSearchText(res.name);
  const searchable = normalizeSearchText(
    `${res.name} ${res.shortLabel} ${res.mapCode ?? ''} ${res.category} ${res.amenities} ${res.address}`
  );

  if (codeNorm && codeNorm === qNorm) return 100;
  if (labelNorm === qNorm) return 95;
  if (nameNorm === qNorm) return 90;
  if (codeNorm && codeNorm.startsWith(qNorm)) return 80;
  if (nameNorm.startsWith(qNorm)) return 75;
  if (searchable.includes(qNorm)) return 65;

  const qTokens = qNorm.split(' ').filter(Boolean);
  const targetTokens = searchable.split(' ').filter(Boolean);

  const allMatched = qTokens.every((qTok) =>
    targetTokens.some((tTok) => {
      if (tTok === qTok || tTok.includes(qTok) || qTok.includes(tTok)) return true;
      if (Math.min(qTok.length, tTok.length) < 4) return false;
      const maxEdits = Math.min(qTok.length, tTok.length) >= 6 ? 2 : 1;
      return levenshteinDistance(qTok, tTok) <= maxEdits;
    })
  );

  return allMatched ? 40 : 0;
};

export const CampusMap: React.FC = () => {
  const [resources, setResources] = useState<CampusResource[]>(() => loadSavedResources());
  const [selectedResource, setSelectedResource] = useState<CampusResource>(() => {
    const loaded = loadSavedResources();
    return loaded.find((r) => r.id === 'lib') ?? loaded[0];
  });
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [showResults, setShowResults] = useState<boolean>(false);
  const [isRoutingActive, setIsRoutingActive] = useState<boolean>(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(['lib']);
  const [currentZoom, setCurrentZoom] = useState<number>(16);
  const [zoomNotice, setZoomNotice] = useState<string | null>(null);
  const [showMapLabels, setShowMapLabels] = useState<boolean>(true);
  const [pinnedResourceId, setPinnedResourceId] = useState<string>('lib');
  const [copiedCoords, setCopiedCoords] = useState<boolean>(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState<boolean>(false);
  // UC #2: live location (ext. 1a) and walk/drive ETA (step 5)
  const [userLocation, setUserLocation] = useState<google.maps.LatLngLiteral | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [travelMode, setTravelMode] = useState<'WALKING' | 'DRIVING'>('WALKING');
  const [findingNextClass, setFindingNextClass] = useState<boolean>(false);
  const [nextClassMessage, setNextClassMessage] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const locationWatchIdRef = useRef<number | null>(null);
  const userMarkerRef = useRef<google.maps.Marker | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const routePolylineRef = useRef<google.maps.Polyline | null>(null);
  const selectResourceRef = useRef<(res: CampusResource) => void>(() => {});
  const onMarkerDraggedRef = useRef<(id: string, lat: number, lng: number) => void>(() => {});

  useEffect(() => {
    persistResources(resources);
  }, [resources]);

  useEffect(() => {
    const syncFromStorage = () => {
      const refreshed = loadSavedResources();
      setResources(refreshed);
      setSelectedResource((curr) => refreshed.find((r) => r.id === curr.id) ?? curr);
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        syncFromStorage();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncFromStorage();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const focusAndZoomLocation = (
    resource: CampusResource,
    routing = false,
    targetZoom = resource.zoom
  ) => {
    const latestResource = resources.find((r) => r.id === resource.id) ?? resource;
    const coords: google.maps.LatLngLiteral = {
      lat: latestResource.lat,
      lng: latestResource.lng,
    };
    setSelectedResource(latestResource);
    setPinnedResourceId(latestResource.id);
    setIsRoutingActive(routing);
    setShowResults(false);
    setCurrentZoom(targetZoom);
    setZoomNotice(
      `Pinned: ${latestResource.name} (${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}) • z${targetZoom}`
    );

    const map = mapInstanceRef.current;
    if (map) {
      if (routing) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(ROUTE_ORIGIN);
        bounds.extend(coords);
        map.fitBounds(bounds, 60);
      } else {
        map.panTo(coords);
        map.setZoom(targetZoom);
      }
    }
  };

  selectResourceRef.current = (resource: CampusResource) => {
    const latestResource = resources.find((r) => r.id === resource.id) ?? resource;
    setSearchQuery(latestResource.name);
    focusAndZoomLocation(latestResource, false, latestResource.zoom);
  };

  onMarkerDraggedRef.current = (id: string, lat: number, lng: number) => {
    setResources((prev) => {
      const next = deduplicateResources(
        prev.map((item) => {
          if (item.id !== id) return item;
          const updated = { ...item, lat, lng };
          setSelectedResource((curr) => (curr.id === id ? updated : curr));
          setPinnedResourceId(id);
          setZoomNotice(`Saved ${updated.shortLabel}: ${lat.toFixed(6)}, ${lng.toFixed(6)}`);
          return updated;
        })
      );
      persistResources(next);
      return next;
    });
  };

  useEffect(() => {
    const apiKey = getGoogleMapsApiKey();
    if (!apiKey) {
      setMapError(
        'Missing Google Maps API key. Set VITE_GOOGLE_MAPS_API_KEY (or REACT_APP_GOOGLE_MAPS_API_KEY) in your .env file.'
      );
      return;
    }

    let cancelled = false;

    const initMap = async () => {
      try {
        setOptions({
          key: apiKey,
          v: 'weekly',
        });

        const [{ Map }, geometryLib, routesLib] = await Promise.all([
          importLibrary('maps') as Promise<google.maps.MapsLibrary>,
          importLibrary('geometry') as Promise<google.maps.GeometryLibrary>,
          importLibrary('routes') as Promise<google.maps.RoutesLibrary>,
        ]);

        if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;
        void geometryLib;
        void routesLib;

        const map = new Map(mapContainerRef.current, {
          center: CSULB_CENTER,
          zoom: 16,
          mapId: CSULB_MAP_ID,
          disableDefaultUI: true,
          clickableIcons: true,
          gestureHandling: 'greedy',
        });

        map.addListener('zoom_changed', () => {
          const z = map.getZoom();
          if (typeof z === 'number') setCurrentZoom(z);
        });

        map.addListener('click', (e: google.maps.MapMouseEvent) => {
          if (!e.latLng) return;
          const lat = Number(e.latLng.lat().toFixed(6));
          const lng = Number(e.latLng.lng().toFixed(6));
          setZoomNotice(`Clicked: ${lat}, ${lng}`);
        });

        mapInstanceRef.current = map;
        setMapReady(true);
        setMapError(null);
      } catch (err) {
        if (!cancelled) {
          setMapError(
            err instanceof Error ? err.message : 'Failed to initialize Google Maps JavaScript API.'
          );
        }
      }
    };

    void initMap();

    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.setMap(null));
      markersRef.current = [];
      routePolylineRef.current?.setMap(null);
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const timer = window.setTimeout(() => {
      google.maps.event.trigger(map, 'resize');
      map.setCenter({ lat: selectedResource.lat, lng: selectedResource.lng });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isFullScreen, selectedResource.lat, selectedResource.lng]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!mapReady || !map) return;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    const nextMarkers: google.maps.Marker[] = [];

    resources.forEach((res) => {
      const isPinned = pinnedResourceId === res.id || selectedResource.id === res.id;
      const inCategory = activeCategory === 'all' || res.category === activeCategory;
      if (!inCategory && !isPinned) return;

      const marker = new google.maps.Marker({
        map,
        position: { lat: res.lat, lng: res.lng },
        title: `${res.name} (${res.lat.toFixed(6)}, ${res.lng.toFixed(6)})`,
        draggable: true,
        zIndex: isPinned ? 1000 : 10,
        label:
          showMapLabels || isPinned
            ? {
                text: isPinned ? `📌 ${res.shortLabel}` : res.shortLabel,
                color: '#002B49',
                fontSize: isPinned ? '12px' : '11px',
                fontWeight: '900',
              }
            : undefined,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: isPinned ? 12 : 8,
          fillColor: isPinned ? '#FFC72C' : '#002B49',
          fillOpacity: 0.95,
          strokeColor: isPinned ? '#002B49' : '#FFC72C',
          strokeWeight: 2,
          labelOrigin: new google.maps.Point(0, -1.9),
        },
      });

      marker.addListener('click', () => {
        selectResourceRef.current(res);
      });

      marker.addListener('dragend', (ev: google.maps.MapMouseEvent) => {
        if (!ev.latLng) return;
        const lat = Number(ev.latLng.lat().toFixed(6));
        const lng = Number(ev.latLng.lng().toFixed(6));
        onMarkerDraggedRef.current(res.id, lat, lng);
      });

      nextMarkers.push(marker);
    });

    markersRef.current = nextMarkers;
  }, [mapReady, resources, selectedResource, pinnedResourceId, activeCategory, showMapLabels]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!mapReady || !map) return;

    routePolylineRef.current?.setMap(null);
    routePolylineRef.current = null;

    if (!isRoutingActive) return;

    const destination: google.maps.LatLngLiteral = {
      lat: selectedResource.lat,
      lng: selectedResource.lng,
    };

    const origin = userLocation ?? ROUTE_ORIGIN;
    const isSamePoint =
      Math.abs(origin.lat - destination.lat) < 1e-6 &&
      Math.abs(origin.lng - destination.lng) < 1e-6;

    if (isSamePoint) {
      setZoomNotice(
        `Already at ${selectedResource.name} — select another location to show a route.`
      );
      return;
    }

    const drawFallbackLine = () => {
      routePolylineRef.current = new google.maps.Polyline({
        map,
        path: [origin, destination],
        strokeColor: '#002B49',
        strokeOpacity: 0.95,
        strokeWeight: 5,
        geodesic: true,
        zIndex: 999,
      });
    };

    if (typeof google !== 'undefined' && google.maps?.DirectionsService) {
      const directionsService = new google.maps.DirectionsService();
      directionsService.route(
        {
          origin,
          destination,
          travelMode: google.maps.TravelMode[travelMode],
        },
        (result, status) => {
          if (status === google.maps.DirectionsStatus.OK && result?.routes?.[0]?.overview_path) {
            routePolylineRef.current = new google.maps.Polyline({
              map,
              path: result.routes[0].overview_path,
              strokeColor: '#002B49',
              strokeOpacity: 0.95,
              strokeWeight: 5,
              geodesic: true,
              zIndex: 999,
            });
            const leg = result.routes[0].legs?.[0];
            if (leg?.distance?.text && leg?.duration?.text) {
              setZoomNotice(
                `${travelMode === 'DRIVING' ? 'Driving' : 'Walking'} route to ${selectedResource.name}${userLocation ? ' from your location' : ''}: ${leg.distance.text} (${leg.duration.text})`
              );
            }
          } else {
            drawFallbackLine();
          }
        }
      );
    } else {
      drawFallbackLine();
    }
  }, [mapReady, isRoutingActive, selectedResource, userLocation, travelMode]);

  // UC #2: show the student's live location on the map.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!mapReady || !map || !userLocation) return;
    if (!userMarkerRef.current) {
      userMarkerRef.current = new google.maps.Marker({
        map,
        position: userLocation,
        title: 'You are here',
        zIndex: 1000,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: '#2563EB',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 3,
        },
      });
    } else {
      userMarkerRef.current.setPosition(userLocation);
      userMarkerRef.current.setMap(map);
    }
  }, [mapReady, userLocation]);

  // Stop watching location when the map tab closes.
  useEffect(() => {
    return () => {
      if (locationWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(locationWatchIdRef.current);
      }
      userMarkerRef.current?.setMap(null);
    };
  }, []);

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError(
        "Location services aren't available in this browser. Turn on location in your device settings or use a browser that supports it."
      );
      return;
    }
    setLocationError(null);
    if (locationWatchIdRef.current !== null) navigator.geolocation.clearWatch(locationWatchIdRef.current);
    locationWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationError(null);
      },
      (err) => {
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? 'Location services are off for this app. Turn on location in your browser or phone settings (Settings → Privacy → Location Services), then tap "Use my location" again.'
            : "Couldn't find your location right now. Check that location services are on and try again."
        );
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
    );
  };

  // Straight-line estimate shown before a full route is drawn.
  const etaOrigin = userLocation ?? ROUTE_ORIGIN;
  const etaMeters = (() => {
    const R = 6371000;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(selectedResource.lat - etaOrigin.lat);
    const dLng = toRad(selectedResource.lng - etaOrigin.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(etaOrigin.lat)) * Math.cos(toRad(selectedResource.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  })();
  const etaWalkMinutes = Math.max(1, Math.round(etaMeters / 80));
  // Driving: ~25 km/h on surface streets plus ~3 minutes to park.
  const etaDriveMinutes = Math.max(2, Math.round(etaMeters / 420) + 3);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    setActiveCategory('all');

    const ranked = resources
      .map((res) => ({ res, score: scoreResourceMatch(res, trimmed) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    if (ranked.length > 0) {
      focusAndZoomLocation(ranked[0].res, false, ranked[0].res.zoom);
      return;
    }

    const formattedName = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    const shortCode = formattedName
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 6);

    const mapCenter = mapInstanceRef.current?.getCenter();
    const customResource: CampusResource = {
      id: `custom-${Date.now()}`,
      name: formattedName,
      shortLabel: shortCode || formattedName.toUpperCase(),
      mapCode: shortCode || undefined,
      category: 'services',
      status: 'Campus Facility Located',
      walkTime: '5-8 min walk',
      amenities: 'CSULB Campus Location',
      address: `${trimmed}, CSULB`,
      description: `${formattedName} pinned on Google Maps at CSULB. Drag pin to save exact spot.`,
      lat: mapCenter ? Number(mapCenter.lat().toFixed(6)) : CSULB_CENTER.lat,
      lng: mapCenter ? Number(mapCenter.lng().toFixed(6)) : CSULB_CENTER.lng,
      zoom: 18,
    };

    setResources((prev) => {
      const next = deduplicateResources([customResource, ...prev]);
      persistResources(next);
      return next;
    });
    focusAndZoomLocation(customResource, false, customResource.zoom);
  };

  const handleSelectResource = (resource: CampusResource) => {
    const latestResource = resources.find((r) => r.id === resource.id) ?? resource;
    setSearchQuery(latestResource.name);
    focusAndZoomLocation(latestResource, false, latestResource.zoom);
  };

  const handleResetSavedPins = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    setResources(INITIAL_RESOURCES);
    const defaultLib = INITIAL_RESOURCES[0];
    setSelectedResource(defaultLib);
    setPinnedResourceId(defaultLib.id);
    setZoomNotice('Restored default pin coordinates');
  };

  const handleCopyCoordinates = () => {
    const text = `lat: ${selectedResource.lat.toFixed(6)}, lng: ${selectedResource.lng.toFixed(6)}`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedCoords(true);
    window.setTimeout(() => setCopiedCoords(false), 1800);
  };

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const seenCanonicalKeys = new Set<string>();
  const filteredResources = resources
    .map((item) => ({ item, score: scoreResourceMatch(item, searchQuery) }))
    .filter(({ item, score }) => {
      const matchesSearch = !searchQuery.trim() || score > 0;
      const matchesCategory = activeCategory === 'all' || item.category === activeCategory;
      if (!matchesSearch || !matchesCategory) return false;

      const canonicalKey = getCanonicalLocationKey(item);
      if (seenCanonicalKeys.has(canonicalKey)) return false;
      seenCanonicalKeys.add(canonicalKey);
      return true;
    })
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);

  // "Find my next class": loads the student's schedule, picks the class that is on now
  // or coming up next, and shows the route to its building.
  const handleFindNextClass = async () => {
    setFindingNextClass(true);
    setNextClassMessage(null);
    try {
      const { next, isSample } = await fetchNextClass();
      const sampleNote = isSample ? ' (sample schedule — sign in and add your classes to see your own)' : '';
      if (!next) {
        setNextClassMessage({ kind: 'warn', text: `No upcoming classes found in your schedule this week${sampleNote}.` });
        return;
      }
      const resource = next.buildingId ? resources.find((r) => r.id === next.buildingId) : undefined;
      if (!resource) {
        setNextClassMessage({
          kind: 'warn',
          text: `Your next class is ${next.summary}. That building isn't on this map yet, so try searching for it above.`,
        });
        setSearchQuery(next.block.building);
        setShowResults(true);
        return;
      }
      setSearchQuery(resource.name);
      focusAndZoomLocation(resource, true, Math.max(17, resource.zoom - 1));
      setNextClassMessage({
        kind: 'ok',
        text: `🎓 Next class: ${next.summary}. Showing the ${travelMode === 'DRIVING' ? 'driving' : 'walking'} route to ${resource.name}${sampleNote}.`,
      });
    } catch {
      setNextClassMessage({ kind: 'warn', text: 'Could not load your schedule. Check your connection and try again.' });
    } finally {
      setFindingNextClass(false);
    }
  };

  const handleGetDirections = () => {
    focusAndZoomLocation(selectedResource, true, Math.max(17, selectedResource.zoom - 1));
  };

  const getConcept3dDirectionsUrl = (res: CampusResource): string => {
    const baseUrl = `https://map.concept3d.com/?id=${CSULB_MAP_ID}`;
    if (res.concept3dLocationId) {
      return `${baseUrl}#!ct/91209,${res.concept3dLocationId}`;
    }
    return `${baseUrl}#!s/${encodeURIComponent(res.name)}/mc/${res.lat},${res.lng}/z/${res.zoom}`;
  };

  const isBookmarked = bookmarkedIds.includes(selectedResource.id);

  return (
    <div
      style={{
        padding: '24px 20px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        maxWidth: '1200px',
        margin: '0 auto',
        color: '#1A1A1A',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '20px',
        }}
      >
        <div>
          <span
            style={{
              fontSize: '11px',
              fontWeight: '800',
              color: '#6B7280',
              letterSpacing: '1.2px',
              textTransform: 'uppercase',
            }}
          >
            CAMPUS RESOURCE FINDER • GOOGLE MAPS
          </span>
          <h2
            style={{
              margin: '4px 0 0 0',
              fontSize: '28px',
              fontWeight: '900',
              color: '#002B49',
              letterSpacing: '-0.5px',
            }}
          >
            Explore the Beach
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setIsFullScreen(!isFullScreen)}
          style={{
            padding: '10px 16px',
            background: '#002B49',
            color: '#FFC72C',
            border: 'none',
            borderRadius: '0.75rem',
            cursor: 'pointer',
            fontWeight: '800',
            fontSize: '13px',
            boxShadow: '0 2px 4px rgba(0,43,73,0.2)',
          }}
        >
          {isFullScreen ? 'Exit Fullscreen' : '🗺️ Expand Fullscreen'}
        </button>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
      >
        <div style={{ display: 'flex', gap: '10px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <span
              style={{
                position: 'absolute',
                left: '16px',
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '16px',
                color: '#6B7280',
              }}
            >
              🔍
            </span>
            <input
              type="text"
              placeholder="Search CSULB codes or names (e.g. USU, BKS, VEC, G2, G3, G6, PYR PKG, BH, COB)..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowResults(true);
              }}
              onFocus={() => setShowResults(true)}
              style={{
                width: '100%',
                padding: '14px 16px 14px 46px',
                borderRadius: '1rem',
                border: '1.5px solid #D1D5DB',
                fontSize: '15px',
                outline: 'none',
                background: '#FFFFFF',
                boxSizing: 'border-box',
                fontWeight: '600',
                color: '#1F2937',
                boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
              }}
            />
          </div>
          <button
            type="submit"
            style={{
              padding: '0 24px',
              background: '#002B49',
              color: '#FFC72C',
              border: 'none',
              borderRadius: '1rem',
              fontWeight: '900',
              fontSize: '15px',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(0,43,73,0.2)',
            }}
          >
            Search & Pin
          </button>
        </div>

        <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '4px' }}>
          {[
            { id: 'all', label: 'All', icon: '☷' },
            { id: 'study', label: 'Study', icon: '📖' },
            { id: 'food', label: 'Food', icon: '🍽️' },
            { id: 'services', label: 'Services', icon: '🏢' },
            { id: 'parking', label: 'Parking', icon: '🅿️' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setActiveCategory(cat.id);
                setShowResults(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 18px',
                borderRadius: '2rem',
                border: activeCategory === cat.id ? 'none' : '1.5px solid #E5E7EB',
                background: activeCategory === cat.id ? '#002B49' : '#FFFFFF',
                color: activeCategory === cat.id ? '#FFC72C' : '#374151',
                fontWeight: '800',
                fontSize: '14px',
                cursor: 'pointer',
                boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                whiteSpace: 'nowrap',
              }}
            >
              <span>{cat.icon}</span> {cat.label}
            </button>
          ))}
        </div>
      </form>

      {showResults && (
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '1rem',
            border: '1.5px solid #E5E7EB',
            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
            marginBottom: '20px',
            padding: '16px',
            maxHeight: '300px',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '10px',
            }}
          >
            <span
              style={{
                fontSize: '12px',
                fontWeight: '800',
                color: '#6B7280',
                textTransform: 'uppercase',
              }}
            >
              Campus Locations ({filteredResources.length})
            </span>
            <button
              type="button"
              onClick={() => setShowResults(false)}
              style={{
                background: 'none',
                border: 'none',
                color: '#6B7280',
                fontWeight: '800',
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              Close ✕
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {filteredResources.length === 0 && (
              <p role="status" style={{ margin: 0, padding: '12px 14px', borderRadius: '0.75rem', background: '#FEF2F2', color: '#991B1B', fontSize: '13px', fontWeight: 700 }}>
                No campus locations match "{searchQuery.trim()}". Try a building code like USU, VEC or G3, or a different name.
              </p>
            )}
            {filteredResources.map((res) => (
              <div
                key={res.id}
                onClick={() => handleSelectResource(res)}
                style={{
                  padding: '12px 14px',
                  borderRadius: '0.75rem',
                  background: selectedResource.id === res.id ? '#FEF3C7' : '#F9FAFB',
                  border:
                    selectedResource.id === res.id
                      ? '1.5px solid #FFC72C'
                      : '1px solid #E5E7EB',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontWeight: '900', color: '#002B49', fontSize: '15px' }}>
                    {formatLocationTitle(res)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>
                    {res.lat.toFixed(6)}, {res.lng.toFixed(6)} &nbsp;•&nbsp; {res.address}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '13px',
                    fontWeight: '800',
                    color: '#002B49',
                    background: '#FFC72C',
                    padding: '4px 12px',
                    borderRadius: '1rem',
                  }}
                >
                  Pin & Zoom 🔍
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          width: '100%',
          border: '1px solid #E5E7EB',
          borderRadius: '1.25rem',
          overflow: 'hidden',
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.08)',
          position: isFullScreen ? 'fixed' : 'relative',
          top: isFullScreen ? 0 : 'auto',
          left: isFullScreen ? 0 : 'auto',
          zIndex: isFullScreen ? 9999 : 1,
          background: '#F3F4F6',
          height: isFullScreen ? '100vh' : '520px',
          marginBottom: '20px',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '14px',
            left: '14px',
            zIndex: 500,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            background: 'rgba(0, 43, 73, 0.92)',
            color: '#FFFFFF',
            padding: '8px 12px',
            borderRadius: '0.75rem',
            fontSize: '12px',
            fontWeight: '800',
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
          }}
        >
          <span style={{ color: '#FFC72C' }}>📌 {selectedResource.shortLabel}</span>
          <span>•</span>
          <span>z{currentZoom}</span>
          <button
            type="button"
            onClick={() => {
              const z = mapInstanceRef.current?.getZoom();
              if (typeof z === 'number') mapInstanceRef.current?.setZoom(z + 1);
            }}
            title="Zoom In"
            style={{
              background: '#FFC72C',
              color: '#002B49',
              border: 'none',
              borderRadius: '6px',
              width: '24px',
              height: '24px',
              fontWeight: '900',
              cursor: 'pointer',
            }}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              const z = mapInstanceRef.current?.getZoom();
              if (typeof z === 'number') mapInstanceRef.current?.setZoom(z - 1);
            }}
            title="Zoom Out"
            style={{
              background: '#FFFFFF',
              color: '#002B49',
              border: 'none',
              borderRadius: '6px',
              width: '24px',
              height: '24px',
              fontWeight: '900',
              cursor: 'pointer',
            }}
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setShowMapLabels((prev) => !prev)}
            style={{
              background: showMapLabels ? '#FFC72C' : 'transparent',
              color: showMapLabels ? '#002B49' : '#FFFFFF',
              border: '1px solid rgba(255,199,44,0.6)',
              borderRadius: '6px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: '800',
              cursor: 'pointer',
            }}
          >
            {showMapLabels ? 'Labels: On' : 'Labels: Off'}
          </button>
          <button
            type="button"
            onClick={handleCopyCoordinates}
            style={{
              background: copiedCoords ? '#10B981' : 'transparent',
              color: copiedCoords ? '#FFFFFF' : '#FFC72C',
              border: '1px solid rgba(255,199,44,0.6)',
              borderRadius: '6px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: '800',
              cursor: 'pointer',
            }}
          >
            {copiedCoords
              ? 'Copied!'
              : `Copy ${selectedResource.lat.toFixed(5)}, ${selectedResource.lng.toFixed(5)}`}
          </button>
          <button
            type="button"
            onClick={handleResetSavedPins}
            style={{
              background: 'transparent',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.35)',
              borderRadius: '6px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: '800',
              cursor: 'pointer',
            }}
          >
            Reset Pins
          </button>
          <button
            type="button"
            onClick={() => {
              mapInstanceRef.current?.setCenter(CSULB_CENTER);
              mapInstanceRef.current?.setZoom(16);
              setIsRoutingActive(false);
              setZoomNotice(null);
            }}
            style={{
              background: 'transparent',
              color: '#FFC72C',
              border: '1px solid rgba(255,199,44,0.5)',
              borderRadius: '6px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: '800',
              cursor: 'pointer',
            }}
          >
            Reset View
          </button>
        </div>

        {zoomNotice && (
          <div
            style={{
              position: 'absolute',
              bottom: '14px',
              left: '14px',
              zIndex: 500,
              background: '#FFC72C',
              color: '#002B49',
              padding: '6px 12px',
              borderRadius: '0.6rem',
              fontSize: '12px',
              fontWeight: '900',
              boxShadow: '0 4px 10px rgba(0,0,0,0.2)',
            }}
          >
            📌 {zoomNotice}
          </div>
        )}

        {isFullScreen && (
          <button
            type="button"
            onClick={() => setIsFullScreen(false)}
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              zIndex: 10000,
              background: '#DC2626',
              color: '#fff',
              border: 'none',
              padding: '10px 16px',
              borderRadius: '0.75rem',
              cursor: 'pointer',
              fontWeight: '900',
              boxShadow: '0 4px 6px rgba(0,0,0,0.2)',
            }}
          >
            Close X
          </button>
        )}

        {mapError ? (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
              textAlign: 'center',
              color: '#002B49',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ fontWeight: '900', fontSize: '16px', marginBottom: '8px' }}>
              Google Maps Unavailable
            </div>
            <div style={{ fontSize: '13px', color: '#4B5563', maxWidth: '480px' }}>{mapError}</div>
          </div>
        ) : (
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
        )}
      </div>

      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '1.5rem',
          padding: '24px',
          border: '1px solid #E5E7EB',
          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span
              style={{
                fontSize: '11px',
                fontWeight: '800',
                color: '#6B7280',
                letterSpacing: '1px',
                textTransform: 'uppercase',
              }}
            >
              SELECTED LOCATION ({selectedResource.lat.toFixed(6)}, {selectedResource.lng.toFixed(6)} • z{currentZoom})
            </span>
            <h3
              style={{
                margin: '4px 0 6px 0',
                fontSize: '24px',
                fontWeight: '900',
                color: '#002B49',
                letterSpacing: '-0.3px',
              }}
            >
              {selectedResource.name}
            </h3>
            <p
              style={{
                margin: 0,
                fontSize: '14px',
                color: '#047857',
                fontWeight: '700',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#10B981',
                  display: 'inline-block',
                }}
              />
              {selectedResource.status} &nbsp;•&nbsp;{' '}
              <span style={{ color: '#4B5563' }}>
                🚶 {etaWalkMinutes} min • 🚗 {etaDriveMinutes} min{userLocation ? ' from you' : ' from campus center'}
              </span> &nbsp;•&nbsp;{' '}
              <span style={{ color: '#4B5563' }}>{selectedResource.amenities}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleBookmark(selectedResource.id)}
            title={isBookmarked ? 'Remove Bookmark' : 'Save Location'}
            style={{
              background: isBookmarked ? '#FEF3C7' : '#F3F4F6',
              border: isBookmarked ? '1.5px solid #FFC72C' : '1px solid #D1D5DB',
              borderRadius: '0.75rem',
              padding: '8px 12px',
              cursor: 'pointer',
              fontSize: '18px',
            }}
          >
            {isBookmarked ? '⭐ Saved' : '🔖 Save'}
          </button>
        </div>

        <div
          style={{
            backgroundColor: '#FAF9F5',
            borderRadius: '1rem',
            padding: '16px',
            border: '1px solid #E5E7EB',
            marginTop: '4px',
          }}
        >
          <h4
            style={{
              margin: '0 0 6px 0',
              fontSize: '13px',
              fontWeight: '800',
              color: '#002B49',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            📍 Location Details & Overview
          </h4>
          <p
            style={{
              margin: 0,
              fontSize: '14px',
              color: '#374151',
              lineHeight: '1.6',
              fontWeight: '500',
            }}
          >
            {selectedResource.description}
          </p>
        </div>

        {isRoutingActive && (
          <div
            style={{
              background: '#FEF3C7',
              color: '#92400E',
              padding: '10px 14px',
              borderRadius: '0.5rem',
              fontSize: '13px',
              fontWeight: '800',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>
              🧭 Route preview active to {selectedResource.name} ({selectedResource.lat.toFixed(4)},{' '}
              {selectedResource.lng.toFixed(4)})
            </span>
            <button
              type="button"
              onClick={() => focusAndZoomLocation(selectedResource, false, 16)}
              style={{
                background: 'none',
                border: 'none',
                color: '#92400E',
                fontWeight: '900',
                cursor: 'pointer',
                fontSize: '12px',
                textDecoration: 'underline',
              }}
            >
              Reset View
            </button>
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleFindNextClass}
            disabled={findingNextClass}
            style={{ padding: '8px 14px', borderRadius: '999px', border: 'none', background: '#FFC72C', color: '#002B49', fontWeight: 800, fontSize: '13px', cursor: findingNextClass ? 'wait' : 'pointer' }}
          >
            🎓 {findingNextClass ? 'Finding your next class…' : 'Find my next class'}
          </button>
          <button
            type="button"
            onClick={handleUseMyLocation}
            style={{ padding: '8px 14px', borderRadius: '999px', border: '1.5px solid #2563EB', background: userLocation ? '#DBEAFE' : '#FFFFFF', color: '#1D4ED8', fontWeight: 800, fontSize: '13px', cursor: 'pointer' }}
          >
            📍 {userLocation ? 'Using my location' : 'Use my location'}
          </button>
          <div role="group" aria-label="Travel mode" style={{ display: 'flex', gap: '6px' }}>
            {(['WALKING', 'DRIVING'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={travelMode === mode}
                onClick={() => setTravelMode(mode)}
                style={{ padding: '8px 14px', borderRadius: '999px', border: travelMode === mode ? 'none' : '1px solid #D1D5DB', background: travelMode === mode ? '#002B49' : '#FFFFFF', color: travelMode === mode ? '#FFC72C' : '#374151', fontWeight: 800, fontSize: '13px', cursor: 'pointer' }}
              >
                {mode === 'WALKING' ? `🚶 Walk (${etaWalkMinutes} min)` : `🚗 Drive (${etaDriveMinutes} min)`}
              </button>
            ))}
          </div>
        </div>
        {nextClassMessage && (
          <p
            role="status"
            style={{
              margin: 0,
              background: nextClassMessage.kind === 'ok' ? '#ECFDF5' : '#FFFBEB',
              color: nextClassMessage.kind === 'ok' ? '#065F46' : '#92400E',
              border: `1px solid ${nextClassMessage.kind === 'ok' ? '#A7F3D0' : '#FDE68A'}`,
              borderRadius: '0.5rem',
              padding: '8px 12px',
              fontSize: '13px',
              fontWeight: 700,
            }}
          >
            {nextClassMessage.text}
          </p>
        )}
        {locationError && (
          <p role="alert" style={{ margin: 0, background: '#FEF2F2', color: '#991B1B', border: '1px solid #FECACA', borderRadius: '0.5rem', padding: '8px 12px', fontSize: '13px', fontWeight: 700 }}>
            {locationError}
          </p>
        )}

        <div style={{ display: 'flex', gap: '12px', marginTop: '4px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleGetDirections}
            style={{
              flex: 1,
              minWidth: '180px',
              background: '#FFC72C',
              color: '#002B49',
              border: 'none',
              borderRadius: '1rem',
              padding: '16px',
              fontWeight: '900',
              fontSize: '15px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(255, 199, 44, 0.35)',
            }}
          >
            <span>🧭 Go — show {travelMode === 'DRIVING' ? 'driving' : 'walking'} route</span>
          </button>

          <button
            type="button"
            onClick={() => {
              // Open Concept3D in a new tab so the app stays open and signed in.
              window.open(getConcept3dDirectionsUrl(selectedResource), '_blank', 'noopener,noreferrer');
            }}
            style={{
              flex: 1,
              minWidth: '200px',
              background: '#002B49',
              color: '#FFC72C',
              border: 'none',
              borderRadius: '1rem',
              padding: '16px',
              fontWeight: '900',
              fontSize: '15px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <span>↗ CSULB Map Directions</span>
          </button>

          <button
            type="button"
            onClick={() =>
              focusAndZoomLocation(selectedResource, isRoutingActive, selectedResource.zoom)
            }
            style={{
              padding: '16px 20px',
              background: '#002B49',
              color: '#FFC72C',
              border: 'none',
              borderRadius: '1rem',
              fontWeight: '800',
              fontSize: '15px',
              cursor: 'pointer',
            }}
          >
            🎯 Zoom & Re-center
          </button>

          <button
            type="button"
            onClick={() =>
              alert(
                `Details for ${selectedResource.name}:\nAddress: ${selectedResource.address}\nCoordinates: ${selectedResource.lat}, ${selectedResource.lng}\nStatus: ${selectedResource.status}\nFacilities: ${selectedResource.amenities}`
              )
            }
            style={{
              padding: '16px 24px',
              background: '#F3F4F6',
              color: '#1F2937',
              border: '1.5px solid #D1D5DB',
              borderRadius: '1rem',
              fontWeight: '800',
              fontSize: '15px',
              cursor: 'pointer',
            }}
          >
            View details
          </button>
        </div>
      </div>
    </div>
  );
};