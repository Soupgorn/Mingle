import { HttpError } from '@/lib/server/auth';
import { card, mockDeck } from '@/lib/server/icebreaker/deck';
import type { Card } from '@/lib/server/icebreaker/deck';
import { generateTopics } from '@/lib/server/icebreaker/openrouter';
import { route, requireString, requireUuid, rpc } from '@/lib/server/request';

async function openGroupDeck(
  db: Parameters<typeof rpc>[0], userId: string, roomId: string, refresh: boolean,
) {
  let reservation: any;
  try {
    reservation = await rpc(db, 'reserve_group_icebreaker', {
      p_user: userId, p_room: roomId, p_refresh: refresh,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('not-member')) throw new HttpError(403, 'not-member');
    if (error instanceof Error && error.message.includes('peer-left')) throw new HttpError(409, 'peer-left');
    throw error;
  }
  if (reservation?.error === 'group-icebreaker-cooldown') {
    throw new HttpError(429, 'icebreaker-cooldown', { retryAfter: reservation.retryAfter ?? 30 });
  }

  if (!reservation.shouldGenerate) {
    return {
      cards: Array.isArray(reservation.cards) ? reservation.cards : [],
      generatedAt: reservation.generatedAt ?? null,
      pending: Boolean(reservation.pending),
      ...(reservation.pending ? { retryAfter: reservation.retryAfter ?? 3 } : {}),
    };
  }

  const location = requireString(reservation.location, 'location');
  const history: string[] = Array.isArray(reservation.history)
    ? reservation.history.filter((value: unknown): value is string => typeof value === 'string')
    : [];
  let cards: Card[] | null = null;
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) console.warn('[icebreaker-ai] missing-api-key');
  if (apiKey) {
    const { data: recentMessages, error: messageError } = await db.from('group_messages').select('text')
      .eq('room_id', roomId).order('id', { ascending: false }).limit(20);
    if (messageError) console.warn('[icebreaker-ai] context-message-query-failed');
    const messages = !messageError && Array.isArray(recentMessages)
      ? recentMessages.slice().reverse().map(message => message.text).filter((text): text is string => typeof text === 'string' && Boolean(text.trim()))
      : [];
    const topics = await generateTopics(apiKey, { scene: location, messages, interests: [] }, history);
    if (topics) {
      const aiCards = topics.map(topic => card(topic.text, 'ai'));
      const aiTexts = new Set(aiCards.map(item => item.text));
      const mockCards = mockDeck(location, [...history, ...aiTexts], Math.max(0, 4 - aiCards.length));
      cards = [...aiCards, ...mockCards];
    }
  }
  cards ??= mockDeck(location, history, 4);

  const saved = await rpc(db, 'set_group_icebreaker', {
    p_user: userId, p_room: roomId, p_reserved_at: reservation.reservedAt, p_cards: cards,
  });
  if (!Array.isArray(saved?.cards) || saved.cards.length === 0) throw new HttpError(409, 'icebreaker-changed');
  return { cards: saved.cards, generatedAt: saved.generatedAt ?? null, pending: false };
}

export const GET = route(async ({ db, request, userId }) => {
  const roomId = requireUuid(new URL(request.url).searchParams.get('roomId'), 'room-id');
  return openGroupDeck(db, userId, roomId, false);
});

export const POST = route(async ({ db, input, userId }) => {
  const roomId = requireUuid(input.roomId, 'room-id');
  if (input.action !== 'refresh') throw new HttpError(422, 'invalid-action');
  return openGroupDeck(db, userId, roomId, true);
});
