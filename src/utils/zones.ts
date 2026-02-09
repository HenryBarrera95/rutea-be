import { latLngToCell, cellToLatLng, cellToBoundary } from 'h3-js';

// H3 Resolution 10: ~110m por lado (2 calles aproximadamente)
const H3_RESOLUTION = 10;

/**
 * Obtiene el ID de zona H3 para una coordenada
 */
export function getZoneId(latitude: number, longitude: number): string {
  return latLngToCell(latitude, longitude, H3_RESOLUTION);
}

/**
 * Obtiene las coordenadas centrales de una zona H3
 */
export function getZoneCenter(h3Id: string): { lat: number; lng: number } {
  const [lat, lng] = cellToLatLng(h3Id);
  return { lat, lng };
}

/**
 * Obtiene los puntos que forman el polígono de una zona H3
 */
export function getZoneBoundary(h3Id: string): Array<{ lat: number; lng: number }> {
  const boundary = cellToBoundary(h3Id);
  return boundary.map(([lat, lng]) => ({ lat, lng }));
}

/**
 * Valida si un H3 ID es válido
 */
export function isValidZoneId(h3Id: string): boolean {
  try {
    cellToLatLng(h3Id);
    return true;
  } catch {
    return false;
  }
}

/**
 * Convierte coordenadas de zona a formato WKT para PostGIS
 * Usado en queries SQL
 */
export function zoneToWKT(h3Id: string): string {
  const boundary = cellToBoundary(h3Id);
  
  // Crear polígono WKT (formato: POLYGON((lng lat, lng lat, ...)))
  // Nota: PostGIS usa (lng, lat), no (lat, lng)
  const points = boundary.map(([lat, lng]) => `${lng} ${lat}`).join(',');
  
  // Cerrar el polígono agregando el primer punto al final
  const firstPoint = boundary[0];
  const closingPoint = `${firstPoint[1]} ${firstPoint[0]}`;
  
  return `POLYGON((${points},${closingPoint}))`;
}

/**
 * Genera un WKT POINT para usar con ST_DWithin en PostGIS
 */
export function pointToWKT(latitude: number, longitude: number): string {
  return `POINT(${longitude} ${latitude})`;
}
