import crypto from 'node:crypto';
import { Request, Response } from 'express';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient, StudyMode } from '@prisma/client';
import { CreateStudyGroupDTO, JoinStudyGroupDTO } from '../types/studyGroup';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function normalizeIdentifier(params: {
  id?: string;
  email?: string;
  fallbackEmail?: string;
}) {
  const rawId = params.id?.trim() || '';
  const rawEmail = params.email?.trim().toLowerCase() || '';
  const idLooksLikeEmail = rawId.includes('@');

  const email =
    rawEmail ||
    (idLooksLikeEmail ? rawId.toLowerCase() : '') ||
    params.fallbackEmail?.trim().toLowerCase() ||
    '';

  const id = !idLooksLikeEmail && rawId ? rawId : undefined;

  return { id, email };
}

async function resolveUser(params: {
  id?: string;
  email?: string;
  name?: string;
  fallbackEmail?: string;
}) {
  const { id, email } = normalizeIdentifier(params);

  if (id) {
    const byId = await prisma.user.findUnique({ where: { id } });
    if (byId) return byId;
  }

  if (email) {
    const existing = await prisma.user.findUnique({
      where: { email },
    });
    if (existing) return existing;

    const fallbackName =
      params.name?.trim() || email.split('@')[0] || 'Student';

    return prisma.user.create({
      data: {
        id: id || crypto.randomUUID(),
        email,
        name: fallbackName,
      },
    });
  }

  return null;
}

export class StudyGroupController {
  static async createGroup(req: Request, res: Response): Promise<void> {
    try {
      const data: CreateStudyGroupDTO = req.body;

      if (!data.courseCode?.trim() || !data.title?.trim() || !data.description?.trim()) {
        res.status(400).json({
          success: false,
          error: 'courseCode, title, and description are required.',
        });
        return;
      }

      const creator = await resolveUser({
        id: data.creatorId,
        email: data.creatorEmail,
        name: data.creatorName,
        fallbackEmail: 'student@student.csulb.edu',
      });

      if (!creator) {
        res.status(400).json({
          success: false,
          error: 'A valid creatorId or creatorEmail is required.',
        });
        return;
      }

      const validModes = new Set<string>(Object.values(StudyMode));
      const requestedMode = String(data.mode || StudyMode.HYBRID).trim().toUpperCase();
      const resolvedMode: StudyMode = validModes.has(requestedMode)
        ? (requestedMode as StudyMode)
        : StudyMode.HYBRID;

      const group = await prisma.studyGroup.create({
        data: {
          courseCode: data.courseCode.trim().toUpperCase(),
          title: data.title.trim(),
          description: data.description.trim(),
          mode: resolvedMode,
          maxMembers: data.maxMembers && data.maxMembers >= 2 ? data.maxMembers : 6,
          members: {
            create: { userId: creator.id },
          },
        },
        include: {
          members: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
      });

      res.status(201).json({ success: true, data: group });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async getGroups(req: Request, res: Response): Promise<void> {
    try {
      const { courseCode, mode } = req.query;

      const groups = await prisma.studyGroup.findMany({
        where: {
          ...(courseCode
            ? { courseCode: String(courseCode).trim().toUpperCase() }
            : {}),
          ...(mode ? { mode: String(mode).trim().toUpperCase() as StudyMode } : {}),
        },
        include: {
          members: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({ success: true, data: groups });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async joinGroup(req: Request, res: Response): Promise<void> {
    try {
      const data: JoinStudyGroupDTO = req.body;

      if (!data.groupId) {
        res.status(400).json({ success: false, error: 'groupId is required.' });
        return;
      }

      const memberUser = await resolveUser({
        id: data.userId,
        email: data.userEmail,
        name: data.userName,
        fallbackEmail: 'student@student.csulb.edu',
      });

      if (!memberUser) {
        res.status(400).json({
          success: false,
          error: 'A valid userId or userEmail is required.',
        });
        return;
      }

      const membership = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const group = await tx.studyGroup.findUnique({
          where: { id: data.groupId },
          include: { _count: { select: { members: true } } },
        });

        if (!group) {
          throw new Error('NOT_FOUND');
        }

        const existingMembership = await tx.studyGroupMember.findUnique({
          where: {
            studyGroupId_userId: {
              studyGroupId: data.groupId,
              userId: memberUser.id,
            },
          },
        });

        if (existingMembership) {
          throw new Error('ALREADY_MEMBER');
        }

        if (group._count.members >= group.maxMembers) {
          throw new Error('GROUP_FULL');
        }

        return tx.studyGroupMember.create({
          data: {
            studyGroupId: data.groupId,
            userId: memberUser.id,
          },
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        });
      });

      res.status(201).json({ success: true, data: membership });
    } catch (error) {
      const message = (error as Error).message;
      if (message === 'NOT_FOUND') {
        res.status(404).json({ success: false, error: 'Study group not found.' });
        return;
      }
      if (message === 'GROUP_FULL') {
        res.status(400).json({ success: false, error: 'Group has reached maximum capacity.' });
        return;
      }
      if (message === 'ALREADY_MEMBER') {
        res.status(400).json({ success: false, error: 'User is already in this study group.' });
        return;
      }
      res.status(500).json({ success: false, error: message });
    }
  }
}