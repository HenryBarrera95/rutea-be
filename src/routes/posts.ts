import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';

export const postsRouter = Router();

const postSchema = z.object({
  type: z.enum(['RUNNING', 'CYCLING', 'ACHIEVEMENT']),
  distance: z.number().optional(),
  comment: z.string().max(280).optional(),
});

postsRouter.post('/posts', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const parsed = postSchema.safeParse(req.body);
  if (!userId || !parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }

  const post = await prisma.post.create({
    data: { userId, ...parsed.data },
  });

  return res.status(201).json({ post });
});

postsRouter.get('/posts/feed', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  const take = Math.min(Number(req.query.take ?? 10), 50);
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;

  const accepted = await prisma.friendRequest.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
  });

  const friendIds = accepted.map((item) =>
    item.senderId === userId ? item.receiverId : item.senderId
  );

  const posts = await prisma.post.findMany({
    where: { userId: { in: [userId, ...friendIds] } },
    orderBy: { createdAt: 'desc' },
    take: take + 1,
    ...(cursor
      ? {
          cursor: { id: cursor },
          skip: 1,
        }
      : {}),
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  const nextCursor = posts.length > take ? posts[take]?.id ?? null : null;
  return res.json({ posts: posts.slice(0, take), nextCursor });
});
