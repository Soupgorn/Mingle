import { createBrowserClient } from '@supabase/ssr'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
export const hasBackend = Boolean(url && key)

export function browserClient() {
  if (!url || !key) throw new Error('ยังไม่ได้ตั้งค่า Supabase')
  return createBrowserClient(url, key, { auth: { detectSessionInUrl: false } })
}

export function tabId() {
  const previous = sessionStorage.getItem('mingle-tab')
  if (previous) return previous
  const id = crypto.randomUUID()
  sessionStorage.setItem('mingle-tab', id)
  return id
}

export async function api<T = void>(path: string, data?: object): Promise<T> {
  const headers = new Headers()
  if (data !== undefined) headers.set('content-type', 'application/json')
  if (path !== 'profile/init' && path !== 'session') {
    headers.set('X-Mingle-Tab', tabId())
  }
  const response = await fetch('/api/' + path, {
    headers,
    method: data === undefined ? 'GET' : 'POST',
    body: data === undefined ? undefined : JSON.stringify(data),
  })
  const value = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(value.error ?? 'request-failed')
  return value as T
}

export function errorMessage(error: unknown) {
  const code = error instanceof Error ? error.message : ''
  const messages: Record<string, string> = {
    unauthorized: 'กรุณาเข้าสู่ระบบอีกครั้ง',
    banned: 'บัญชีนี้ไม่สามารถเข้าร่วมการสนทนาได้',
    'rate-limited': 'ส่งข้อความเร็วเกินไป ลองใหม่อีกครั้ง',
    'blocked-text': 'ข้อความนี้มีข้อมูลส่วนตัว ลิงก์ หรือข้อความซ้ำ',
    'peer-left': 'คู่สนทนาออกจากห้องแล้ว',
    'not-member': 'คุณไม่สามารถเข้าถึงห้องนี้ได้',
    'icebreaker-cooldown': 'เพิ่งขอการ์ดไป โปรดรอสักครู่',
    'insufficient-coins': 'เหรียญไม่พอ กรุณาเติมเหรียญก่อนแลกไอเทม',
    'quest-not-ready': 'เควสยังไม่สำเร็จ ต้องส่งข้อความปกติให้ครบทั้งสองคนก่อน',
    'quest-already-claimed': 'รับรางวัลเควสวันนี้แล้ว',
  }
  return messages[code] ?? 'ทำรายการไม่สำเร็จ ลองอีกครั้ง'
}
