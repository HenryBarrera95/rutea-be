import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';

export const friendsRouter = Router();

const requestSchema = z.object({
  receiverId: z.string(),
});

friendsRouter.post('/friends/requests', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const parsed = requestSchema.safeParse(req.body);
  if (!userId || !parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }

  const { receiverId } = parsed.data;
  if (receiverId === userId) {
    return res.status(400).json({ message: 'Invalid receiver' });
  }

  const existing = await prisma.friendRequest.findFirst({
    where: {
      OR: [
        { senderId: userId, receiverId },
        { senderId: receiverId, receiverId: userId },
      ],
      status: { in: ['PENDING', 'ACCEPTED'] },
    },
  });
  if (existing) {
    return res.status(409).json({ message: 'Request already exists' });
  }

  const request = await prisma.friendRequest.create({
    data: { senderId: userId, receiverId },
  });

  return res.status(201).json({ request });
});

friendsRouter.get('/friends/requests', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const incoming = await prisma.friendRequest.findMany({
    where: { receiverId: userId },
  });
  const outgoing = await prisma.friendRequest.findMany({
    where: { senderId: userId },
  });

  return res.json({ incoming, outgoing });
});

friendsRouter.post(
  '/friends/requests/:requestId/accept',
  requireAuth,
  async (req: AuthRequest, res) => {
    const userId = req.user?.id;
    const { requestId } = req.params;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const request = await prisma.friendRequest.findUnique({
      where: { id: requestId },
    });
    if (!request || request.receiverId !== userId) {
      return res.status(404).json({ message: 'Request not found' });
    }

    const updated = await prisma.friendRequest.update({
      where: { id: requestId },
      data: { status: 'ACCEPTED' },
    });

    return res.json({ request: updated });
  }
);

friendsRouter.get('/friends', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const accepted = await prisma.friendRequest.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
    include: {
      sender: { select: { id: true, name: true, email: true } },
      receiver: { select: { id: true, name: true, email: true } },
    },
  });

  const friends = accepted.map((item) =>
    item.senderId === userId ? item.receiver : item.sender
  );

  const unique = Array.from(
    new Map(friends.map((friend) => [friend.id, friend])).values()
  );

  return res.json({ friends: unique });
});
