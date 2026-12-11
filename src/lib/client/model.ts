export const scenes = [
  { id: 'cafe', name: 'คาเฟ่', note: 'คุยสบาย ๆ', icon: '☕' },
  { id: 'beach', name: 'ชายหาด', note: 'ผ่อนคลาย', icon: '🏝️' },
  { id: 'library', name: 'ห้องสมุด', note: 'เงียบสงบ', icon: '📚' },
  { id: 'rooftop', name: 'ดาดฟ้า', note: 'ชมแสงเมือง', icon: '🌙' },
] as const

export const interests = [
  ['music', 'เพลง'], ['movies', 'หนังและซีรีส์'], ['games', 'เกม'], ['sports', 'กีฬา'],
  ['food', 'อาหาร'], ['travel', 'ท่องเที่ยว'], ['tech', 'เทคโนโลยี'], ['art', 'ศิลปะและการ์ตูน'],
]

export type Avatar = Record<string, string>
export type Profile = { id: string; alias: string; avatar: Avatar | null; age_confirmed_at: string | null; ai_enabled: boolean }
export type Card = { id: string; text: string; source?: 'mock' | 'ai' | 'more' }
export type Message = { id: number; sender: 'a' | 'b'; text: string; kind?: string }
export type Room = {
  id: string
  location: string
  a_alias: string
  b_alias: string
  a_avatar: Avatar | null
  b_avatar: Avatar | null
  a_left_at: string | null
  b_left_at: string | null
  a_exit_reason: string | null
  b_exit_reason: string | null
  a_afk: boolean
  b_afk: boolean
  a_last_seen: string | null
  b_last_seen: string | null
  icebreaker: Card[] | null
}

export const previewAvatar = { hat: 'hat-1', outfit: 'outfit-1' }
export function readOutfit(): Avatar {
  try {
    return JSON.parse(localStorage.getItem('mingle-outfit') ?? 'null') ?? previewAvatar
  } catch {
    return previewAvatar
  }
}
