import 'server-only';
import { checkDatabase, HttpError, serviceClient } from '../auth';
import { rpc } from '../request';
import { card, followUpDeck, mockDeck } from './deck';
import type { Card, Topic } from './deck';
import { generateTopics } from './openrouter';
import { fallbackTopics } from './fallback';
import { prepareContextMessages } from './context';

type Database = ReturnType<typeof serviceClient>;
type Room = {
  location: string;
  interests: string[] | null;
  ai_allowed: boolean;
  icebreaker: Card[] | null;
  icebreaker_at: string | null;
  icebreaker_history: string[];
  a_alias: string;
  b_alias: string;
  own_slot: 'a' | 'b';
};

export async function activeRoom(db: Database, roomId: string, userId: string): Promise<Room> {
  const { data: own, error: ownError } = await db.from('room_members').select('slot')
    .eq('room_id', roomId).eq('user_id', userId).is('left_at', null).maybeSingle();
  checkDatabase(ownError);
  if (!own) throw new HttpError(403, 'not-member');
  const { data, error } = await db.from('rooms')
    .select('location,interests,ai_allowed,icebreaker,icebreaker_at,icebreaker_history,a_alias,b_alias,a_left_at,b_left_at')
    .eq('id', roomId).maybeSingle();
  checkDatabase(error);
  if (!data || data.a_left_at || data.b_left_at) throw new HttpError(409, 'peer-left');
  return { ...data, own_slot: own.slot } as Room;
}

export async function openDeck(
  db: Database,
  roomId: string,
  userId: string,
  mode: 'open' | 'more',
): Promise<{ cards: Card[] }> {
  const room = await activeRoom(db, roomId, userId);
  if (mode === 'open' && room.icebreaker?.length) return { cards: room.icebreaker };

  const args = { p_user: userId, p_room: roomId };
  const history = room.icebreaker_history ?? [];
  let cards: Card[] | null = null;
  let topics: Topic[] | null = null;
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!room.ai_allowed) console.info('[icebreaker-ai] disabled');
  else if (!apiKey) console.warn('[icebreaker-ai] missing-api-key');

  if (room.ai_allowed && apiKey) {
    if (mode === 'open' && history.length) {
      const { data, error } = await db.from('room_icebreaker_pools').select('pool').eq('room_id', roomId).maybeSingle();
      checkDatabase(error);
      if (Array.isArray(data?.pool?.topics)) cards = followUpDeck(data.pool.topics as Topic[], history);
    }

    if (!cards) {
      const reserved = await rpc(db, 'reserve_icebreaker_ai', args);
      if (!reserved) {
        const updated = await activeRoom(db, roomId, userId);
        if (mode === 'open' && updated.icebreaker?.length) return { cards: updated.icebreaker };
        const lastAt = updated.icebreaker_at ? Date.parse(updated.icebreaker_at) : Date.now();
        const retryAfter = Math.max(1, Math.ceil((lastAt + 30_000 - Date.now()) / 1000));
        throw new HttpError(429, 'icebreaker-cooldown', { retryAfter });
      }
      const { data: recentMessages, error: messageError } = await db.from('messages').select('sender,text,kind')
        .eq('room_id', roomId).eq('kind', 'text').order('id', { ascending: false }).limit(20);
      if (messageError) console.warn('[icebreaker-ai] context-message-query-failed');
      const messages = !messageError && Array.isArray(recentMessages)
        ? prepareContextMessages(recentMessages.slice().reverse(), row => row.sender === room.own_slot ? 'You' : 'A', [room.a_alias, room.b_alias])
        : [];
      const generated = await generateTopics(apiKey, {
        scene: room.location,
        messages,
        interests: room.interests ?? [],
      }, history, [room.a_alias, room.b_alias]);
      if (generated.source === 'model') topics = generated.topics;
      const source = generated.source === 'model' ? 'ai' : 'mock';
      const firstCards = generated.topics.map(topic => card(topic.text, source));
      cards = [...firstCards, ...mockDeck(room.location, [...history, ...firstCards.map(item => item.text)], 2)];
    }
  }

  if (!cards && room.ai_allowed) {
    const presets = fallbackTopics(room.interests ?? [], history).map(topic => card(topic.text, 'mock'));
    cards = [...presets, ...mockDeck(room.location, [...history, ...presets.map(item => item.text)], 2)];
  }
  cards ??= mockDeck(room.location, history);
  const saved = await rpc(db, 'set_icebreaker', {
    ...args, p_cards: cards, p_pool: topics ? { topics } : null, p_expected_history: history,
  });
  if (!Array.isArray(saved?.cards)) throw new HttpError(409, 'icebreaker-changed');
  return { cards: saved.cards };
}
