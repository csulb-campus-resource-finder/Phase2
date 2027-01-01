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
  /** True when the post belongs to a CSULB account (set by the server, not by the name). */
  verified?: boolean;
  requests?: CarpoolMatchRequest[];
}

export interface CarpoolChatMessage {
  id: string;
  text: string;
  createdAt: string;
  /** True for messages the signed-in student sent. */
  mine: boolean;
}

export type CarpoolPostUpdate = Partial<
  Pick<CarpoolPost, 'displayName' | 'originArea' | 'destination' | 'departureDate' | 'departureTime' | 'availableSeats' | 'savedAlert'>
>;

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

/** Sends the sign-in token, so the server knows which student is posting or responding. */
function authHeaders(json = false): Record<string, string> {
  const headers: Record<string, string> = json ? { 'Content-Type': 'application/json' } : {};
  try {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('sso_token') : null;
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // storage blocked: send without a token
  }
  return headers;
}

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
      headers: authHeaders(true),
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
    const response = await fetch(url, { headers: authHeaders() });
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
      headers: authHeaders(true),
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
    const response = await fetch(`${baseUrl}/api/carpool/matches?${params.toString()}`, { headers: authHeaders() });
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
      headers: authHeaders(true),
      body: JSON.stringify({ status, actorId }),
    });
    return parseApiResponse<CarpoolMatchRequest>(response);
  },

  /** The student who posted the ride changes its details. */
  async updatePost(postId: string, changes: CarpoolPostUpdate, baseUrl: string = DEFAULT_BASE_URL): Promise<CarpoolPost> {
    const response = await fetch(`${baseUrl}/api/carpool/posts/${encodeURIComponent(postId)}`, {
      method: 'PATCH',
      headers: authHeaders(true),
      body: JSON.stringify(changes),
    });
    return parseApiResponse<CarpoolPost>(response);
  },

  /** The student who posted the ride removes it (its requests and messages go with it). */
  async deletePost(postId: string, baseUrl: string = DEFAULT_BASE_URL): Promise<{ id: string }> {
    const response = await fetch(`${baseUrl}/api/carpool/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    return parseApiResponse<{ id: string }>(response);
  },

  /** Messages between the rider and the student who posted the ride. */
  async listMessages(requestId: string, baseUrl: string = DEFAULT_BASE_URL): Promise<CarpoolChatMessage[]> {
    const response = await fetch(`${baseUrl}/api/carpool/requests/${encodeURIComponent(requestId)}/messages`, {
      headers: authHeaders(),
    });
    return parseApiResponse<CarpoolChatMessage[]>(response);
  },

  async sendMessage(requestId: string, text: string, baseUrl: string = DEFAULT_BASE_URL): Promise<CarpoolChatMessage> {
    const response = await fetch(`${baseUrl}/api/carpool/requests/${encodeURIComponent(requestId)}/messages`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ text }),
    });
    return parseApiResponse<CarpoolChatMessage>(response);
  },

  /** Ride requests this student has sent, with the post they were sent to. */
  async listMyRequests(requesterId: string, baseUrl: string = DEFAULT_BASE_URL): Promise<MyCarpoolRequest[]> {
    const response = await fetch(`${baseUrl}/api/carpool/requests?requesterId=${encodeURIComponent(requesterId)}`, {
      headers: authHeaders(),
    });
    return parseApiResponse<MyCarpoolRequest[]>(response);
  },
};