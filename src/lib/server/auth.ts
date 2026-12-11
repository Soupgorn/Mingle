import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, readonly details?: Record<string, unknown>) {
    super(code);
  }
}

const expectedDatabaseErrors: Record<string, number> = {
  'age-required': 403,
  'bad-selection': 422,
  'not-member': 403,
  'peer-left': 409,
  'empty': 422,
  'too-long': 422,
  'rate-limited': 429,
  'spam': 422,
  'invalid-card': 409,
  'not-waiting': 409,
  'too-early': 409,
  'already-queued': 409,
  'in-room': 409,
  'banned': 403,
  'active-room': 409,
  'item-not-found': 404,
  'already-owned': 409,
  'insufficient-coins': 409,
  'quest-not-ready': 409,
  'quest-already-claimed': 409,
};

export function checkDatabase(error: { message: string } | null): void {
  if (!error) return;
  if (Object.hasOwn(expectedDatabaseErrors, error.message)) {
    throw new HttpError(expectedDatabaseErrors[error.message], error.message);
  }
  throw new HttpError(500, 'request-failed');
}

function projectUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new HttpError(503, 'service-unconfigured');
  return url;
}

export function serviceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new HttpError(503, 'service-unconfigured');
  return createClient(projectUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function authenticatedUser() {
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!publicKey) throw new HttpError(503, 'service-unconfigured');

  const cookieJar = await cookies();
  const client = createServerClient(projectUrl(), publicKey, {
    cookies: {
      getAll: () => cookieJar.getAll(),
      setAll: values => {
        for (const { name, value, options } of values) cookieJar.set(name, value, options);
      },
    },
  });

  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new HttpError(401, 'unauthorized');
  return data.user;
}
