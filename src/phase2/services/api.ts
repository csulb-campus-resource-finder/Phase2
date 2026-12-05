import io from 'socket.io-client';
import type { StudyMode } from '../types/studyGroup';

const COMMUTE_API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_COMMUTE_API_URL) ||
  'http://localhost:3001/api/v1';

export const COMMUNITY_API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_COMMUNITY_API_URL) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_CHAT_SERVER_URL
    ? `${import.meta.env.VITE_CHAT_SERVER_URL}/api/v1`
    : 'http://localhost:5000/api/v1');

export const handoffSocket = io(
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_COMMUTE_SOCKET_URL) ||
    'http://localhost:3001/handoffs',
  {
    autoConnect: false,
  }
);

export const fetchParkingEstimate = async (parkingLotId: string) => {
  const res = await fetch(`${COMMUTE_API_BASE}/estimator/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parkingLotId, targetArrivalTime: new Date().toISOString() }),
  });
  return res.json();
};

export const fetchEVStatus = async (parkingLotId: string) => {
  const res = await fetch(`${COMMUTE_API_BASE}/ev-charging/${parkingLotId}`);
  return res.json();
};

export const fetchCampusDiscovery = async (params: {
  destLat: number;
  destLng: number;
  destLabel: string;
  sortBy: 'congestion' | 'distance';
  selectedLotId?: string;
  simulateFailure?: boolean;
}) => {
  const qs = new URLSearchParams({
    destLat: String(params.destLat),
    destLng: String(params.destLng),
    destLabel: params.destLabel,
    sortBy: params.sortBy,
    ...(params.selectedLotId ? { selectedLotId: params.selectedLotId } : {}),
    ...(params.simulateFailure ? { simulateFailure: 'true' } : {}),
  });
  const res = await fetch(`${COMMUTE_API_BASE}/discovery?${qs.toString()}`);
  return res.json();
};

export const searchCarpoolMatches = async (payload: {
  userId?: string;
  displayName?: string;
  role: 'DRIVER' | 'RIDER';
  originArea: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  availableSeats?: number;
}) => {
  const res = await fetch(`${COMMUNITY_API_BASE}/carpool/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
};

export const fetchSafeMeetupZones = async () => {
  const res = await fetch(`${COMMUNITY_API_BASE}/community/safe-zones`);
  return res.json();
};

export const createMarketplaceItem = async (payload: {
  sellerId: string;
  title: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string;
  safeMeetupZoneId: string;
  status?: 'ACTIVE' | 'PENDING' | 'SOLD';
}) => {
  const res = await fetch(`${COMMUNITY_API_BASE}/marketplace/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
};

export const rsvpCampusEvent = async (payload: {
  eventId: string;
  userId: string;
  status?: string;
}) => {
  const res = await fetch(`${COMMUNITY_API_BASE}/events/${payload.eventId}/rsvp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      eventId: payload.eventId,
      userId: payload.userId,
      status: payload.status ?? 'Attending',
    }),
  });
  return res.json();
};

export const createOrJoinStudyGroup = async (payload: {
  courseCode?: string;
  title?: string;
  description?: string;
  mode?: StudyMode;
  maxMembers?: number;
  studyGroupId?: string;
  userId: string;
}) => {
  const res = await fetch(`${COMMUNITY_API_BASE}/study-groups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
};