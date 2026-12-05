import React, { useState, useEffect, useMemo } from 'react';

export interface IndoorRoom {
  code: string;
  label: string;
  type: 'classroom' | 'lab' | 'restroom' | 'elevator' | 'office' | 'service';
  accessible?: boolean;
  x: number; // 0-100 percentage on floor schematic
  y: number; // 0-100 percentage on floor schematic
  notes?: string;
}

export interface FloorLevel {
  level: number;
  name: string;
  description: string;
  amenities: string[];
  imageUrl?: string;
  rooms?: IndoorRoom[];
}

export interface BuildingIndoorData {
  buildingId: string;
  buildingName: string;
  tourEmbedUrl: string;
  isClosed?: boolean;
  closureNote?: string;
  floors: FloorLevel[];
}

export interface IndoorNavigatorProps {
  initialQuery?: string;
  onSaveLocation?: (loc: { name: string; category: string; note: string }) => void;
}

const campusBuildings: BuildingIndoorData[] = [
  {
    buildingId: 'ecs',
    buildingName: 'Engineering & Computer Science (ECS)',
    tourEmbedUrl: 'https://map.concept3d.com/?id=1314&embedded=true#!ct/33215,33216?s/ECS',
    floors: [
      {
        level: 1,
        name: 'First Floor - CECS Labs & Robotics Arena',
        description: 'Home to main computer science student labs, robotics workspace, and department advising.',
        amenities: ['CECS Open Lab', 'Robotics Arena', 'Department Advising', 'Project Workshop', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'ECS 101', label: 'CECS Open Lab', type: 'lab', accessible: true, x: 20, y: 28, notes: 'Linux & dual-boot workstations' },
          { code: 'ECS 110', label: 'Robotics Arena', type: 'lab', accessible: true, x: 75, y: 30, notes: 'High-bay testing floor' },
          { code: 'ECS-ELV-1', label: 'Main Elevator', type: 'elevator', accessible: true, x: 48, y: 50, notes: 'Connects Floors 1–3' },
          { code: 'ECS-RR-1', label: 'Restrooms (1F)', type: 'restroom', accessible: true, x: 34, y: 74, notes: 'Gender-inclusive & accessible stalls' },
        ],
      },
      {
        level: 2,
        name: 'Second Floor - Lecture Halls & Faculty Offices',
        description: 'Large auditorium-style classrooms (ECS-125, ECS-128) and CECS faculty office suites.',
        amenities: ['Lecture Hall ECS-125', 'Lecture Hall ECS-128', 'Faculty Offices', 'Study Atrium', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'ECS-125', label: 'Lecture Hall ECS-125', type: 'classroom', accessible: true, x: 22, y: 26, notes: 'Tiered seating, front & rear ramps' },
          { code: 'ECS-128', label: 'Lecture Hall ECS-128', type: 'classroom', accessible: true, x: 76, y: 26, notes: 'Main auditorium entrance' },
          { code: 'ECS-ELV-2', label: 'Main Elevator', type: 'elevator', accessible: true, x: 48, y: 50, notes: 'Connects Floors 1–3' },
          { code: 'ECS-RR-2', label: 'Restrooms (2F)', type: 'restroom', accessible: true, x: 34, y: 74 },
        ],
      },
      {
        level: 3,
        name: 'Third Floor - Senior Design & Advanced AI/Systems Labs',
        description: 'Dedicated capstone project workspace, hardware labs, and advanced computing workstations.',
        amenities: ['Senior Capstone Studio', 'Hardware Integration Lab', 'AI Research Corner', 'ECS 302', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'ECS 302', label: 'Senior Capstone & Systems Lab', type: 'lab', accessible: true, x: 24, y: 26, notes: 'Team collaboration tables & monitors' },
          { code: 'ECS 308', label: 'AI & Hardware Lab', type: 'lab', accessible: true, x: 74, y: 28 },
          { code: 'ECS-ELV-3', label: 'Main Elevator', type: 'elevator', accessible: true, x: 48, y: 50, notes: 'Connects Floors 1–3' },
          { code: 'ECS-RR-3', label: 'Restrooms (3F)', type: 'restroom', accessible: true, x: 34, y: 74 },
        ],
      },
    ],
  },
  {
    buildingId: 'hsci',
    buildingName: 'Hall of Science (HSCI)',
    tourEmbedUrl: 'https://map.concept3d.com/?id=1314&embedded=true#!ct/33215,33216?s/HSCI',
    floors: [
      {
        level: 1,
        name: 'First Floor - Science Atrium & Lecture Halls',
        description: 'Large-capacity lecture halls, introductory biology labs, and the Science Success Center.',
        amenities: ['Science Success Center', 'Lecture Hall HSCI-100', 'Intro Bio Labs', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'HSCI-100', label: 'Lecture Hall HSCI-100', type: 'classroom', accessible: true, x: 22, y: 28, notes: 'Main science auditorium' },
          { code: 'HSCI-105', label: 'Science Success Center', type: 'service', accessible: true, x: 74, y: 30, notes: 'Peer tutoring & study tables' },
          { code: 'HSCI-ELV-1', label: 'Atrium Elevator', type: 'elevator', accessible: true, x: 50, y: 50 },
          { code: 'HSCI-RR-1', label: 'Restrooms (1F)', type: 'restroom', accessible: true, x: 35, y: 75 },
        ],
      },
      {
        level: 2,
        name: 'Second Floor - Chemistry & Biochemistry Labs',
        description: 'Wet chemistry teaching laboratories, instrumentation rooms, and stockroom.',
        amenities: ['Organic Chem Lab', 'Biochem Prep Room', 'Instrumentation Suite', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'HSCI-210', label: 'Organic Chemistry Lab', type: 'lab', accessible: true, x: 24, y: 28 },
          { code: 'HSCI-220', label: 'Instrumentation Suite', type: 'lab', accessible: true, x: 75, y: 30 },
          { code: 'HSCI-ELV-2', label: 'Atrium Elevator', type: 'elevator', accessible: true, x: 50, y: 50 },
          { code: 'HSCI-RR-2', label: 'Restrooms (2F)', type: 'restroom', accessible: true, x: 35, y: 75 },
        ],
      },
      {
        level: 3,
        name: 'Third Floor - Physics & Astronomy Research',
        description: 'Advanced physics labs, faculty research offices, and rooftop observatory access corridor.',
        amenities: ['Physics Labs', 'Optics Suite', 'Observatory Access', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'HSCI-310', label: 'Physics & Optics Lab', type: 'lab', accessible: true, x: 25, y: 28 },
          { code: 'HSCI-330', label: 'Observatory Corridor', type: 'office', accessible: true, x: 74, y: 30 },
          { code: 'HSCI-ELV-3', label: 'Atrium Elevator', type: 'elevator', accessible: true, x: 50, y: 50 },
          { code: 'HSCI-RR-3', label: 'Restrooms (3F)', type: 'restroom', accessible: true, x: 35, y: 75 },
        ],
      },
    ],
  },
  {
    buildingId: 'lib',
    buildingName: 'University Library',
    tourEmbedUrl: 'https://map.concept3d.com/?id=1314&embedded=true#!ct/33215,33216?s/Library',
    floors: [
      {
        level: 1,
        name: 'First Floor - Spidell Tech Center & Collaborative Hub',
        description: 'Features 24/7 computer labs, printing stations, tech support desk, and collaborative group study areas.',
        amenities: ['Computer Lab', 'Printing Stations', 'Tech Help Desk', 'Group Study Tables', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'LIB-1F-TECH', label: 'Spidell Tech Center & Print', type: 'lab', accessible: true, x: 22, y: 30 },
          { code: 'LIB-1F-GRP', label: 'Collaborative Group Study', type: 'service', accessible: true, x: 75, y: 32 },
          { code: 'LIB-ELV-1', label: 'Library Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
          { code: 'LIB-RR-1', label: 'Restrooms (1F)', type: 'restroom', accessible: true, x: 34, y: 75 },
        ],
      },
      {
        level: 2,
        name: 'Second Floor - Reference & Research Services',
        description: 'Main service desk, research help, periodicals, and open seating carrels.',
        amenities: ['Research Assistance Desk', 'Current Periodicals', 'Quiet Carrels', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'LIB-2F-REF', label: 'Research Assistance Desk', type: 'service', accessible: true, x: 25, y: 30 },
          { code: 'LIB-2F-PER', label: 'Periodicals & Carrels', type: 'service', accessible: true, x: 74, y: 30 },
          { code: 'LIB-ELV-2', label: 'Library Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
          { code: 'LIB-RR-2', label: 'Restrooms (2F)', type: 'restroom', accessible: true, x: 34, y: 75 },
        ],
      },
      {
        level: 3,
        name: 'Third Floor - General Stacks & Quiet Study',
        description: 'General book collection (Call numbers H–P), individual study carrels, and power outlets.',
        amenities: ['Book Stacks H-P', 'Individual Carrels', 'Power Stations', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'LIB-3F-HP', label: 'Stacks H–P & Study Carrels', type: 'service', accessible: true, x: 24, y: 28 },
          { code: 'LIB-3F-PWR', label: 'Power Study Zone', type: 'service', accessible: true, x: 74, y: 30 },
          { code: 'LIB-ELV-3', label: 'Library Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
          { code: 'LIB-RR-3', label: 'Restrooms (3F)', type: 'restroom', accessible: true, x: 34, y: 75 },
        ],
      },
      {
        level: 4,
        name: 'Fourth Floor - Silent Study & Special Collections',
        description: 'Strict quiet study zone, archives, and special collections reading room.',
        amenities: ['Silent Study Zone', 'Special Collections', 'Microfilm Readers', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'LIB-4F-SIL', label: 'Silent Study Zone', type: 'service', accessible: true, x: 25, y: 28 },
          { code: 'LIB-4F-ARC', label: 'Special Collections', type: 'office', accessible: true, x: 74, y: 28 },
          { code: 'LIB-ELV-4', label: 'Library Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
        ],
      },
      {
        level: 5,
        name: 'Fifth Floor - Panoramic Study Lounge & Faculty Carrels',
        description: 'Scenic views of campus and Long Beach, graduate study rooms, and faculty research carrels.',
        amenities: ['Graduate Study Rooms', 'Panoramic Lounge', 'Faculty Carrels', 'Elevator'],
        rooms: [
          { code: 'LIB-5F-GRAD', label: 'Graduate Study Rooms', type: 'service', accessible: true, x: 25, y: 30 },
          { code: 'LIB-5F-LNG', label: 'Panoramic Lounge', type: 'service', accessible: true, x: 74, y: 30 },
          { code: 'LIB-ELV-5', label: 'Library Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
        ],
      },
    ],
  },
  {
    buildingId: 'usu',
    buildingName: 'University Student Union (USU)',
    tourEmbedUrl: 'https://map.concept3d.com/?id=1314&embedded=true#!ct/33215,33216?s/USU',
    isClosed: true,
    closureNote: 'Closed for Future U Renovation through Summer 2028. Relocated services are active in Peterson Hall 1 (PH1).',
    floors: [
      {
        level: 1,
        name: 'USU Building - Active Construction Area',
        description: 'The main union is undergoing redevelopment. Explore PH1 for temporary service locations.',
        amenities: ['Relocated Services in PH1', 'Temporary Student Lounges'],
        rooms: [
          { code: 'USU-201', label: 'Former USU-201 (Relocated to PH1)', type: 'service', accessible: true, x: 50, y: 45, notes: 'Use PH1 temporary desk' },
        ],
      },
    ],
  },
  {
    buildingId: 'psy',
    buildingName: 'Psychology / Public Affairs (PSY)',
    tourEmbedUrl: 'https://map.concept3d.com/?id=1314&embedded=true#!ct/33215,33216?s/PSY',
    floors: [
      {
        level: 1,
        name: 'First Floor - Lecture Halls & Clinic Entrance',
        description: 'Large lecture spaces (PSY-150), departmental advising, and community counseling clinic reception.',
        amenities: ['Lecture Hall PSY-150', 'Advising Office', 'Clinic Reception', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'PSY-150', label: 'Lecture Hall PSY-150', type: 'classroom', accessible: true, x: 24, y: 28 },
          { code: 'PSY-110', label: 'Advising & Clinic Reception', type: 'office', accessible: true, x: 74, y: 30 },
          { code: 'PSY-ELV-1', label: 'Main Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
          { code: 'PSY-RR-1', label: 'Restrooms (1F)', type: 'restroom', accessible: true, x: 35, y: 74 },
        ],
      },
      {
        level: 2,
        name: 'Second Floor - Behavioral Research & Computer Labs',
        description: 'Psychology research suites, behavioral observation rooms, and statistical computing labs.',
        amenities: ['Behavioral Lab', 'SPSS Computing Room', 'Faculty Offices', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'PSY-215', label: 'SPSS Computing Lab', type: 'lab', accessible: true, x: 25, y: 28 },
          { code: 'PSY-240', label: 'Behavioral Research Suite', type: 'lab', accessible: true, x: 74, y: 28 },
          { code: 'PSY-ELV-2', label: 'Main Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
        ],
      },
    ],
  },
  {
    buildingId: 'la',
    buildingName: 'Language Arts (LA)',
    tourEmbedUrl: 'https://map.concept3d.com/?id=1314&embedded=true#!ct/33215,33216?s/LA',
    floors: [
      {
        level: 1,
        name: 'First Floor - Writing Center & Classrooms',
        description: 'Home to the campus Writing Center, collaborative seminar rooms, and open courtyards.',
        amenities: ['CSULB Writing Center', 'Seminar Rooms', 'Courtyard Seating', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'LA-101', label: 'CSULB Writing Center', type: 'service', accessible: true, x: 24, y: 28 },
          { code: 'LA-108', label: 'Seminar Room LA-108', type: 'classroom', accessible: true, x: 74, y: 30 },
          { code: 'LA-ELV-1', label: 'Main Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
          { code: 'LA-RR-1', label: 'Restrooms (1F)', type: 'restroom', accessible: true, x: 35, y: 74 },
        ],
      },
      {
        level: 2,
        name: 'Second Floor - Humanities & Department Offices',
        description: 'Comparative literature, linguistics, and modern languages department suites.',
        amenities: ['Department of Linguistics', 'Faculty Offices', 'Discussion Labs', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'LA-205', label: 'Linguistics & Discussion Lab', type: 'classroom', accessible: true, x: 25, y: 28 },
          { code: 'LA-220', label: 'Humanities Faculty Suite', type: 'office', accessible: true, x: 74, y: 28 },
          { code: 'LA-ELV-2', label: 'Main Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
        ],
      },
      {
        level: 3,
        name: 'Third Floor - Upper-Division Classrooms & Study Nooks',
        description: 'Advanced language seminar rooms and quiet hallway study alcoves.',
        amenities: ['Language Seminar Rooms', 'Study Alcoves', 'PC Workstations', 'Restrooms', 'Elevator'],
        rooms: [
          { code: 'LA-304', label: 'Upper-Division Seminar', type: 'classroom', accessible: true, x: 25, y: 28 },
          { code: 'LA-318', label: 'Quiet Study Alcove', type: 'service', accessible: true, x: 74, y: 30 },
          { code: 'LA-ELV-3', label: 'Main Elevator', type: 'elevator', accessible: true, x: 50, y: 52 },
        ],
      },
    ],
  },
];

interface FlatRoomRef {
  building: BuildingIndoorData;
  floor: FloorLevel;
  room: IndoorRoom;
}

export const IndoorNavigator: React.FC<IndoorNavigatorProps> = ({
  initialQuery = '',
  onSaveLocation,
}) => {
  const [buildings, setBuildings] = useState<BuildingIndoorData[]>(campusBuildings);
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingIndoorData>(campusBuildings[0]);
  const [selectedFloorLevel, setSelectedFloorLevel] = useState<number>(
    campusBuildings[0].floors[0]?.level ?? 1
  );
  const [viewMode, setViewMode] = useState<'details' | 'tour'>('details');
  const [showPhoto, setShowPhoto] = useState<boolean>(false);
  const [tourLoading, setTourLoading] = useState<boolean>(false);
  const [tourFailed, setTourFailed] = useState<boolean>(false);

  // Search & POI filter state
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);
  const [poiFilter, setPoiFilter] = useState<'all' | 'restroom' | 'elevator' | 'lab' | 'classroom'>('all');

  // Indoor routing state
  const [startRoomKey, setStartRoomKey] = useState<string>('');
  const [endRoomKey, setEndRoomKey] = useState<string>('');
  const [accessibleRouteOnly, setAccessibleRouteOnly] = useState<boolean>(true);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Optional backend sync with graceful fallback to local buildings
  useEffect(() => {
    let active = true;
    fetch('/api/v1/indoor/buildings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data) || data.length === 0) return;
        setBuildings(data);
        setSelectedBuilding((prev) => data.find((b: BuildingIndoorData) => b.buildingId === prev.buildingId) || data[0]);
      })
      .catch(() => {
        // Keep local campusBuildings fallback silently
      });
    return () => {
      active = false;
    };
  }, []);

  const allRooms = useMemo<FlatRoomRef[]>(() => {
    const list: FlatRoomRef[] = [];
    for (const b of buildings) {
      for (const f of b.floors) {
        for (const r of f.rooms || []) {
          list.push({ building: b, floor: f, room: r });
        }
      }
    }
    return list;
  }, [buildings]);

  // Initialize routing endpoints when building changes
  useEffect(() => {
    const buildingRooms = allRooms.filter((item) => item.building.buildingId === selectedBuilding.buildingId);
    if (buildingRooms.length > 0) {
      const firstKey = `${buildingRooms[0].floor.level}::${buildingRooms[0].room.code}`;
      const lastKey = `${buildingRooms[buildingRooms.length - 1].floor.level}::${buildingRooms[buildingRooms.length - 1].room.code}`;
      setStartRoomKey(firstKey);
      setEndRoomKey(lastKey);
    } else {
      setStartRoomKey('');
      setEndRoomKey('');
    }
  }, [selectedBuilding, allRooms]);

  // Quick jump chips from local schedule / saved locations if present
  const quickJumpLocations = useMemo<string[]>(() => {
    const chips: string[] = ['ECS 302', 'HSCI-100', 'USU-201', 'Restroom', 'Elevator'];
    try {
      const raw = localStorage.getItem('csulb_saved_locations');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item?.name && !chips.includes(item.name)) {
              chips.unshift(item.name);
            }
          }
        }
      }
    } catch {}
    return chips.slice(0, 7);
  }, []);

  const searchResults = useMemo<FlatRoomRef[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRooms.filter(({ building, floor, room }) => {
      if (poiFilter !== 'all' && room.type !== poiFilter) return false;
      if (!q) return true;
      return (
        room.code.toLowerCase().includes(q) ||
        room.label.toLowerCase().includes(q) ||
        room.type.toLowerCase().includes(q) ||
        building.buildingName.toLowerCase().includes(q) ||
        floor.amenities.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [allRooms, searchQuery, poiFilter]);

  const selectBuildingSafe = (b: BuildingIndoorData) => {
    setSelectedBuilding(b);
    setSelectedFloorLevel(b.floors[0]?.level ?? 1);
    setViewMode('details');
    setTourFailed(false);
  };

  const jumpToRoomRef = (ref: FlatRoomRef) => {
    setSelectedBuilding(ref.building);
    setSelectedFloorLevel(ref.floor.level);
    setViewMode('details');
    setEndRoomKey(`${ref.floor.level}::${ref.room.code}`);
    setFeedbackBanner(`Located ${ref.room.code} (${ref.room.label}) in ${ref.building.buildingName}, Floor ${ref.floor.level}.`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0) {
      jumpToRoomRef(searchResults[0]);
    } else {
      setFeedbackBanner(`No matching room or POI found for "${searchQuery}".`);
    }
  };

  const currentFloor =
    selectedBuilding.floors.find((f) => f.level === selectedFloorLevel) ||
    selectedBuilding.floors[0] || {
      level: 1,
      name: 'Main Level',
      description: 'Building directory',
      amenities: [],
      rooms: [],
    };

  const floorRooms = useMemo(() => {
    const rooms = currentFloor.rooms || [];
    if (poiFilter === 'all') return rooms;
    return rooms.filter((r) => r.type === poiFilter);
  }, [currentFloor, poiFilter]);

  const currentBuildingRooms = useMemo(
    () => allRooms.filter((r) => r.building.buildingId === selectedBuilding.buildingId),
    [allRooms, selectedBuilding.buildingId]
  );

  const startRef = currentBuildingRooms.find((r) => `${r.floor.level}::${r.room.code}` === startRoomKey);
  const endRef = currentBuildingRooms.find((r) => `${r.floor.level}::${r.room.code}` === endRoomKey);

  const routeSteps = useMemo<string[]>(() => {
    if (!startRef || !endRef) return [];
    if (selectedBuilding.isClosed) {
      return [
        `${selectedBuilding.buildingName} is currently closed for renovation.`,
        selectedBuilding.closureNote || 'Check campus notices for temporary room relocations.',
      ];
    }
    if (startRef.floor.level === endRef.floor.level && startRef.room.code === endRef.room.code) {
      return [`You are already at ${endRef.room.code} (${endRef.room.label}) on Floor ${endRef.floor.level}.`];
    }
    if (startRef.floor.level === endRef.floor.level) {
      return [
        `Start at ${startRef.room.code} (${startRef.room.label}) on Floor ${startRef.floor.level}.`,
        `Follow the main corridor${accessibleRouteOnly ? ' (step-free / ADA path)' : ''} toward ${endRef.room.code} (${endRef.room.label}).`,
        `Arrive at ${endRef.room.code}${endRef.room.notes ? ` — ${endRef.room.notes}` : ''}.`,
      ];
    }
    const elevatorNote = accessibleRouteOnly
      ? 'Take the accessible elevator (recommended step-free route)'
      : 'Take the elevator or nearest stairwell';
    return [
      `Start at ${startRef.room.code} (${startRef.room.label}) on Floor ${startRef.floor.level}.`,
      `Head to the building lobby / elevator core on Floor ${startRef.floor.level}.`,
      `${elevatorNote} from Floor ${startRef.floor.level} to Floor ${endRef.floor.level}.`,
      `Exit onto Floor ${endRef.floor.level} and follow signs to ${endRef.room.code} (${endRef.room.label}).`,
    ];
  }, [startRef, endRef, selectedBuilding, accessibleRouteOnly]);

  const handleSaveCurrentFloor = () => {
    const entry = {
      name: `${selectedBuilding.buildingName.split(' (')[0]} Floor ${currentFloor.level}`,
      category: 'Study',
      note: currentFloor.amenities.slice(0, 3).join(', ') || currentFloor.name,
    };
    try {
      const raw = localStorage.getItem('csulb_saved_locations');
      const existing = raw ? JSON.parse(raw) : [];
      localStorage.setItem('csulb_saved_locations', JSON.stringify([entry, ...(Array.isArray(existing) ? existing : [])]));
    } catch {}
    onSaveLocation?.(entry);
    setFeedbackBanner(`Saved "${entry.name}" to your campus locations.`);
  };

  return (
    <div style={{ padding: '24px 20px', fontFamily: 'system-ui, -apple-system, sans-serif', maxWidth: '1200px', margin: '0 auto', color: '#1A1A1A' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
        <div>
          <span style={{ fontSize: '11px', fontWeight: '800', color: '#6B7280', letterSpacing: '1.2px', textTransform: 'uppercase' }}>
            CAMPUS RESOURCE FINDER
          </span>
          <h2 style={{ margin: '4px 0 0 0', fontSize: '28px', fontWeight: '900', color: '#002B49' }}>
            Indoor & Interactive Tour Navigator
          </h2>
        </div>

        <button
          type="button"
          onClick={handleSaveCurrentFloor}
          style={{
            background: '#FFFFFF',
            color: '#002B49',
            border: '1.5px solid #002B49',
            padding: '9px 14px',
            borderRadius: '0.75rem',
            fontWeight: '800',
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          📌 Bookmark Floor
        </button>
      </div>

      {/* Room & POI Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        style={{
          background: '#FFFFFF',
          borderRadius: '1.25rem',
          padding: '16px',
          border: '1.5px solid #E5E7EB',
          marginBottom: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search room or POI (e.g., ECS 302, HSCI-100, USU-201, restroom, elevator)..."
            style={{
              flex: 1,
              minWidth: '240px',
              padding: '10px 14px',
              borderRadius: '0.75rem',
              border: '1.5px solid #D1D5DB',
              fontSize: '14px',
            }}
          />
          <select
            value={poiFilter}
            onChange={(e) => setPoiFilter(e.target.value as typeof poiFilter)}
            style={{
              padding: '10px 14px',
              borderRadius: '0.75rem',
              border: '1.5px solid #D1D5DB',
              fontSize: '14px',
              fontWeight: '700',
              background: '#F9FAFB',
            }}
          >
            <option value="all">All POIs</option>
            <option value="classroom">Classrooms / Lecture Halls</option>
            <option value="lab">Labs & Studios</option>
            <option value="restroom">Restrooms</option>
            <option value="elevator">Elevators / ADA</option>
          </select>
          <button
            type="submit"
            style={{
              background: '#002B49',
              color: '#FFC72C',
              border: 'none',
              padding: '10px 18px',
              borderRadius: '0.75rem',
              fontWeight: '900',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            🔍 Find
          </button>
        </div>

        {/* Quick Jump Chips */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', fontWeight: '800', color: '#6B7280' }}>Quick Jump:</span>
          {quickJumpLocations.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setSearchQuery(chip);
                const match = allRooms.find(
                  (r) =>
                    r.room.code.toLowerCase().includes(chip.toLowerCase()) ||
                    r.room.label.toLowerCase().includes(chip.toLowerCase()) ||
                    r.room.type.toLowerCase().includes(chip.toLowerCase())
                );
                if (match) jumpToRoomRef(match);
              }}
              style={{
                background: '#F3F4F6',
                color: '#1F2937',
                border: '1px solid #E5E7EB',
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
              }}
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Matching Rooms List when searching or filtering */}
        {(searchQuery.trim() || poiFilter !== 'all') && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid #F3F4F6' }}>
            {searchResults.length === 0 ? (
              <span style={{ fontSize: '13px', color: '#6B7280' }}>No matching rooms or POIs found.</span>
            ) : (
              searchResults.slice(0, 8).map((ref) => (
                <button
                  key={`${ref.building.buildingId}-${ref.floor.level}-${ref.room.code}`}
                  type="button"
                  onClick={() => jumpToRoomRef(ref)}
                  style={{
                    background: '#EFF6FF',
                    color: '#1E3A8A',
                    border: '1px solid #BFDBFE',
                    padding: '6px 12px',
                    borderRadius: '0.65rem',
                    fontSize: '12px',
                    fontWeight: '800',
                    cursor: 'pointer',
                  }}
                >
                  {ref.room.code} · {ref.building.buildingId.toUpperCase()} F{ref.floor.level}
                </button>
              ))
            )}
          </div>
        )}
      </form>

      {feedbackBanner && (
        <div
          style={{
            background: '#ECFDF5',
            border: '1px solid #6EE7B7',
            color: '#065F46',
            borderRadius: '0.85rem',
            padding: '10px 16px',
            marginBottom: '16px',
            fontSize: '13px',
            fontWeight: '800',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            style={{ background: 'none', border: 'none', color: '#065F46', fontWeight: '900', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Building Selector */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', overflowX: 'auto', paddingBottom: '4px' }}>
        {buildings.map((b) => (
          <button
            key={b.buildingId}
            type="button"
            onClick={() => selectBuildingSafe(b)}
            style={{
              padding: '12px 18px',
              borderRadius: '1rem',
              border: selectedBuilding.buildingId === b.buildingId ? 'none' : '1.5px solid #D1D5DB',
              background: selectedBuilding.buildingId === b.buildingId ? '#002B49' : '#FFFFFF',
              color: selectedBuilding.buildingId === b.buildingId ? '#FFC72C' : '#374151',
              fontWeight: '900',
              cursor: 'pointer',
              fontSize: '14px',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
            }}
          >
            🏢 {b.buildingName} {b.isClosed ? ' (Closed)' : ''}
          </button>
        ))}
      </div>

      {/* Construction Notice Banner */}
      {selectedBuilding.isClosed && (
        <div style={{ background: '#FEF2F2', border: '1.5px solid #F87171', borderRadius: '1rem', padding: '16px 20px', marginBottom: '20px', color: '#991B1B', fontWeight: '700', fontSize: '14px' }}>
          🚧 <b>Campus Construction Notice:</b> {selectedBuilding.closureNote}
        </div>
      )}

      {/* Floor Selector Tabs */}
      {!selectedBuilding.isClosed && viewMode === 'details' && (
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', overflowX: 'auto', paddingBottom: '4px' }}>
          {selectedBuilding.floors.map((floor) => (
            <button
              key={floor.level}
              type="button"
              onClick={() => setSelectedFloorLevel(floor.level)}
              style={{
                padding: '10px 18px',
                borderRadius: '2rem',
                border: currentFloor.level === floor.level ? 'none' : '1.5px solid #E5E7EB',
                background: currentFloor.level === floor.level ? '#FFC72C' : '#FFFFFF',
                color: currentFloor.level === floor.level ? '#002B49' : '#4B5563',
                fontWeight: '900',
                fontSize: '14px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Floor {floor.level}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Card */}
      <div style={{ background: '#FFFFFF', borderRadius: '1.5rem', padding: '24px', border: '1.5px solid #E5E7EB', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: '0 0 4px 0', fontSize: '22px', fontWeight: '900', color: '#002B49' }}>
              {selectedBuilding.buildingName}
            </h3>
            <span style={{ fontSize: '14px', fontWeight: '700', color: '#6B7280' }}>
              {viewMode === 'details' ? currentFloor.name : '🌐 360° Immersive Virtual Tour View'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {!selectedBuilding.isClosed && viewMode === 'details' && (
              <button
                type="button"
                onClick={() => setShowPhoto((prev) => !prev)}
                style={{
                  background: '#F3F4F6',
                  color: '#1F2937',
                  border: '1px solid #D1D5DB',
                  padding: '10px 14px',
                  borderRadius: '0.75rem',
                  fontWeight: '800',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                {showPhoto ? '📐 Show Schematic Map' : '🖼️ Show Floor Photo'}
              </button>
            )}

            {!selectedBuilding.isClosed && (
              <button
                type="button"
                onClick={() => {
                  const nextMode = viewMode === 'details' ? 'tour' : 'details';
                  setViewMode(nextMode);
                  if (nextMode === 'tour') {
                    setTourLoading(true);
                    setTourFailed(false);
                  }
                }}
                style={{
                  background: viewMode === 'details' ? '#002B49' : '#FFC72C',
                  color: viewMode === 'details' ? '#FFC72C' : '#002B49',
                  border: 'none',
                  padding: '10px 18px',
                  borderRadius: '0.75rem',
                  fontWeight: '900',
                  fontSize: '14px',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                }}
              >
                {viewMode === 'details' ? '🌐 Open 360° Virtual Tour' : '📋 View Floor Details'}
              </button>
            )}
          </div>
        </div>

        {viewMode === 'details' ? (
          <>
            <p style={{ margin: '0 0 16px 0', fontSize: '15px', color: '#4B5563', lineHeight: '1.5' }}>
              {currentFloor.description}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
              {currentFloor.amenities.map((amenity, idx) => (
                <span key={idx} style={{ background: '#EFF6FF', color: '#1E40AF', padding: '6px 12px', borderRadius: '0.75rem', fontSize: '13px', fontWeight: '800' }}>
                  ✓ {amenity}
                </span>
              ))}
            </div>

            {/* Offline-Safe Schematic Floor Map or Optional Photo */}
            <div style={{ borderRadius: '1rem', overflow: 'hidden', border: '1.5px solid #CBD5E1', height: '320px', width: '100%', background: '#F8FAFC', position: 'relative', marginBottom: '20px' }}>
              {showPhoto && currentFloor.imageUrl ? (
                <img
                  src={currentFloor.imageUrl}
                  alt={currentFloor.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <svg viewBox="0 0 100 70" style={{ width: '100%', height: '100%', display: 'block', background: '#F8FAFC' }}>
                  <rect x="6" y="6" width="88" height="58" rx="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.8" />
                  <line x1="6" y1="35" x2="94" y2="35" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="2 1.5" />
                  <text x="10" y="13" fontSize="3.2" fontWeight="bold" fill="#002B49">
                    {selectedBuilding.buildingId.toUpperCase()} — FLOOR {currentFloor.level} SCHEMATIC
                  </text>
                  {floorRooms.map((rm) => {
                    const yScaled = (rm.y / 100) * 64 + 3;
                    const isSelectedDest = endRef?.room.code === rm.code && endRef?.floor.level === currentFloor.level;
                    const fill =
                      rm.type === 'restroom'
                        ? '#0D9488'
                        : rm.type === 'elevator'
                        ? '#7C3AED'
                        : isSelectedDest
                        ? '#D97706'
                        : '#002B49';
                    return (
                      <g
                        key={rm.code}
                        onClick={() => setEndRoomKey(`${currentFloor.level}::${rm.code}`)}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle cx={rm.x} cy={yScaled} r="3.4" fill={fill} />
                        <text x={rm.x} y={yScaled + 6.5} textAnchor="middle" fontSize="2.8" fontWeight="bold" fill="#1E293B">
                          {rm.code}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            {/* Step-by-Step Indoor Directions Panel */}
            {currentBuildingRooms.length > 0 && (
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '1rem', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                  <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '900', color: '#002B49' }}>
                    🧭 Indoor Directions ({selectedBuilding.buildingId.toUpperCase()})
                  </h4>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '800', color: '#374151', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={accessibleRouteOnly}
                      onChange={(e) => setAccessibleRouteOnly(e.target.checked)}
                    />
                    Accessible / Elevator Path
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#6B7280', marginBottom: '4px' }}>START</label>
                    <select
                      value={startRoomKey}
                      onChange={(e) => setStartRoomKey(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '0.5rem', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF' }}
                    >
                      {currentBuildingRooms.map((item) => (
                        <option key={`start-${item.floor.level}-${item.room.code}`} value={`${item.floor.level}::${item.room.code}`}>
                          F{item.floor.level} · {item.room.code} ({item.room.label})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#6B7280', marginBottom: '4px' }}>DESTINATION</label>
                    <select
                      value={endRoomKey}
                      onChange={(e) => setEndRoomKey(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '0.5rem', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF' }}
                    >
                      {currentBuildingRooms.map((item) => (
                        <option key={`end-${item.floor.level}-${item.room.code}`} value={`${item.floor.level}::${item.room.code}`}>
                          F{item.floor.level} · {item.room.code} ({item.room.label})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <ol style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#1F2937', lineHeight: '1.6' }}>
                  {routeSteps.map((step, idx) => (
                    <li key={idx} style={{ fontWeight: idx === routeSteps.length - 1 ? '700' : '500' }}>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        ) : (
          <div style={{ borderRadius: '1rem', overflow: 'hidden', border: '1.5px solid #CBD5E1', height: '520px', width: '100%', position: 'relative', background: '#F8FAFC' }}>
            {tourLoading && !tourFailed && (
              <div style={{ position: 'absolute', inset: 0, padding: '20px', textAlign: 'center', fontSize: '14px', fontWeight: '700', color: '#475569' }}>
                Loading interactive campus tour...
              </div>
            )}
            {tourFailed ? (
              <div style={{ padding: '32px', textAlign: 'center' }}>
                <p style={{ fontWeight: '800', color: '#1F2937', marginBottom: '12px' }}>
                  Unable to load the embedded tour inside this frame.
                </p>
                <a
                  href={selectedBuilding.tourEmbedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-block', background: '#002B49', color: '#FFC72C', padding: '10px 16px', borderRadius: '0.75rem', fontWeight: '800', textDecoration: 'none' }}
                >
                  Open in New Tab ↗
                </a>
              </div>
            ) : (
              <iframe
                key={selectedBuilding.buildingId}
                title={`CSULB Virtual Tour - ${selectedBuilding.buildingName}`}
                src={selectedBuilding.tourEmbedUrl}
                width="100%"
                height="100%"
                style={{ border: 'none' }}
                allow="geolocation; fullscreen"
                onLoad={() => setTourLoading(false)}
                onError={() => {
                  setTourLoading(false);
                  setTourFailed(true);
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};