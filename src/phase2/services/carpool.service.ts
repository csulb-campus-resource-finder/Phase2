export type CarpoolRole = 'DRIVER' | 'RIDER';
export type CarpoolRequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';

export interface CarpoolMatchRequest {
  requestId: string;
  postId: string;
  requesterId: string;
  requesterName: string;
  status: CarpoolRequestStatus;
  updatedAt: string;
}

export interface CarpoolPost {
  id: string;
  userId: string;
  displayName: string;
  role: CarpoolRole;
  originArea: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  availableSeats: number;
  savedAlert: boolean;
  createdAt: string;
  requests?: CarpoolMatchRequest[];
}

export interface CreateCarpoolPostPayload {
  userId: string;
  displayName: string;
  role: CarpoolRole;
  originArea: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  availableSeats?: number;
  savedAlert?: boolean;
}

export interface CarpoolSearchQuery {
  originArea?: string;
  destination?: string;
  role?: CarpoolRole;
  departureDate?: string;
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

const DEFAULT_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  'http://localhost:3001';

async function parseApiResponse<T>(response: Response): Promise<T> {
  let body: ApiResponse<T> | null = null;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error(`Server returned invalid JSON (HTTP ${response.status}).`);
  }

  if (!response.ok || !body?.success) {
    throw new Error(body?.error || `Request failed with HTTP ${response.status}.`);
  }

  if (body.data === undefined) {
    throw new Error('Response succeeded but returned no data.');
  }

  return body.data;
}

export const carpoolApi = {
  async createPost(
    payload: CreateCarpoolPostPayload,
    baseUrl: string = DEFAULT_BASE_URL
  ): Promise<CarpoolPost> {
    const response = await fetch(`${baseUrl}/api/carpool/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseApiResponse<CarpoolPost>(response);
  },

  async searchPosts(
    query: CarpoolSearchQuery,
    baseUrl: string = DEFAULT_BASE_URL
  ): Promise<CarpoolPost[]> {
    const params = new URLSearchParams();
    if (query.originArea?.trim()) params.set('originArea', query.originArea.trim());
    if (query.destination?.trim()) params.set('destination', query.destination.trim());
    if (query.role) params.set('role', query.role);
    if (query.departureDate?.trim()) params.set('departureDate', query.departureDate.trim());

    const qs = params.toString();
    const url = qs ? `${baseUrl}/api/carpool/posts?${qs}` : `${baseUrl}/api/carpool/posts`;
    const response = await fetch(url);
    return parseApiResponse<CarpoolPost[]>(response);
  },

  async requestMatch(
    postId: string,
    requesterId: string,
    requesterName: string,
    baseUrl: string = DEFAULT_BASE_URL
  ): Promise<CarpoolMatchRequest> {
    const response = await fetch(`${baseUrl}/api/carpool/posts/${postId}/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requesterId, requesterName }),
    });
    return parseApiResponse<CarpoolMatchRequest>(response);
  },
};