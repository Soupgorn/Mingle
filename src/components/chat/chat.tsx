'use client'

import Link from 'next/link'
import { LoadingScreen } from '../loading-screen'
import { sharedIcebreakerQuestions } from '../../lib/icebreaker-presets'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Character, TopBar } from '../entry/visuals'
import { LeaveDialog } from './leave-dialog'
import { Moderation } from './moderation'
import { api, browserClient, errorMessage, hasBackend, tabId } from '../../lib/client/supabase'
import { previewAvatar, readOutfit, sceneDetails, scenes, type Card, type Message, type Room } from '../../lib/client/model'

const demoCards: Card[] = [
  { id: '1', text: 'ช่วงนี้มีเพลงไหนฟังวนบ่อย ๆ ไหม', category: 'chill' },
  { id: '2', text: 'ถ้าหยุดได้หนึ่งวัน อยากไปเที่ยวไหน', category: 'get-to-know' },
  { id: '3', text: 'เมนูโปรดที่อยากชวนทุกคนลองคืออะไร', category: 'chill' },
  { id: '4', text: 'เรื่องเล็ก ๆ ที่ทำให้ยิ้มวันนี้คืออะไร', category: 'deep-talk' },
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
  const [messages, setMessages] = useState<Message[]>(preview ? [{ id: 1, sender: 'b', text: 'หวัดดี! วันนี้เป็นยังไงบ้าง', created_at: new Date().toISOString() }] : [])
  const [cards, setCards] = useState<Card[]>([])
  const [panel, setPanel] = useState(false)
  const [selectedCard, setSelectedCard] = useState<Card | null>(null)
  const [category, setCategory] = useState<'all' | 'chill' | 'get-to-know' | 'deep-talk'>('all')
  const [safetyOpen, setSafetyOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [balance, setBalance] = useState<number | null>(preview ? 1250 : null)
  const [loadingCards, setLoadingCards] = useState(false)
  const [busyCards, setBusyCards] = useState(false)
  const [typing, setTyping] = useState(false)
  const [offline, setOffline] = useState(false)
  const [ended, setEnded] = useState(false)
  const [endedOwn, setEndedOwn] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [reportStatus, setReportStatus] = useState('')
  const endOfLog = useRef<HTMLDivElement>(null)
  const messageLog = useRef<HTMLDivElement>(null)
  const scrollPinned = useRef(true)
  const cardSignature = useRef('')
  const sendTyping = useRef<() => void>(() => {})

  useEffect(() => { if (scrollPinned.current) endOfLog.current?.scrollIntoView({ block: 'nearest' }) }, [messages])

  const safetyKey = useRef<string | null>(null)
  const roomReady = Boolean(room)

  useEffect(() => {
    if (preview || !roomReady) return
    const client = browserClient()
    let active = true

    async function checkSafety() {
      const { data } = await client.auth.getUser()
      if (!active || !data.user) return
      const key = `mingle-safety-ack:${data.user.id}`
      safetyKey.current = key
      try {
        if (localStorage.getItem(key)) return
      } catch {}
      const { data: profile } = await client.from('profiles').select('safety_ack_at').eq('id', data.user.id).maybeSingle()
      if (active && !profile?.safety_ack_at) setSafetyOpen(true)
    }

    void checkSafety().catch(() => { if (active) setSafetyOpen(true) })
    return () => { active = false; safetyKey.current = null }
  }, [preview, roomReady, roomId])

  useEffect(() => {
    if (!hasBackend) return
    void api<{ balance: number }>('shop').then(value => setBalance(value.balance)).catch(() => {})
  }, [])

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
        setSelectedCard(null)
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
        client.from('messages').select('id,sender,text,kind,created_at').eq('room_id', roomId).order('id', { ascending: true }),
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
      if (preview) setMessages(current => [...current, { id: Date.now(), sender: slot, text: value, created_at: new Date().toISOString() }])
      else await api('messages', { roomId, text: value })
      setText(current => current.trim() === value ? '' : current)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setSending(false) }
  }

  async function draw(mode: 'open' | 'more' = 'open') {
    setPanel(true)
    if (mode === 'open' && cards.length) return
    if (busyCards) return
    setLoadingCards(!preview)
    setBusyCards(true)
    setError('')
    try {
      const result = preview ? { cards: demoCards } : await api<{ cards: Card[] }>('icebreaker', { roomId, mode })
      setCards(result.cards)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setLoadingCards(false); setBusyCards(false) }
  }

  async function choose(card: Card) {
    if (card.source === 'more') {
      await draw('more')
      return
    }
    setBusyCards(true)
    setError('')
    try {
      if (preview) setMessages(current => [...current, { id: Date.now(), sender: slot, text: card.text, kind: 'deck', created_at: new Date().toISOString() }])
      else await api('icebreaker/send', { roomId, cardId: card.id })
      setCards([])
      setSelectedCard(null)
      setPanel(false)
    } catch (problem) { setError(errorMessage(problem)) }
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

  function acknowledgeSafety() {
    const key = safetyKey.current
    try {
      if (key) localStorage.setItem(key, new Date().toISOString())
    } catch {}
    setSafetyOpen(false)
    void api('profile/safety', {}).catch(() => {
      // The notice was acknowledged in this browser. Account sync is best effort.
    })
  }

  function randomCard() {
    if (!cards.length) { void draw(); return }
    const pool = cards.filter(card => card.source !== 'more')
    if (pool.length) setSelectedCard(pool[Math.floor(Math.random() * pool.length)])
  }

  function cardCategory(card: Card, index: number) {
    if (card.category) return card.category
    if (/เพลง|หนัง|ซีรีส์|เกม|กีฬา|อาหาร|เมนู|เที่ยว|ท่องเที่ยว/i.test(card.text)) return 'chill'
    if (/รู้สึก|ความฝัน|ภูมิใจ|กลัว|อยากเปลี่ยน|ความทรงจำ/i.test(card.text)) return 'deep-talk'
    return index % 2 ? 'get-to-know' : 'chill'
  }

  if (!room && !error && !ended) return <LoadingScreen label="กำลังเปิดห้องแชต…" />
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
  const pendingPresets: Card[] = sharedIcebreakerQuestions.slice(0, 2).map((text, index) => ({
    id: 'preset-preview-' + index, text, source: 'mock',
  }))
  const visibleCards = (loadingCards ? pendingPresets : cards).map((card, index) => ({ card, index })).filter(({ card, index }) => card.source !== 'more' && (loadingCards || category === 'all' || cardCategory(card, index) === category))
  const lastSystemTime = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })

  return <div className="chat-flow-page"><TopBar variant="chat" balance={balance} balanceLoading={hasBackend && balance == null} balanceError={false} />
    <main className={'chat-flow-stage room-stage ' + (panel ? 'is-question-mode' : '')}>
      <section className={'room-scene scene-' + room.location} aria-label={`ห้อง${stageScene?.name ?? 'สนทนา'}`}>
        <div className="room-info-card"><strong>{stageScene?.name ?? 'คาเฟ่'}</strong><span>{stageScene?.note ?? 'อยากรู้จัก'}</span></div>
        <div className="room-options"><span>คุยทั่วไป</span><span>♟ ♟<br />คุย 2 คน</span></div>
        <button type="button" className="room-leave" disabled={endedOwn} onClick={() => { if (endedOwn) router.replace('/lobby'); else if (ended) void leave(); else setLeaving(true) }}>{blocked ? 'กลับห้องรับรอง' : 'ขอตัวก่อนนะ'} <span aria-hidden="true">↗</span></button>
        <div className="room-characters">
          <div className={'room-person room-partner ' + (otherAvatar?.base === 'female' ? 'avatar-female' : 'avatar-male')}><Character name={other} avatar={otherAvatar} /><span className="room-name-tag">{other}{afk && !ended ? ' · 💤' : ''}</span><span className="room-reaction">👋 สวัสดี!</span></div>
          <div className={'room-person room-mine ' + (mineAvatar?.base === 'female' ? 'avatar-female' : 'avatar-male')}><Character name={mine + ' (เรา)'} avatar={mineAvatar} /><span className="room-name-tag">{mine} (เรา)</span></div>
          <img className="cup-phone-art" src="/assets/chat/cup-phone.png" alt="แก้วกระดาษเชื่อมถึงกันด้วยเชือก" />
        </div>
        <div className="room-reactions" aria-label="ส่งปฏิกิริยา">{['👋', '♥', '👍', '🤔'].map(emoji => <button key={emoji} type="button" onClick={() => setText(value => value ? value + ' ' + emoji : emoji)} aria-label={'เลือกปฏิกิริยา ' + emoji}>{emoji}</button>)}</div>
      </section>

      <section className="chat-panel" aria-label={panel ? 'เลือกการ์ดคำถาม' : 'ห้องสนทนา'}>
        <div className="chat-panel-conversation" hidden={panel}>
          <header className="chat-panel-header"><div className="chat-panel-heading"><h1>ช่องพูดคุย</h1><img src="/assets/chat/mascot-host.png" alt="" /></div>
            <div className="chat-panel-tools"><span className={'online-pill' + (offline ? ' is-offline' : '')}><i />{offline ? 'กำลังเชื่อมต่อ' : 'ออนไลน์'}</span>
              <button className="chat-question-button" type="button" disabled={blocked || busyCards} onClick={() => void draw()}>✦ การ์ดคำถาม</button>
              {!preview && <Moderation onBlock={() => leave(true)} onReport={report}>{actions => <details className="chat-more-menu"><summary aria-label="ตัวเลือกเพิ่มเติม">•••</summary><div className="chat-more-list"><button type="button" onClick={() => void leave(false, true)}>{ended ? 'หาคนคุยใหม่' : 'ข้ามและหาคนใหม่'}</button><button type="button" onClick={actions.report}>รายงาน</button><button type="button" onClick={actions.block}>บล็อก</button></div></details>}</Moderation>}
            </div>
          </header>
          <div className="chat-divider" />
          <div className="chat-online-info" role="status">
            {endedOwn ? ownReason === 'afk' ? 'คุณออกจากห้องเนื่องจากไม่มีกิจกรรม' : 'คุณออกจากห้องแล้ว'
              : ended ? peerReason === 'afk' ? other + ' ออกจากห้องเพราะไม่มีกิจกรรม' : 'อีกฝ่ายออกจากห้องแล้ว'
              : offline ? 'คู่สนทนาหลุดจากการเชื่อมต่อ · กำลังรอให้กลับมา' : typing ? other + ' กำลังพิมพ์อยู่…' : reportStatus}
            {ownAfk && !blocked && <span>พิมพ์หรือส่งข้อความเพื่อให้ห้องยังเปิดอยู่</span>}
          </div>
          <div ref={messageLog} className="chat-message-log" role="log" aria-label="ประวัติในห้องสนทนา" tabIndex={0} onScroll={event => {
            const element = event.currentTarget
            scrollPinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 42
          }}>
            <div className="chat-system-pill">เข้ามาคุยกับ{other}ใน{stageScene?.name ?? 'คาเฟ่'}แล้ว · {lastSystemTime}</div>
            {messages.map((message, index) => {
              const own = message.sender === slot
              const next = messages[index + 1]
              const showMeta = !next || next.sender !== message.sender
              const avatar = own ? mineAvatar : otherAvatar
              return <div className={'chat-message-row ' + (own ? 'mine' : 'other') + (message.kind === 'deck' ? ' deck-message' : '')} key={message.id}>
                {!own && <div className="chat-thumb-wrap">{showMeta && <Character small name="" avatar={avatar} />}</div>}
                {message.kind === 'deck' ? <article className="chat-question-ticket"><img src="/assets/chat/ticket-selected.svg" alt="" /><span className="chat-ticket-mascot"><img src="/assets/chat/mascot-host.png" alt="" /></span><div><small>mingle ชวนคุย:</small><p>{message.text}</p></div></article> : <div className="chat-bubble-wrap">
                  <p className="chat-message-bubble">{message.text}</p>{showMeta && <small>{own ? 'คุณ' : other} · {new Date(message.created_at ?? Date.now()).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}</small>}
                </div>}
                {own && <div className="chat-thumb-wrap">{showMeta && <Character small name="" avatar={avatar} />}</div>}
              </div>
            })}
            <div ref={endOfLog} />
          </div>
          {ended && <div className="chat-ended-banner"><span>{other} ออกจากห้องแล้ว · ประวัติการสนทนายังอยู่ที่นี่</span>{!preview && !endedOwn && <button type="button" onClick={() => void leave(false, true)}>หาคู่คุยใหม่</button>}</div>}
          {error && <p role="alert" className="chat-error">{error}</p>}
          <form className="chat-composer" onSubmit={event => { event.preventDefault(); void send() }}>
            <input value={text} maxLength={500} aria-label="ข้อความ" placeholder="ไม่ต้องคิดมาก พิมพ์ได้เลย" disabled={blocked}
              onChange={event => { setText(event.target.value); if (event.target.value.trim()) sendTyping.current() }}
              onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} />
            <button className="chat-send" aria-label="ส่งข้อความ" disabled={!text.trim() || sending || blocked}>➤</button><button className="chat-emoji" type="button" aria-label="ใส่อีโมจิ" onClick={() => setText(value => value + ' 🙂')}>☺</button>
          </form>
          <p className="chat-safety-hint"><span>!</span> ระมัดระวังเรื่องการบอกชื่อจริง ที่อยู่ เบอร์ หรือโซเชียลในนี้นะ</p>
        </div>
        <div className="chat-panel-questions" hidden={!panel}>
          <header className="question-panel-header"><h2>การ์ดคำถาม</h2><button type="button" onClick={() => setPanel(false)}>‹ กลับไปแชท</button></header>
          <p className="question-panel-intro">เลือกการ์ดไปชวนคุยได้เลย ทุกคนในห้องเห็นการ์ดที่ส่ง</p>
          <div className="question-tabs" role="tablist" aria-label="หมวดการ์ดคำถาม">{[['all','ทั้งหมด'],['chill','ชิว ๆ'],['get-to-know','รู้จักกันมากขึ้น'],['deep-talk','Deep Talk']].map(([id,label]) => <button type="button" role="tab" aria-selected={category === id} className={category === id ? 'active' : ''} key={id} onClick={() => setCategory(id as typeof category)}>{label}</button>)}</div>
          <p className="visually-hidden" role="status">{loadingCards ? 'กำลังเตรียมการ์ดคำถามเพิ่ม 2 ใบ' : ''}</p>
          <ul className="question-ticket-list" aria-busy={loadingCards}>{visibleCards.slice(0, 4).map(({ card }) => <li key={card.id}><button className={selectedCard?.id === card.id ? 'selected' : ''} type="button" disabled={busyCards} onClick={() => setSelectedCard(card)}><img src={selectedCard?.id === card.id ? '/assets/chat/ticket-selected.svg' : '/assets/chat/ticket-default.svg'} alt="" /><span className="ticket-question-mark">?</span><span>{card.text}</span></button></li>)}{loadingCards && [0, 1].map(slot => <li key={slot} className="question-card-skeleton" aria-hidden="true" />)}</ul>
          {cards.some(card => card.source === 'more') && <button type="button" disabled={busyCards || blocked} onClick={() => void draw('more')}>ดูหัวข้อเพิ่ม</button>}
          <div className="question-hint"><img src="/assets/chat/mascot.svg" alt="หยิบการ์ดสักใบ ไปชวนคุยกันนะ!" /></div>
          <div className="question-actions"><button className="chat-button-secondary" type="button" disabled={busyCards || blocked} onClick={randomCard}>สุ่มการ์ด</button><button className="chat-button-primary" type="button" disabled={!selectedCard || busyCards || blocked} onClick={() => selectedCard && void choose(selectedCard)}>ส่งการ์ดนี้เลย</button></div>
          {error && <p className="chat-error" role="alert">{error}</p>}
        </div>
      </section>
    </main>
    {leaving && <LeaveDialog detail={`${other}จะรู้ว่าออกไปแล้ว ข้อความในห้องนี้จะไม่ถูกเก็บไว้`} onLeave={() => leave()} onClose={() => setLeaving(false)} />}
    {safetyOpen && <SafetyDialog alias={mine} avatar={mineAvatar} onAccept={() => void acknowledgeSafety()} onClose={() => { void leave() }} />}
  </div>
}

function SafetyDialog({ alias, avatar, onAccept, onClose }: { alias: string; avatar: Room['a_avatar']; onAccept: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const accept = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (!element.open) element.showModal()
    accept.current?.focus()
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !element) return
      const focusable = Array.from(element.querySelectorAll<HTMLElement>('button:not(:disabled)'))
      if (!focusable.length) return
      if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1)?.focus() }
      else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0].focus() }
    }
    element.addEventListener('keydown', trap)
    return () => element.removeEventListener('keydown', trap)
  }, [])
  return <dialog ref={dialog} className="safety-dialog" aria-labelledby="safety-title" onCancel={event => { event.preventDefault(); onClose() }}>
    <img className="safety-awning" src="/assets/chat/awning.svg" alt="" /><span className="safety-logo">mingle<i /></span>
    <button type="button" className="safety-close" aria-label="ออกจากห้อง" onClick={onClose}><img src="/assets/chat/safety-close.svg" alt="" /></button>
    <div className="safety-avatar"><Character lobby name={alias} avatar={avatar} /></div><img className="safety-shadow" src="/assets/chat/safety-shadow.svg" alt="" />
    <div className="safety-content"><h2 id="safety-title">สนามเด็กเล่นของเรามีไว้ให้ทุกคน<br />ได้พบเพื่อนใหม่และสร้างประสบการณ์ดี ๆ ร่วมกัน</h2><div className="safety-info"><img className="safety-shield" src="/assets/chat/safety-shield.svg" alt="" /><p>เพื่อความปลอดภัย ขอให้หลีกเลี่ยงการนัดพบ<br />นอก Mingle และไม่เปิดเผยข้อมูลส่วนตัว<br />เช่น ที่อยู่ เบอร์โทรศัพท์<br />หรือพิกัดที่พักอาศัย</p></div><button ref={accept} className="safety-accept" type="button" onClick={onAccept}>เข้าใจแล้ว ›</button></div>
    <img className="safety-floor" src="/assets/chat/floor.svg" alt="" />
  </dialog>
}
