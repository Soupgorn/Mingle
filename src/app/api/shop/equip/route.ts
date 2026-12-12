import { route, requireString } from '@/lib/server/request';
import { checkDatabase, HttpError } from '@/lib/server/auth';
import { patchAvatar, readProfile } from '@/lib/server/profile';

const slots = ['hat', 'outfit', 'frame', 'bubble'] as const;
type Slot = typeof slots[number];

export const POST = route(async ({ db, input, userId }) => {
  const slot = requireString(input.slot, 'slot');
  if (!slots.includes(slot as Slot)) throw new HttpError(422, 'invalid-slot');
  const itemId = input.itemId == null ? null : requireString(input.itemId, 'item-id');
  if (!await readProfile(db, userId)) throw new HttpError(404, 'profile-not-found');

  if (itemId !== null) {
    const { data: item, error: itemError } = await db.from('items')
      .select('id,slot,source,active').eq('id', itemId).maybeSingle();
    checkDatabase(itemError);
    if (!item || !item.active || item.slot !== slot) throw new HttpError(422, 'invalid-item');
    if (item.source !== 'free') {
      const { data: ownership, error: ownershipError } = await db.from('inventory')
        .select('item_id').eq('user_id', userId).eq('item_id', itemId).maybeSingle();
      checkDatabase(ownershipError);
      if (!ownership) throw new HttpError(403, 'item-not-owned');
    }
  }

  const { profile } = await patchAvatar(db, userId, { [slot]: itemId });
  return { avatar: profile.avatar };
});
