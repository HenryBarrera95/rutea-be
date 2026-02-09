import { Router } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { prisma } from '../db/prisma.js';
import { getZoneId, getZoneBoundary, getZoneCenter } from '../utils/zones.js';

export const mapRouter = Router();

// Tipos para las respuestas
interface NearbyZone {
  id: string;
  h3Id: string;
  latitude: number;
  longitude: number;
  capturedBy: string | null;
  capturedAt: Date | null;
  status: string;
  boundary: Array<{ lat: number; lng: number }>;
  capturePercentage?: number;
}

interface ActiveRoute {
  id: string;
  userId: string;
  userName: string;
  activityType: string;
  startedAt: Date;
  points: Array<{ latitude: number; longitude: number }>;
}

interface MapDataResponse {
  zones: NearbyZone[];
  activeRoutes: ActiveRoute[];
  userLocation?: { latitude: number; longitude: number };
}

/**
 * GET /map/zones
 * Retorna las zonas H10 cercanas a la ubicacion del usuario
 */
mapRouter.get('/map/zones', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { latitude, longitude, radiusKm = 2 } = req.query;

    if (!latitude || !longitude) {
      return res.status(400).json({
        message: 'Latitude and longitude are required',
      });
    }

    const lat = parseFloat(latitude as string);
    const lng = parseFloat(longitude as string);
    const radius = parseFloat(radiusKm as string);

    if (isNaN(lat) || isNaN(lng) || isNaN(radius)) {
      return res.status(400).json({ message: 'Invalid coordinates or radius' });
    }

    // Usar query raw de Prisma con PostGIS para encontrar zonas cercanas
    const nearbyZonesRaw = await prisma.$queryRaw<
      Array<{
        id: string;
        h3Id: string;
        latitude: number;
        longitude: number;
        capturedBy: string | null;
        capturedAt: Date | null;
        status: string;
      }>
    >`
      SELECT 
        id,
        "h3Id",
        latitude,
        longitude,
        "capturedBy",
        "capturedAt",
        status
      FROM "Zone"
      WHERE ST_DWithin(
        ST_SetSRID(ST_Point(longitude, latitude), 4326),
        ST_SetSRID(ST_Point(${lng}, ${lat}), 4326),
        ${radius * 1000}::double precision
      )
      ORDER BY ST_Distance(
        ST_SetSRID(ST_Point(longitude, latitude), 4326),
        ST_SetSRID(ST_Point(${lng}, ${lat}), 4326)
      )
      LIMIT 100
    `;

    // Mapear resultados y agregar boundary
    const zones: NearbyZone[] = nearbyZonesRaw.map((zone) => ({
      id: zone.id,
      h3Id: zone.h3Id,
      latitude: zone.latitude,
      longitude: zone.longitude,
      capturedBy: zone.capturedBy,
      capturedAt: zone.capturedAt,
      status: zone.status,
      boundary: getZoneBoundary(zone.h3Id),
    }));

    return res.json({ zones });
  } catch (error) {
    console.error('Error fetching zones:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

/**
 * GET /map/active-routes
 * Retorna las rutas activas de otros usuarios
 */
mapRouter.get('/map/active-routes', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { latitude, longitude, radiusKm = 5 } = req.query;

    if (!latitude || !longitude) {
      return res.status(400).json({
        message: 'Latitude and longitude are required',
      });
    }

    const lat = parseFloat(latitude as string);
    const lng = parseFloat(longitude as string);
    const radius = parseFloat(radiusKm as string);

    if (isNaN(lat) || isNaN(lng) || isNaN(radius)) {
      return res.status(400).json({ message: 'Invalid coordinates or radius' });
    }

    // Obtener sesiones activas de otros usuarios
    const activeSessions = await prisma.trackingSession.findMany({
      where: {
        status: 'ACTIVE',
        userId: { not: req.user.id },
      },
      include: {
        user: { select: { id: true, name: true } },
        points: {
          orderBy: { timestamp: 'asc' },
        },
      },
    });

    // Filtrar sesiones que tengan puntos cercanos al usuario
    const activeRoutes: ActiveRoute[] = activeSessions
      .filter((session) => {
        return session.points.some((point) => {
          const distance = Math.sqrt(
            Math.pow(point.latitude - lat, 2) + Math.pow(point.longitude - lng, 2)
          );
          return distance < radius * 0.009;
        });
      })
      .map((session) => ({
        id: session.id,
        userId: session.userId,
        userName: session.user.name,
        activityType: session.type,
        startedAt: session.startedAt,
        points: session.points.map((p) => ({
          latitude: p.latitude,
          longitude: p.longitude,
        })),
      }));

    return res.json({ activeRoutes });
  } catch (error) {
    console.error('Error fetching active routes:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

/**
 * GET /map/data
 * Retorna datos consolidados: zonas cercanas, rutas activas y ubicacion del usuario
 */
mapRouter.get('/map/data', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { latitude, longitude, zonesRadius = 2, routesRadius = 5 } = req.query;

    if (!latitude || !longitude) {
      return res.status(400).json({
        message: 'Latitude and longitude are required',
      });
    }

    const lat = parseFloat(latitude as string);
    const lng = parseFloat(longitude as string);
    const zonesRadiusKm = parseFloat(zonesRadius as string);
    const routesRadiusKm = parseFloat(routesRadius as string);

    if (
      isNaN(lat) ||
      isNaN(lng) ||
      isNaN(zonesRadiusKm) ||
      isNaN(routesRadiusKm)
    ) {
      return res.status(400).json({
        message: 'Invalid coordinates or radius values',
      });
    }

    // Obtener zonas cercanas
    const zonesRaw = await prisma.$queryRaw<
      Array<{
        id: string;
        h3Id: string;
        latitude: number;
        longitude: number;
        capturedBy: string | null;
        capturedAt: Date | null;
        status: string;
      }>
    >`
      SELECT 
        id,
        "h3Id",
        latitude,
        longitude,
        "capturedBy",
        "capturedAt",
        status
      FROM "Zone"
      WHERE ST_DWithin(
        ST_SetSRID(ST_Point(longitude, latitude), 4326),
        ST_SetSRID(ST_Point(${lng}, ${lat}), 4326),
        ${zonesRadiusKm * 1000}::double precision
      )
      ORDER BY ST_Distance(
        ST_SetSRID(ST_Point(longitude, latitude), 4326),
        ST_SetSRID(ST_Point(${lng}, ${lat}), 4326)
      )
      LIMIT 100
    `;

    const zones: NearbyZone[] = zonesRaw.map((zone) => ({
      id: zone.id,
      h3Id: zone.h3Id,
      latitude: zone.latitude,
      longitude: zone.longitude,
      capturedBy: zone.capturedBy,
      capturedAt: zone.capturedAt,
      status: zone.status,
      boundary: getZoneBoundary(zone.h3Id),
    }));

    // Obtener rutas activas
    const activeSessions = await prisma.trackingSession.findMany({
      where: {
        status: 'ACTIVE',
        userId: { not: req.user.id },
      },
      include: {
        user: { select: { id: true, name: true } },
        points: {
          orderBy: { timestamp: 'asc' },
        },
      },
    });

    const activeRoutes: ActiveRoute[] = activeSessions
      .filter((session) => {
        return session.points.some((point) => {
          const distance = Math.sqrt(
            Math.pow(point.latitude - lat, 2) + Math.pow(point.longitude - lng, 2)
          );
          return distance < routesRadiusKm * 0.009;
        });
      })
      .map((session) => ({
        id: session.id,
        userId: session.userId,
        userName: session.user.name,
        activityType: session.type,
        startedAt: session.startedAt,
        points: session.points.map((p) => ({
          latitude: p.latitude,
          longitude: p.longitude,
        })),
      }));

    const response: MapDataResponse = {
      zones,
      activeRoutes,
      userLocation: { latitude: lat, longitude: lng },
    };

    return res.json(response);
  } catch (error) {
    console.error('Error fetching map data:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

/**
 * POST /map/capture-zone
 * Captura una zona cuando el usuario pasa por ella
 */
mapRouter.post('/map/capture-zone', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { latitude, longitude } = req.body;

    if (!latitude || !longitude) {
      return res.status(400).json({
        message: 'Latitude and longitude are required in body',
      });
    }

    const h3Id = getZoneId(latitude, longitude);
    const zoneCenter = getZoneCenter(h3Id);

    // Buscar o crear la zona
    const zone = await prisma.zone.upsert({
      where: { h3Id },
      update: {
        capturedBy: req.user.id,
        capturedAt: new Date(),
        status: 'CAPTURED',
      },
      create: {
        h3Id,
        latitude: zoneCenter.lat,
        longitude: zoneCenter.lng,
        capturedBy: req.user.id,
        capturedAt: new Date(),
        status: 'CAPTURED',
      },
    });

    return res.json({ zone });
  } catch (error) {
    console.error('Error capturing zone:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// Endpoint anterior para compatibilidad
mapRouter.get('/map/nearby', requireAuth, async (req: AuthRequest, res) => {
  return res.json({ markers: [] });
});
