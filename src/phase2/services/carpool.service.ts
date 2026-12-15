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

export interface CarpoolMatchQuery {
  role: CarpoolRole | 'BOTH';
  originArea: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  userId?: string;
}

export interface MyCarpoolRequest extends CarpoolMatchRequest {
  post: CarpoolPost | null;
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

// Same-origin by default: works with the Vite dev proxy and when server.ts serves the built app.
// Set VITE_API_BASE_URL only if the API runs on a different host.
const DEFAULT_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '';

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

  /** UC #11 step 3: compatible students (opposite role, same day, close time and route). */
  async findMatches(query: CarpoolMatchQuery, baseUrl: string = DEFAULT_BASE_URL): Promise<CarpoolPost[]> {
    const params = new URLSearchParams({
      role: query.role,
      originArea: query.originArea.trim(),
      destination: query.destination.trim(),
      departureDate: query.departureDate.trim(),
      departureTime: query.departureTime.trim(),
    });
    if (query.userId) params.set('userId', query.userId);
    const response = await fetch(`${baseUrl}/api/carpool/matches?${params.toString()}`);
    return parseApiResponse<CarpoolPost[]>(response);
  },

  /** UC #11 step 7: the post owner accepts/declines, or the requester cancels. */
  async respondToRequest(
    requestId: string,
    status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED',
    actorId: string,
    baseUrl: string = DEFAULT_BASE_URL
  ): Promise<CarpoolMatchRequest> {
    const response = await fetch(`${baseUrl}/api/carpool/requests/${encodeURIComponent(requestId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, actorId }),
    });
    return parseApiResponse<CarpoolMatchRequest>(response);
  },

  /** Ride requests this student has sent, with the post they were sent to. */
  async listMyRequests(requesterId: string, baseUrl: string = DEFAULT_BASE_URL): Promise<MyCarpoolRequest[]> {
    const response = await fetch(
      `${baseUrl}/api/carpool/requests?requesterId=${encodeURIComponent(requesterId)}`
    );
    return parseApiResponse<MyCarpoolRequest[]>(response);
  },
};