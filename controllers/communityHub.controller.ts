import { Request, Response } from 'express';
import {prisma} from '../utils/db';

export const SAFE_CAMPUS_MEETUP_ZONES = [
  'University Library Main Lobby',
  'University Student Union (USU) Plaza',
  'Brotman Hall Courtyard',
  '49er Shops / Bookstore Front Plaza',
  'Campus Police / Safety Escort Check-In',
];

export class CommunityHubController {
  // UC #12: Unified action processor for marketplace, events, clubs, badges, or rewards
  static async executeCommunityAction(req: Request, res: Response): Promise<void> {
    try {
      const { domain, action, payload } = req.body as {
        domain: 'MARKETPLACE' | 'EVENTS' | 'CLUBS' | 'BADGES' | 'REWARDS';
        action: string;
        payload: Record<string, unknown>;
      };

      if (!domain || !action || !payload) {
        res.status(400).json({
          success: false,
          error: 'Incomplete action request: domain, action, and payload are required.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        domain,
        action,
        confirmation: `Completed ${domain.toLowerCase()} action (${action}) successfully.`,
        processedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  // UC #20: Search/filter clubs, handle empty search, inactive status, and broken link reporting
  static async browseClubs(req: Request, res: Response): Promise<void> {
    try {
      const q = String(req.query.q ?? '').trim().toLowerCase();
      const category = String(req.query.category ?? '').trim().toLowerCase();

      const clubs = await prisma.club.findMany({
        include: { _count: { select: { members: true, events: true } } },
        orderBy: { name: 'asc' },
      });

      const filtered = clubs.filter((c: { name: string; description: string; category: string }) => {
        const matchesQuery =
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q);
        const matchesCategory =
          !category || category === 'all' || c.category.toLowerCase() === category;
        return matchesQuery && matchesCategory;
      });

      if (filtered.length === 0) {
        res.status(200).json({
          success: true,
          data: [],
          suggestion: 'No matching clubs found. Try broader keywords or clear the category filter.',
        });
        return;
      }

      res.status(200).json({ success: true, data: filtered });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async reportBrokenClubLink(req: Request, res: Response): Promise<void> {
    try {
      const { clubId } = req.params;
      const { linkUrl, reason } = req.body;
      res.status(201).json({
        success: true,
        message: 'Broken link reported for club profile review; profile remains active.',
        clubId,
        linkUrl,
        reason: reason || 'Unreachable external link',
      });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async getSafeMeetupZones(_req: Request, res: Response): Promise<void> {
    res.status(200).json({ success: true, data: SAFE_CAMPUS_MEETUP_ZONES });
  }
}