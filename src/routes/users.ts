import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';

export const usersRouter = Router();

usersRouter.get('/users', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const query = typeof req.query.query === 'string' ? req.query.query.trim() : '';
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const users = await prisma.user.findMany({
    where: {
      id: { not: userId },
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { email: { contains: query, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: { id: true, name: true, email: true, createdAt: true, updatedAt: true },
    take: 20,
  });

  return res.json({ users });
});
