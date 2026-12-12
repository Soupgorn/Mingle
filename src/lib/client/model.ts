export const scenes = [
  { id: 'cafe', name: 'คาเฟ่', note: 'คุยสนุก', icon: '☕' },
  { id: 'garden', name: 'สวน', note: 'คุยทั่วไป', icon: '🌳' },
  { id: 'football', name: 'สนามบอล', note: 'ไร้สาระ', icon: '⚽' },
  { id: 'sea', name: 'ทะเล', note: 'หนักใจ', icon: '🌊' },
] as const

export const legacyScenes = [
  { id: 'beach', name: 'ชายหาด', note: 'ผ่อนคลาย', icon: '🏝️' },
  { id: 'library', name: 'ห้องสมุด', note: 'เงียบสงบ', icon: '📚' },
  { id: 'rooftop', name: 'ดาดฟ้า', note: 'ชมแสงเมือง', icon: '🌙' },
] as const

export function sceneDetails(location: string) {
  return scenes.find(scene => scene.id === location) ??
    legacyScenes.find(scene => scene.id === location) ??
    { id: location, name: 'ห้องพูดคุย', note: 'คุยสบาย ๆ', icon: '💬' }
}

export const interests = [
  ['music', 'เพลง'], ['movies', 'หนังและซีรีส์'], ['games', 'เกม'], ['sports', 'กีฬา'],
  ['food', 'อาหาร'], ['travel', 'ท่องเที่ยว'], ['tech', 'เทคโนโลยี'], ['art', 'ศิลปะและการ์ตูน'],
]

export type Avatar = Record<string, string | null | undefined>
export type Profile = { id: string; alias: string; avatar: Avatar | null; age_confirmed_at: string | null; safety_ack_at?: string | null; ai_enabled: boolean }
export type Card = { id: string; text: string; source?: 'mock' | 'ai' | 'more'; category?: 'chill' | 'get-to-know' | 'deep-talk' }
export type Message = { id: number; sender: 'a' | 'b'; text: string; kind?: string; created_at?: string }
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
