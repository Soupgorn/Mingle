'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Character, TopBar } from '../entry/visuals'
import { IcebreakerPanel } from '../icebreaker/panel'
import { Moderation } from './moderation'
import { api, browserClient, errorMessage, hasBackend, tabId } from '../../lib/client/supabase'
import { previewAvatar, readOutfit, sceneDetails, scenes, type Card, type Message, type Room } from '../../lib/client/model'

const demoCards: Card[] = [
  { id: '1', text: 'ช่วงนี้มีเพลงไหนฟังวนบ่อย ๆ ไหม' },
  { id: '2', text: 'ถ้าหยุดได้หนึ่งวัน อยากไปเที่ยวไหน' },
  { id: '3', text: 'เมนูโปรดที่อยากชวนทุกคนลองคืออะไร' },
  { id: '4', text: 'เรื่องเล็ก ๆ ที่ทำให้ยิ้มวันนี้คืออะไร' },
]
const demoRoom: Room = {
  id: 'preview', location: 'cafe', a_alias: 'คุณ', b_alias: 'นกฮูกสีม่วง',
  a_avatar: previewAvatar, b_avatar: { outfit: 'outfit-2', hat: 'hat-2' },
  a_left_at: null, b_left_at: null, a_exit_reason: null, b_exit_reason: null,
  a_afk: false, b_afk: false, a_last_seen: null, b_last_seen: null, icebreaker: null,
}

export function Chat({ roomId }: { roomId: string }) {
  const preview = !hasBackend && roomId === 'preview'
  const router = useRouter()
  const [room, setRoom] = useState<Room | null>(preview ? demoRoom : null)
  const [slot, setSlot] = useState<'a' | 'b'>('a')
  const [messages, setMessages] = useState<Message[]>(preview ? [{ id: 1, sender: 'b', text: 'หวัดดี! วันนี้เป็นยังไงบ้าง' }] : [])
  const [cards, setCards] = useState<Card[]>([])
  const [panel, setPanel] = useState(false)
  const [busyCards, setBusyCards] = useState(false)
  const [loadingCards, setLoadingCards] = useState(false)
  const [deckError, setDeckError] = useState('')
  const [retryDeckMode, setRetryDeckMode] = useState<'open' | 'more'>('open')
  const [typing, setTyping] = useState(false)
  const [offline, setOffline] = useState(false)
  const [ended, setEnded] = useState(false)
  const [endedOwn, setEndedOwn] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [reportStatus, setReportStatus] = useState('')
  const endOfLog = useRef<HTMLDivElement>(null)
  const cardSignature = useRef('')
  const sendTyping = useRef<() => void>(() => {})

  useEffect(() => { endOfLog.current?.scrollIntoView({ block: 'nearest' }) }, [messages])

  useEffect(() => {
    if (preview) {
      const scene = new URLSearchParams(window.location.search).get('scene')
      setRoom({ ...demoRoom, location: scenes.find(option => option.id === scene)?.id ?? 'cafe', a_avatar: readOutfit() })
      return
    }
    if (!hasBackend || !/^[0-9a-f-]{36}$/i.test(roomId)) {
      setError('ไม่พบห้องที่ต้องการเปิด')
      return
    }

    const client = browserClient()
    let active = true
    let clientSlot: 'a' | 'b' = 'a'
    let roomChannel: ReturnType<typeof client.channel> | undefined
    let heartbeat: number | undefined
    let typingTimeout: number | undefined
    let lastTyping = 0
    let peerWasOnline = false

    function updateRoom(value: Room) {
      if (!active) return
      setRoom(value)
      const nextCards = value.icebreaker ?? []
      const signature = JSON.stringify(nextCards)
      if (signature !== cardSignature.current) {
        cardSignature.current = signature
        setCards(nextCards)
      }
      const partner = clientSlot === 'a' ? 'b' : 'a'
      if (value[partner + '_left_at' as 'a_left_at' | 'b_left_at']) setEnded(true)
      if (value[clientSlot + '_left_at' as 'a_left_at' | 'b_left_at']) setEndedOwn(true)
      const lastSeen = partner === 'a' ? value.a_last_seen : value.b_last_seen
      if (!value.a_left_at && !value.b_left_at && lastSeen) {
        const missingFor = Date.now() - Date.parse(lastSeen)
        if (missingFor >= 20_000) setOffline(true)
        else if (!peerWasOnline) setOffline(false)
        if (missingFor >= 60_000) void api('room/expire-partner', { roomId }).catch(() => {})
      }
    }

    async function sync() {
      const [roomResult, messageResult] = await Promise.all([
        client.from('rooms').select('*').eq('id', roomId).maybeSingle(),
        client.from('messages').select('id,sender,text,kind').eq('room_id', roomId).order('id', { ascending: true }),
      ])
      if (!active) return
      if (roomResult.data) updateRoom(roomResult.data as Room)
      else if (!roomResult.error) setEnded(true)
      if (messageResult.data) setMessages(current => {
        const snapshot = messageResult.data as Message[]
        const seen = new Set(snapshot.map(message => message.id))
        return [...snapshot, ...current.filter(message => !seen.has(message.id))].sort((a, b) => a.id - b.id)
      })
    }

    async function connect() {
      const { data } = await client.auth.getUser()
      if (!active) return
      if (!data.user) {
        router.replace('/')
        return
      }
      const tab = tabId()
      await api('session', { tabId: tab })
      const { data: membership, error: membershipError } = await client.from('room_members').select('slot,left_at')
        .eq('room_id', roomId).eq('user_id', data.user.id).maybeSingle()
      if (!active) return
      if (membershipError || !membership) throw new Error('not-member')
      clientSlot = membership.slot
      setSlot(clientSlot)
      setEndedOwn(Boolean(membership.left_at))
      const partner = clientSlot === 'a' ? 'b' : 'a'
      roomChannel = client.channel('room:' + roomId, { config: { private: true, presence: { key: clientSlot } } })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: 'id=eq.' + roomId }, ({ new: row }) => updateRoom(row as Room))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'room_id=eq.' + roomId }, ({ new: row }) => {
          if (active) setMessages(current => current.some(message => message.id === row.id) ? current : [...current, row as Message])
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: 'user_id=eq.' + data.user.id }, ({ new: row }) => {
          if (row.tab_id !== tab) {
            setError('เปิด mingle ในอีกแท็บแล้ว')
            setEndedOwn(true)
            if (heartbeat) clearInterval(heartbeat)
            if (roomChannel) void client.removeChannel(roomChannel)
          }
        })
        .on('presence', { event: 'sync' }, () => {
          if (!roomChannel) return
          const online = Boolean(roomChannel.presenceState()[partner]?.length)
          if (online) peerWasOnline = true
          if (peerWasOnline) setOffline(!online)
        })
        .on('broadcast', { event: 'typing' }, event => {
          if (event.payload.slot !== partner) return
          clearTimeout(typingTimeout)
          setTyping(true)
          typingTimeout = window.setTimeout(() => setTyping(false), 3000)
        })
        .subscribe(status => {
          if (status !== 'SUBSCRIBED' || !roomChannel || !active) return
          void roomChannel.track({ slot: clientSlot })
          void sync()
        })
      sendTyping.current = () => {
        if (Date.now() - lastTyping < 2500) return
        lastTyping = Date.now()
        void roomChannel?.send({ type: 'broadcast', event: 'typing', payload: { slot: clientSlot } })
        void api('heartbeat', { roomId, typing: true }).catch(() => {})
      }
      if (!membership.left_at) {
        void api('heartbeat', { roomId }).catch(() => {})
        heartbeat = window.setInterval(() => {
          void api('heartbeat', { roomId }).catch(() => {})
          void sync()
        }, 10_000)
      }
      await sync()
    }

    void connect().catch(problem => { if (active) setError(errorMessage(problem)) })
    return () => {
      active = false
      clearTimeout(typingTimeout)
      clearInterval(heartbeat)
      sendTyping.current = () => {}
      if (roomChannel) void client.removeChannel(roomChannel)
    }
  }, [preview, roomId, router])

  async function send() {
    const value = text.trim()
    if (!value || sending || ended || endedOwn) return
    setSending(true)
    setError('')
    try {
      if (preview) setMessages(current => [...current, { id: Date.now(), sender: slot, text: value }])
      else await api('messages', { roomId, text: value })
      setText(current => current.trim() === value ? '' : current)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setSending(false) }
  }

  async function draw(mode: 'open' | 'more' = 'open') {
    setPanel(true)
    if (mode === 'open' && cards.length) return
    if (busyCards) return
    setRetryDeckMode(mode)
    setBusyCards(true)
    setLoadingCards(true)
    setDeckError('')
    try {
      const result = preview ? { cards: demoCards } : await api<{ cards: Card[] }>('icebreaker', { roomId, mode })
      setCards(result.cards)
    } catch (problem) { setDeckError(errorMessage(problem)) }
    finally { setBusyCards(false); setLoadingCards(false) }
  }

  async function choose(card: Card) {
    if (card.source === 'more') {
      await draw('more')
      return
    }
    setBusyCards(true)
    setDeckError('')
    try {
      if (preview) setMessages(current => [...current, { id: Date.now(), sender: slot, text: card.text, kind: 'deck' }])
      else await api('icebreaker/send', { roomId, cardId: card.id })
      setCards([])
      setPanel(false)
    } catch (problem) { setDeckError(errorMessage(problem)) }
    finally { setBusyCards(false) }
  }

  async function leave(block = false, again = false) {
    try {
      if (!preview) await api(block ? 'block' : 'room/leave', { roomId })
      router.replace(again && !preview ? '/lobby?again=1' : '/lobby')
      return true
    } catch (problem) {
      setError(errorMessage(problem))
      return false
    }
  }

  async function report(reason: string, detail: string) {
    try {
      await api('report', { roomId, reason, detail })
      setReportStatus('ส่งรายงานแล้ว')
      return true
    } catch { return false }
  }

  if (!room) return <><TopBar /><main className="shell paper standalone">
    <h1>{error || ended ? 'เปิดห้องแชตไม่ได้' : 'กำลังเปิดห้องแชต…'}</h1>
    {error && <p role="alert">{error}</p>}
    {(error || ended) && <Link href="/lobby">กลับห้องรับรอง</Link>}
  </main></>

  const partner = slot === 'a' ? 'b' : 'a'
  const mine = slot === 'a' ? room.a_alias : room.b_alias
  const other = slot === 'a' ? room.b_alias : room.a_alias
  const blocked = ended || endedOwn
  const afk = slot === 'a' ? room.b_afk : room.a_afk
  const ownAfk = slot === 'a' ? room.a_afk : room.b_afk
  const peerReason = slot === 'a' ? room.b_exit_reason : room.a_exit_reason
  const ownReason = slot === 'a' ? room.a_exit_reason : room.b_exit_reason
  const stageScene = sceneDetails(room.location)
  const mineAvatar = slot === 'a' ? room.a_avatar : room.b_avatar
  const otherAvatar = slot === 'a' ? room.b_avatar : room.a_avatar

  return <><TopBar /><main className={'shell chat-layout' + (panel ? ' has-cards' : '')}>
    <section className={'stage chat-stage scene-' + room.location}>
      <span className="scene-label">{stageScene?.icon} {stageScene?.name}</span>
      <div className="stage-decoration" aria-hidden="true">{stageScene?.icon}</div>
      <div className="duo">
        <Character small name={mine} avatar={mineAvatar} />
        <Character small name={other + (afk && !ended ? ' · พักอยู่' : '')} avatar={otherAvatar} />
      </div>
    </section>
    <section className="paper conversation">
      <header className="chat-title"><h1>พูดคุย</h1><button className="icebreaker-trigger" type="button" disabled={blocked} aria-expanded={panel} aria-controls="icebreaker-deck" onClick={() => {
        if (panel) setPanel(false)
        else if (cards.length) setPanel(true)
        else void draw()
      }}>✦ การ์ดคำถาม</button></header>
      <p className="visually-hidden" role="status" aria-live="polite">{loadingCards ? 'กำลังเตรียมการ์ดคำถาม AI 2 ใบ…' : ''}</p>
      <p className="privacy-note">{preview ? 'โหมดตัวอย่าง · ไม่มีคู่สนทนาจริง' : 'อย่าแชร์เบอร์โทรหรือข้อมูลส่วนตัวในแชต'}</p>
      <div className="chat-status" role="status">
        {endedOwn ? ownReason === 'afk' ? 'คุณออกจากห้องเนื่องจากไม่มีกิจกรรม' : 'คุณออกจากห้องแล้ว'
          : ended ? peerReason === 'afk' ? other + ' ออกจากห้องเพราะไม่มีกิจกรรม' : 'อีกฝ่ายออกจากห้องแล้ว'
          : offline ? 'คู่สนทนาหลุดจากการเชื่อมต่อ กำลังรอให้กลับมา' : typing ? other + ' กำลังพิมพ์…' : reportStatus}
        {ownAfk && !blocked && <p>พิมพ์หรือส่งข้อความเพื่อให้ห้องยังเปิดอยู่</p>}
      </div>
      <div className="message-log" role="log" aria-label="ประวัติในห้องสนทนา" tabIndex={0}>
        {messages.map(message => {
          const own = message.sender === slot
          const bubble = (own ? mineAvatar : otherAvatar)?.bubble?.slice(-1)
          return <div className={'message ' + (own ? 'mine' : 'other') + (message.kind === 'deck' ? ' deck-message' : '') + (bubble ? ' bubble-' + bubble : '')} key={message.id}>
            <small>{message.sender === partner ? other : 'คุณ'}</small>
            <p>{message.kind === 'deck' && <span className="deck-label">✦ การ์ดคำถาม</span>}{message.text}</p>
          </div>
        })}
        <div ref={endOfLog} />
      </div>
      <IcebreakerPanel open={panel && !blocked} cards={cards} busy={busyCards} loading={loadingCards} error={deckError} onRetry={() => void draw(retryDeckMode)} onClose={() => setPanel(false)} onChoose={card => void choose(card)} />
      {error && <p role="alert" className="error">{error}</p>}
      <form className="compose" onSubmit={event => { event.preventDefault(); void send() }}>
        <input value={text} maxLength={500} aria-label="ข้อความ" placeholder="พิมพ์ข้อความ…" disabled={blocked}
          onChange={event => { setText(event.target.value); if (event.target.value.trim()) sendTyping.current() }}
          onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} />
        <button className="primary" disabled={!text.trim() || sending || blocked}>ส่ง</button>
      </form>
      <footer className="chat-actions">
        <button type="button" onClick={() => { if (endedOwn) router.replace('/lobby'); else void leave() }}>{blocked ? 'กลับห้องรับรอง' : 'ออกจากห้อง'}</button>
        {!preview && !endedOwn && <button type="button" onClick={() => void leave(false, true)}>{ended ? 'หาคนใหม่' : 'ข้ามและหาคนใหม่'}</button>}
        {!preview && !endedOwn && <Moderation onBlock={() => leave(true)} onReport={report} />}
      </footer>
    </section>
  </main></>
}
