import 'server-only';
import { randomInt } from 'node:crypto';
import { filterMessage } from '@/lib/filter';
import { isRegistrationBase, registrationItems } from '@/lib/client/registration-assets';
import { checkDatabase, HttpError, serviceClient } from './auth';
import { requireString } from './request';

const animals = ['นกฮูก', 'แมว', 'จิ้งจอก', 'กระต่าย', 'แพนด้า', 'เพนกวิน'];
const colors = ['สีส้ม', 'สีฟ้า', 'สีม่วง', 'สีชมพู', 'สีเขียว', 'สีเหลือง'];
const slots = ['hat', 'outfit', 'frame', 'bubble'] as const;
const starterSlots = { starterTop: 'top', starterBottom: 'bottom', starterShoes: 'shoes' } as const;
const profileFields = 'id,alias,avatar,age_confirmed_at,ai_enabled';
type Database = ReturnType<typeof serviceClient>;

export function defaultAlias(): string {
  return animals[randomInt(animals.length)] + colors[randomInt(colors.length)];
}

export async function readProfile(db: Database, userId: string) {
  const { data, error } = await db.from('profiles').select(profileFields).eq('id', userId).maybeSingle();
  checkDatabase(error);
  return data;
}

export async function updateProfile(db: Database, userId: string, changes: Record<string, unknown>) {
  const { data, error } = await db.from('profiles').update(changes).eq('id', userId)
    .select(profileFields).maybeSingle();
  checkDatabase(error);
  if (!data) throw new HttpError(404, 'profile-not-found');
  return { profile: data };
}

export function validatedAlias(value: unknown): string {
  const result = filterMessage(requireString(value, 'alias'), 2, 20);
  if (!result.ok) throw new HttpError(422, result.error);
  return result.text;
}

export function validatedAvatar(value: unknown): Record<string, string | null> {
  const input = avatarObject(value);
  if (Object.keys(input).some(key => !slots.some(slot => slot === key) && !Object.hasOwn(starterSlots, key) && key !== 'base')) throw new HttpError(422, 'invalid-avatar');
  const avatar: Record<string, string | null> = {};
  if (input.base !== undefined && input.base !== 'male' && input.base !== 'female') throw new HttpError(422, 'invalid-avatar');
  if (input.base === 'male' || input.base === 'female') avatar.base = input.base;
  for (const [key, slot] of Object.entries(starterSlots)) {
    const item = input[key];
    if (item == null) continue;
    const allowed = input.base === 'male'
      ? slot === 'top' ? ['ocean-tshirt', 'striped-shirt'] : slot === 'bottom' ? ['sport-shorts'] : []
      : input.base === 'female' ? slot === 'top' ? ['cat-sweater'] : slot === 'shoes' ? ['mary-jane-shoes'] : [] : [];
    if (typeof item !== 'string' || !allowed.includes(item)) throw new HttpError(422, 'invalid-avatar');
    avatar[key] = item;
  }
  for (const slot of slots) {
    const item = input[slot];
    if (item == null) {
      avatar[slot] = null;
    } else if (typeof item === 'string' && [slot + '-1', slot + '-2', slot + '-3'].includes(item)) {
      avatar[slot] = item;
    } else {
      throw new HttpError(422, 'invalid-avatar');
    }
  }
  return avatar;
}

function avatarObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(422, 'invalid-avatar');
  return value as Record<string, unknown>;
}

export function validatedRegistrationAvatar(value: unknown, { legacyPreview = false } = {}) {
  const input = avatarObject(value);
  const { base } = input;
  if (!isRegistrationBase(base)) throw new HttpError(422, 'invalid-avatar');
  const legacy = Object.fromEntries(Object.entries(input).filter(([key]) =>
    key !== 'base' && !Object.hasOwn(starterSlots, key)));
  if (!legacyPreview && Object.keys(legacy).length > 0) {
    throw new HttpError(422, 'invalid-avatar');
  }

  const avatar: Record<string, string | null> = { ...(legacyPreview ? validatedAvatar(legacy) : {}), base };
  for (const [key, slot] of Object.entries(starterSlots)) {
    const itemId = input[key];
    if (itemId == null) continue;
    if (typeof itemId !== 'string' || !registrationItems.some(item =>
      item.id === itemId && item.slot === slot && (legacyPreview || item.base === base))) {
      throw new HttpError(422, 'invalid-avatar');
    }
    avatar[key] = itemId;
  }
  return avatar;
}

export function validatedAvatarPatch(value: unknown) {
  const { base, ...other } = avatarObject(value);
  const patch = Object.fromEntries(Object.entries(validatedAvatar(other)).filter(([key]) => Object.hasOwn(other, key)));
  if (base !== undefined) {
    if (!isRegistrationBase(base)) throw new HttpError(422, 'invalid-avatar');
    patch.base = base;
  }

  return patch;
}

export async function patchAvatar(db: Database, userId: string, patch: Record<string, string | null>) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await readProfile(db, userId);
    if (!current) throw new HttpError(404, 'profile-not-found');
    const { data, error } = await db.from('profiles')
      .update({ avatar: { ...current.avatar, ...patch } }).eq('id', userId)
      .filter('avatar', 'eq', JSON.stringify(current.avatar)).select(profileFields).maybeSingle();
    checkDatabase(error);
    if (data) return { profile: data };
  }
  throw new HttpError(409, 'avatar-save-conflict');
}
