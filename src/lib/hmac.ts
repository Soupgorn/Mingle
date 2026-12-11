import 'server-only';
import { createHmac } from 'node:crypto';

export function hashUserId(userId: string): string {
  const secret = process.env.HMAC_SECRET;
  if (!secret) throw new Error('HMAC_SECRET unavailable');
  return createHmac('sha256', secret).update(userId.toLowerCase()).digest('hex');
}
