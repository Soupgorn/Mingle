import { route } from '@/lib/server/request';

const packs = [
  { id: 'pack-100', coins: 100, amountThb: 35 },
  { id: 'pack-330', coins: 330, amountThb: 99 },
  { id: 'pack-700', coins: 700, amountThb: 199 },
];

export const GET = route(async () => ({ packs }));
