import { Request, Response } from 'express';

export type CarpoolRole = 'DRIVER' | 'RIDER';
export type MatchRequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';

export interface CarpoolPost {
  id: string;
  userId: string;
  displayName: string; // Privacy-safe display name (no private contact disclosed until matched)
  role: CarpoolRole;
  originArea: string; // General origin area, ZIP, or approved meetup zone
  destination: string;
  departureDate: string;
  departureTime: string;
  availableSeats: number;
  savedAlert?: boolean;
}

export interface CarpoolMatchRequest {
  requestId: string;
  postId: string;
  requesterId: string;
  requesterName: string;
  status: MatchRequestStatus;
  threadMessages: Array<{ senderId: string; text: string; createdAt: string }>;
  updatedAt: string;
}

const postsStore: CarpoolPost[] = [
  {
    id: 'cp-101',
    userId: 'u-driver-1',
    displayName: 'Alex M. (Verified CSULB)',
    role: 'DRIVER',
    originArea: 'Torrance / ZIP 90501',
    destination: 'ECS / VEC',
    departureDate: '2026-12-01',
    departureTime: '08:00',
    availableSeats: 3,
  },
];

const requestsStore: CarpoolMatchRequest[] = [];

export class CarpoolController {
  static async searchOrCreatePost(req: Request, res: Response): Promise<void> {
    try {
      const {
        userId,
        displayName,
        role,
        originArea,
        destination,
        departureDate,
        departureTime,
        availableSeats = 1,
        saveSearchIfEmpty = true,
      } = req.body;

      // Extension 3a: Validate required trip fields
      if (!role || !originArea || !destination || !departureDate || !departureTime) {
        res.status(400).json({
          success: false,
          error: 'Please complete role, origin area, destination, date, and time.',
        });
        return;
      }

      const oppositeRole: CarpoolRole = role === 'DRIVER' ? 'RIDER' : 'DRIVER';
      const matches = postsStore.filter(
        (p) =>
          p.role === oppositeRole &&
          p.destination.toLowerCase().includes(String(destination).toLowerCase()) &&
          p.departureDate === departureDate
      );

      if (userId) {
        const newPost: CarpoolPost = {
          id: `cp-${Date.now()}`,
          userId,
          displayName: displayName || 'CSULB Commuter',
          role,
          originArea,
          destination,
          departureDate,
          departureTime,
          availableSeats: role === 'DRIVER' ? Number(availableSeats) || 1 : 0,
          savedAlert: matches.length === 0 && Boolean(saveSearchIfEmpty),
        };
        postsStore.unshift(newPost);
      }

      // Extension 4a: No match found -> notify user search saved for later alerts
      if (matches.length === 0) {
        res.status(200).json({
          success: true,
          matches: [],
          savedForLaterAlert: Boolean(saveSearchIfEmpty),
          message:
            'No compatible match found right now. Your search is saved and we will notify you when a match opens.',
        });
        return;
      }

      res.status(200).json({ success: true, matches });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async sendMatchRequest(req: Request, res: Response): Promise<void> {
    try {
      const { postId, requesterId, requesterName } = req.body;
      const targetPost = postsStore.find((p) => p.id === postId);
      if (!targetPost) {
        res.status(404).json({ success: false, error: 'Carpool listing not found.' });
        return;
      }

      const existing = requestsStore.find(
        (r) => r.postId === postId && r.requesterId === requesterId && r.status === 'PENDING'
      );
      if (existing) {
        res.status(200).json({ success: true, data: existing });
        return;
      }

      const newReq: CarpoolMatchRequest = {
        requestId: `req-${Date.now()}`,
        postId,
        requesterId,
        requesterName: requesterName || 'CSULB Student',
        status: 'PENDING',
        threadMessages: [],
        updatedAt: new Date().toISOString(),
      };
      requestsStore.unshift(newReq);
      res.status(201).json({ success: true, data: newReq });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async respondToRequest(req: Request, res: Response): Promise<void> {
    try {
      const { requestId } = req.params;
      const { action } = req.body as { action: 'ACCEPT' | 'DECLINE' | 'CANCEL' };
      const reqItem = requestsStore.find((r) => r.requestId === requestId);
      if (!reqItem) {
        res.status(404).json({ success: false, error: 'Match request not found.' });
        return;
      }

      if (action === 'ACCEPT') {
        reqItem.status = 'ACCEPTED';
        reqItem.threadMessages.push({
          senderId: 'system',
          text: 'Match accepted! In-app messaging is now open (personal contact details remain private).',
          createdAt: new Date().toISOString(),
        });
      } else if (action === 'DECLINE') {
        reqItem.status = 'DECLINED';
      } else if (action === 'CANCEL') {
        reqItem.status = 'CANCELLED';
        reqItem.threadMessages.push({
          senderId: 'system',
          text: 'Participant cancelled this carpool match.',
          createdAt: new Date().toISOString(),
        });
      }

      reqItem.updatedAt = new Date().toISOString();
      res.status(200).json({ success: true, data: reqItem });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async postInAppMessage(req: Request, res: Response): Promise<void> {
    try {
      const { requestId } = req.params;
      const { senderId, text } = req.body;
      const reqItem = requestsStore.find((r) => r.requestId === requestId);
      if (!reqItem || reqItem.status !== 'ACCEPTED') {
        res.status(400).json({
          success: false,
          error: 'In-app messaging requires a mutually accepted match.',
        });
        return;
      }

      reqItem.threadMessages.push({
        senderId,
        text,
        createdAt: new Date().toISOString(),
      });
      reqItem.updatedAt = new Date().toISOString();
      res.status(201).json({ success: true, data: reqItem });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
}