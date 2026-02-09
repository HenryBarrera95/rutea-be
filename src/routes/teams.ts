import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';

export const teamsRouter = Router();

const createTeamSchema = z.object({
  name: z.string().min(2).max(80),
  memberIds: z.array(z.string()).optional(),
});

const inviteSchema = z.object({
  receiverId: z.string(),
});

teamsRouter.post('/teams', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createTeamSchema.safeParse(req.body);
  if (!parsed.success || !req.user?.id) {
    return res.status(400).json({ message: 'Invalid payload' });
  }

  const { name, memberIds = [] } = parsed.data;
  const ownerId = req.user.id;
  const ids = Array.from(new Set(memberIds.filter((id) => id !== ownerId)));
  const team = await prisma.team.create({
    data: {
      name,
      members: {
        create: [{ userId: ownerId, role: 'OWNER' }],
      },
    },
    include: { members: true },
  });

  if (ids.length > 0) {
    const users = await prisma.user.findMany({ where: { id: { in: ids } } });
    await prisma.teamInvite.createMany({
      data: users.map((user) => ({
        teamId: team.id,
        senderId: ownerId,
        receiverId: user.id,
      })),
      skipDuplicates: true,
    });
  }

  return res.status(201).json({ team });
});

teamsRouter.get('/teams', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const teams = await prisma.team.findMany({
    where: { members: { some: { userId } } },
    include: { members: true },
  });

  return res.json({ teams });
});

teamsRouter.get('/teams/:teamId', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const { teamId } = req.params;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const membership = await prisma.teamMember.findFirst({
    where: { teamId, userId },
  });
  if (!membership) {
    return res.status(403).json({ message: 'Forbidden' });
  }

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { members: true },
  });

  return res.json({ team });
});

teamsRouter.post('/teams/:teamId/members', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const { teamId } = req.params;
  const parsed = inviteSchema.safeParse(req.body);
  if (!userId || !parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }

  const ownerMembership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
  });
  if (!ownerMembership || ownerMembership.role !== 'OWNER') {
    return res.status(403).json({ message: 'Forbidden' });
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: parsed.data.receiverId },
  });
  if (!targetUser) {
    return res.status(404).json({ message: 'User not found' });
  }

  const existingInvite = await prisma.teamInvite.findUnique({
    where: { teamId_receiverId: { teamId, receiverId: targetUser.id } },
  });
  if (existingInvite && existingInvite.status === 'PENDING') {
    return res.status(409).json({ message: 'Invite already exists' });
  }

  const invite = await prisma.teamInvite.create({
    data: {
      teamId,
      senderId: userId,
      receiverId: targetUser.id,
    },
  });

  return res.status(201).json({ invite });
});

teamsRouter.get('/teams/invites', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const invites = await prisma.teamInvite.findMany({
    where: { receiverId: userId, status: 'PENDING' },
    include: {
      team: { select: { id: true, name: true } },
      sender: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ invites });
});

teamsRouter.post(
  '/teams/invites/:inviteId/accept',
  requireAuth,
  async (req: AuthRequest, res) => {
    const userId = req.user?.id;
    const { inviteId } = req.params;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const invite = await prisma.teamInvite.findUnique({ where: { id: inviteId } });
    if (!invite || invite.receiverId !== userId) {
      return res.status(404).json({ message: 'Invite not found' });
    }
    if (invite.status !== 'PENDING') {
      return res.status(409).json({ message: 'Invite already handled' });
    }

    await prisma.teamMember.upsert({
      where: { teamId_userId: { teamId: invite.teamId, userId } },
      update: {},
      create: { teamId: invite.teamId, userId, role: 'MEMBER' },
    });

    const updated = await prisma.teamInvite.update({
      where: { id: invite.id },
      data: { status: 'ACCEPTED' },
    });

    return res.json({ invite: updated });
  }
);

teamsRouter.post(
  '/teams/invites/:inviteId/decline',
  requireAuth,
  async (req: AuthRequest, res) => {
    const userId = req.user?.id;
    const { inviteId } = req.params;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const invite = await prisma.teamInvite.findUnique({ where: { id: inviteId } });
    if (!invite || invite.receiverId !== userId) {
      return res.status(404).json({ message: 'Invite not found' });
    }
    if (invite.status !== 'PENDING') {
      return res.status(409).json({ message: 'Invite already handled' });
    }

    const updated = await prisma.teamInvite.update({
      where: { id: invite.id },
      data: { status: 'DECLINED' },
    });

    return res.json({ invite: updated });
  }
);
