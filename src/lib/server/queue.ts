import 'server-only';
import { hashUserId } from '@/lib/hmac';
import { checkDatabase, HttpError, serviceClient } from './auth';

const locations = new Set(['cafe', 'garden', 'football', 'sea', 'beach', 'library', 'rooftop']);
const interests = new Set(['music', 'movies', 'games', 'sports', 'food', 'travel', 'tech', 'art']);

export function selectedLocation(value: unknown): string {
  if (typeof value !== 'string' || !locations.has(value)) throw new HttpError(422, 'bad-selection');
  return value;
}

export function selectedInterests(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3 ||
    value.some(item => typeof item !== 'string' || !interests.has(item)) ||
    new Set(value).size !== value.length) throw new HttpError(422, 'bad-selection');
  return value;
}

export async function checkBan(db: ReturnType<typeof serviceClient>, userId: string): Promise<void> {
  if (!process.env.HMAC_SECRET) throw new HttpError(503, 'moderation-unconfigured');
  const { data, error } = await db.from('bans').select('user_hash').eq('user_hash', hashUserId(userId))
    .or('until.is.null,until.gt.' + new Date().toISOString()).maybeSingle();
  checkDatabase(error);
  if (data) throw new HttpError(403, 'banned');
}
