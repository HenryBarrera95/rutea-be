import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';

export const trackingRouter = Router();

const startSchema = z.object({
  type: z.enum(['RUNNING', 'CYCLING']),
});

const pointSchema = z.object({
  lat: z.number(),
  lng: z.number(),
  accuracy: z.number().optional(),
  speed: z.number().optional(),
  heading: z.number().optional(),
  timestamp: z.number(),
});

const pointsSchema = z.object({
  points: z.array(pointSchema).min(1).max(200),
});

const MAX_ACCURACY_METERS = 25;

trackingRouter.post(
  '/tracking/sessions',
  requireAuth,
  async (req: AuthRequest, res) => {
    const userId = req.user?.id;
    const parsed = startSchema.safeParse(req.body);
    if (!userId || !parsed.success) {
      return res.status(400).json({ message: 'Invalid payload' });
    }

    const session = await prisma.trackingSession.create({
      data: {
        userId,
        type: parsed.data.type,
      },
      select: {
        id: true,
        type: true,
        startedAt: true,
        status: true,
      },
    });

    return res.status(201).json({ session });
  }
);

trackingRouter.post(
  '/tracking/sessions/:id/points',
  requireAuth,
  async (req: AuthRequest, res) => {
    const userId = req.user?.id;
    const sessionId = req.params.id;
    const parsed = pointsSchema.safeParse(req.body);
    if (!userId || !parsed.success) {
      return res.status(400).json({ message: 'Invalid payload' });
    }

    const session = await prisma.trackingSession.findFirst({
      where: { id: sessionId, userId, status: 'ACTIVE' },
      select: { id: true, type: true },
    });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    const filtered = parsed.data.points.filter((point) => {
      if (point.accuracy && point.accuracy > MAX_ACCURACY_METERS) {
        return false;
      }
      if (point.lat < -90 || point.lat > 90) {
        return false;
      }
      if (point.lng < -180 || point.lng > 180) {
        return false;
      }
      if (session.type === 'RUNNING' && point.speed && point.speed > 12) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      return res.json({ stored: 0 });
    }

    await prisma.trackingPoint.createMany({
      data: filtered.map((point) => ({
        sessionId,
        latitude: point.lat,
        longitude: point.lng,
        accuracy: point.accuracy,
        speed: point.speed,
        heading: point.heading,
        timestamp: new Date(point.timestamp),
      })),
    });

    return res.json({ stored: filtered.length });
  }
);

trackingRouter.post(
  '/tracking/sessions/:id/stop',
  requireAuth,
  async (req: AuthRequest, res) => {
    const userId = req.user?.id;
    const sessionId = req.params.id;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const session = await prisma.trackingSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true },
    });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    await prisma.trackingSession.update({
      where: { id: sessionId },
      data: {
        status: 'STOPPED',
        endedAt: new Date(),
      },
    });

    const points = await prisma.trackingPoint.findMany({
      where: { sessionId },
      orderBy: { timestamp: 'asc' },
      select: { timestamp: true },
    });

    const pointsCount = points.length;
    const durationSec =
      pointsCount > 1
        ? Math.max(
            0,
            Math.floor(
              (points[pointsCount - 1].timestamp.getTime() -
                points[0].timestamp.getTime()) /
                1000
            )
          )
        : 0;
    const isValid = pointsCount >= 20 && durationSec >= 300;

    return res.json({
      summary: {
        points: pointsCount,
        durationSec,
        isValid,
      },
    });
  }
);
