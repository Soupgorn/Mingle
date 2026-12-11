import 'server-only';
import { NextResponse } from 'next/server';
import { authenticatedUser, checkDatabase, HttpError, serviceClient } from './auth';

type Input = Record<string, unknown>;
type Context = { input: Input; userId: string; db: ReturnType<typeof serviceClient>; request: Request };

async function readInput(request: Request): Promise<Input> {
  if (request.method === 'GET' || request.headers.get('content-length') === '0') return {};
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'invalid-content-type');

  const body = request.body?.getReader();
  if (!body) return {};
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await body.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await body.cancel();
        throw new HttpError(413, 'request-too-large');
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } finally {
    body.releaseLock();
  }

  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Input;
  } catch {
    throw new HttpError(400, 'invalid-json');
  }
}

export function route(run: (context: Context) => Promise<unknown>, { checkTab = true } = {}) {
  return async (request: Request) => {
    const headers = { 'Cache-Control': 'no-store' };
    try {
      if (request.method !== 'GET') {
        const origin = request.headers.get('origin');
        if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, 'invalid-origin');
      }
      const user = await authenticatedUser();
      const input = await readInput(request);
      const db = serviceClient();
      if (checkTab) {
        const tabId = requireUuid(request.headers.get('x-mingle-tab'), 'tab-id');
        const { data, error } = await db.from('sessions').select('tab_id')
          .eq('user_id', user.id).maybeSingle();
        checkDatabase(error);
        if (data?.tab_id !== tabId) throw new HttpError(409, 'stale-tab');
      }
      const result = await run({ input, userId: user.id, db, request });
      return NextResponse.json(result ?? { ok: true }, { headers });
    } catch (error) {
      if (error instanceof HttpError) {
        return NextResponse.json({ error: error.code, ...error.details }, { status: error.status, headers });
      }
      return NextResponse.json({ error: 'request-failed' }, { status: 500, headers });
    }
  };
}

export async function rpc(db: Context['db'], name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args);
  checkDatabase(error);
  return data;
}

export function requireString(value: unknown, key: string): string {
  if (typeof value !== 'string') throw new HttpError(422, 'invalid-' + key);
  return value;
}

export function requireFlag(value: unknown, key: string): boolean {
  if (typeof value !== 'boolean') throw new HttpError(422, 'invalid-' + key);
  return value;
}

export function requireUuid(value: unknown, key: string): string {
  const text = requireString(value, key);
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(text)) throw new HttpError(422, 'invalid-' + key);
  return text;
}
