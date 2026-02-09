import crypto from 'crypto';
import { env } from '../config/env.js';

export function generateRefreshToken() {
  const token = crypto.randomBytes(64).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(
    Date.now() + env.refreshTokenDays * 24 * 60 * 60 * 1000
  );

  return { token, tokenHash, expiresAt };
}

export function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
