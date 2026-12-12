'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Avatar } from '../../lib/client/model'
import { api, browserClient, errorMessage, hasBackend } from '../../lib/client/supabase'
import { Character, TopBar } from '../entry/visuals'

type Member = { id: string; alias: string; avatar: Avatar | null; active: boolean }
type Message = { id: string | number; userId: string; text: string; createdAt: string; kind?: 'text' | 'icebreaker' }
type Room = { status: 'active' | 'ended' | 'left'; members: Member[]; messages: Message[]; selfId: string }
type Quest = { ownProgress: boolean; ownTarget: number; completedMembers: number; totalMembers: number; canClaim: boolean; claimed: boolean; reward: number }
type IcebreakerCard = { id: string; text: string; source: string }
type Moderation = { member: Member; action: 'block' | 'report' }
const reasons = [
  ['abusive', 'คุกคามหรือใช้ถ้อยคำไม่เหมาะสม'],
  ['sexual', 'เนื้อหาทางเพศ'],
  ['spam', 'สแปม'],
  ['underage', 'อายุไม่ถึงเกณฑ์'],
  ['other', 'อื่น ๆ'],
]

export function GroupChat({ roomId }: { roomId: string }) {
  const router = useRouter()
  const [room, setRoom] = useState<Room | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [connectionError, setConnectionError] = useState('')
  const [notice, setNotice] = useState('')
  const [quest, setQuest] = useState<Quest | null>(null)
  const [cards, setCards] = useState<IcebreakerCard[]>([])
  const [refreshingCards, setRefreshingCards] = useState(false)
  const [cardsOpen, setCardsOpen] = useState(false)
  const [cardsError, setCardsError] = useState('')
  const [claimingQuest, setClaimingQuest] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [moderation, setModeration] = useState<Moderation | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const log = useRef<HTMLOListElement>(null)
  const stayAtEnd = useRef(true)
  const lastMessage = room?.messages.at(-1)?.id

  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const nextQuest = await api<Quest>('group/quest?roomId=' + encodeURIComponent(roomId))
        if (active) setQuest(nextQuest)
      } catch (problem) { if (active) setError(errorMessage(problem)) }
      finally { if (active) timer = setTimeout(load, 10000) }
    }
    void load()
    return () => { active = false; clearTimeout(timer) }
  }, [roomId])

  useEffect(() => {
    let active = true
    let pending = false
    let ended = false
    let timer: ReturnType<typeof setTimeout>
    let cursor: string | number | undefined
    let heartbeatAt = 0
    async function poll() {
      if (!active || pending || ended) return
      pending = true
      clearTimeout(timer)
      try {
        const query = new URLSearchParams({ roomId })
        if (cursor != null) query.set('after', String(cursor))
        const current = await api<Room>('group/room?' + query)
        if (!active) return
        cursor = current.messages.at(-1)?.id ?? cursor
        setRoom(previous => ({
          ...current,
          messages: previous ? [...previous.messages, ...current.messages] : current.messages,
        }))
        setConnectionError('')
        if (current.status !== 'active') {
          ended = true
          return
        }
        if (Date.now() - heartbeatAt >= 10_000) {
          await api('group/room', { roomId, action: 'heartbeat' })
          heartbeatAt = Date.now()
        }
      } catch (problem) {
        if (active) setConnectionError(errorMessage(problem))
        if (problem instanceof Error && ['not-member', 'unauthorized', 'stale-tab', 'invalid-room-id'].includes(problem.message)) ended = true
      } finally {
        pending = false
        if (active && !ended) timer = setTimeout(poll, 2000)
      }
    }
    const client = hasBackend ? browserClient() : null
    const channel = client?.channel('group-room:' + roomId, { config: { private: true } })
      .on('broadcast', { event: 'changed' }, () => void poll())
      .subscribe()
    void poll()
    return () => {
      active = false
      clearTimeout(timer)
      if (client && channel) void client.removeChannel(channel)
    }
  }, [roomId])

  useEffect(() => {
    if (log.current && stayAtEnd.current) log.current.scrollTop = log.current.scrollHeight
  }, [lastMessage])

  useEffect(() => {
    if (moderation && !dialog.current?.open) dialog.current?.showModal()
  }, [moderation])

  async function act(action: 'send' | 'leave' | 'block' | 'report', details = {}) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api('group/room', { roomId, action, ...details })
      if (action === 'leave' || action === 'block') router.replace('/lobby')
      if (action === 'send') setText('')
      if (action === 'report') setNotice('ส่งรายงานแล้ว')
      if (action === 'report' || action === 'block') dialog.current?.close()
    } catch (problem) {
      setError(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  async function claimQuest() {
    setClaimingQuest(true); setError(''); setNotice('')
    try {
      const result = await api<{ claim: { balance: number; reward: number } }>('group/quest', { roomId })
      setBalance(result.claim.balance)
      const updated = await api<Quest>('group/quest?roomId=' + encodeURIComponent(roomId))
      setQuest(updated)
      setNotice(`รับ ${result.claim.reward} เหรียญแล้ว · ยอดคงเหลือ ${result.claim.balance.toLocaleString('th-TH')} เหรียญ`)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setClaimingQuest(false) }
  }

  async function refreshCards() {
    setCardsOpen(true)
    if (refreshingCards) return
    setRefreshingCards(true); setCardsError('')
    try {
      const updated = cards.length
        ? await api<{ cards: IcebreakerCard[] }>('group/icebreaker', { roomId, action: 'refresh' })
        : await api<{ cards: IcebreakerCard[] }>('group/icebreaker?roomId=' + encodeURIComponent(roomId))
      setCards(updated.cards)
    } catch (problem) { setCardsError(errorMessage(problem)) }
    finally { setRefreshingCards(false) }
  }

  async function sendCard(card: IcebreakerCard) {
    setBusy(true); setCardsError(''); setNotice('')
    try {
      await api('group/icebreaker/answer', { roomId, cardId: card.id })
      setNotice('ส่งการ์ดคำถามในกลุ่มแล้ว')
    } catch (problem) { setCardsError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  return <><TopBar /><main className="shell group-room">
    <section className="paper group-chat" aria-labelledby="group-title">
      <header className="group-room-header">
        <div><h1 id="group-title">แชตกลุ่ม</h1><p className="icebreaker-eyebrow">คำถามที่ใช้ร่วมกันในห้อง</p></div>
        {room?.status === 'active' && <button type="button" className="icebreaker-trigger" aria-expanded={cardsOpen} aria-controls="group-icebreaker-deck" disabled={busy} onClick={() => {
          if (cardsOpen) setCardsOpen(false)
          else if (cards.length) setCardsOpen(true)
          else void refreshCards()
        }}>✦ การ์ดคำถาม</button>}
        {room?.status === 'active'
          ? <button disabled={busy} onClick={() => void act('leave')}>ออกจากห้อง</button>
          : <Link href="/lobby">กลับล็อบบี้</Link>}
      </header>
      <p className="visually-hidden" role="status" aria-live="polite">{refreshingCards ? 'กำลังเตรียมการ์ดคำถาม AI 2 ใบ…' : ''}</p>
      {!room && !connectionError && <p role="status">กำลังเปิดห้อง…</p>}
      {quest && <article className="group-quest" aria-labelledby="group-quest-title">
        <header><div><p className="daily-quest-label">ภารกิจประจำวันของกลุ่ม</p><h2 id="group-quest-title">ทักทายกลุ่ม รับ {quest.reward} เหรียญ</h2></div><strong>{quest.completedMembers}/{quest.totalMembers} คน</strong></header>
        <p>ความคืบหน้าของคุณ: {quest.ownProgress ? 'ส่งข้อความแล้ว' : 'ส่งข้อความปกติอย่างน้อย 1 ข้อความ'}</p>
        <progress value={quest.ownProgress ? 1 : 0} max={quest.ownTarget} aria-label="ความคืบหน้าภารกิจของคุณ" />
        {quest.claimed ? <p>รับรางวัลแล้ววันนี้{balance !== null && ` · ยอดคงเหลือ ${balance.toLocaleString('th-TH')} เหรียญ`}</p>
          : <button className="primary" disabled={!quest.canClaim || claimingQuest || room?.status !== 'active'} onClick={() => void claimQuest()}>{claimingQuest ? 'กำลังรับรางวัล…' : quest.canClaim ? 'รับรางวัล' : 'รอให้สมาชิกทุกคนส่งข้อความ'}</button>}
      </article>}
      {room && room.status !== 'active' && <p role="status">การสนทนาสิ้นสุดแล้ว</p>}
      {connectionError && <p role="alert" className="error">{connectionError}</p>}
      {room && <ol className="group-log" ref={log} aria-label="ข้อความในกลุ่ม" aria-live="polite" aria-relevant="additions" onScroll={event => {
        const area = event.currentTarget
        stayAtEnd.current = area.scrollHeight - area.scrollTop - area.clientHeight < 48
      }}>
        {room.messages.map(message => <li key={message.id} className={message.userId === room.selfId ? 'group-own-message' : undefined}>
          <strong>{message.userId === room.selfId ? 'คุณ' : room.members.find(member => member.id === message.userId)?.alias ?? 'สมาชิก'}</strong>
          {message.kind === 'icebreaker' && <span className="icebreaker-message-tag">การ์ดชวนคุย</span>}
          <p>{message.text}</p>
        </li>)}
      </ol>}
      {room?.status === 'active' && <section id="group-icebreaker-deck" className="icebreaker-panel card-panel" aria-labelledby="icebreaker-title" hidden={!cardsOpen}>
        <header><div><p className="icebreaker-eyebrow">mingle ถามว่า</p><h2 id="icebreaker-title">การ์ดคำถาม</h2></div><button type="button" onClick={() => setCardsOpen(false)} aria-label="ปิดการ์ดคำถาม">×</button></header>
        <div className="icebreaker-deck-actions"><p className="hint">เลือกคำถามที่อยากชวนคุย</p><button type="button" disabled={refreshingCards || busy} onClick={() => void refreshCards()}>{refreshingCards ? 'กำลังสุ่ม…' : 'สุ่มการ์ดใหม่'}</button></div>
        {cardsError && <p className="error" role="alert">{cardsError} <button type="button" onClick={() => void refreshCards()}>ลองอีกครั้ง</button></p>}
        <ul className="icebreaker-cards" aria-busy={refreshingCards}>
          {refreshingCards && cards.filter(card => card.source === 'mock').slice(0, 2).map(card => <li key={card.id} className="icebreaker-card"><article><span aria-hidden="true">♟</span><p>{card.text}</p><button type="button" disabled={busy} onClick={() => void sendCard(card)}>ส่งคำถามนี้ในแชต</button></article></li>)}
          {refreshingCards && Array.from({ length: 2 }, (_, index) => <li key={'pending-' + index} className="icebreaker-card-skeleton" aria-hidden="true" inert><article><span aria-hidden="true">♟</span><p>กำลังเตรียมคำถาม</p></article></li>)}
          {!refreshingCards && cards.map(card => <li key={card.id} className="icebreaker-card"><article><span aria-hidden="true">♟</span><p>{card.text}</p><button type="button" disabled={busy} onClick={() => void sendCard(card)}>ส่งคำถามนี้ในแชต</button></article></li>)}
        </ul>
        <p className="icebreaker-note">การ์ดคำถามจะไม่ถูกนับเป็นความคืบหน้าภารกิจ</p>
      </section>}
      {room?.status === 'active' && <form className="group-composer" onSubmit={event => {
        event.preventDefault()
        if (!busy && text.trim()) void act('send', { text: text.trim() })
      }}>
        <label htmlFor="group-message">ข้อความ</label>
        <input id="group-message" value={text} onChange={event => setText(event.target.value)} maxLength={500} />
        <button className="primary" disabled={busy || !text.trim()}>ส่ง</button>
      </form>}
      {notice && <p role="status">{notice}</p>}
      {!moderation && error && <p role="alert" className="error">{error}</p>}
    </section>
    {room && <section className="paper group-members" aria-labelledby="group-members-title">
      <h2 id="group-members-title">สมาชิก · {room.members.filter(member => member.active).length} คนในห้อง</h2>
      <ul>{room.members.map(member => <li key={member.id}>
        <Character name={member.id === room.selfId ? `${member.alias} (คุณ)` : member.alias} avatar={member.avatar} small />
        {!member.active && <span>ออกจากห้องแล้ว</span>}
        {room.status === 'active' && member.id !== room.selfId && <div className="group-member-actions">
          {member.active && <button disabled={busy} aria-label={`บล็อก ${member.alias}`} onClick={() => { setError(''); setModeration({ member, action: 'block' }) }}>บล็อก</button>}
          <button disabled={busy} aria-label={`รายงาน ${member.alias}`} onClick={() => { setError(''); setModeration({ member, action: 'report' }) }}>รายงาน</button>
        </div>}
      </li>)}</ul>
    </section>}
    <dialog className="chat-dialog group-dialog" ref={dialog} aria-labelledby="group-moderation-title" onClose={() => { setModeration(null); setError('') }}>
      {moderation && <form onSubmit={event => {
        event.preventDefault()
        if (busy) return
        const data = new FormData(event.currentTarget)
        const details = moderation.action === 'report' ? { reason: data.get('reason'), detail: data.get('detail') } : {}
        void act(moderation.action, { targetId: moderation.member.id, ...details })
      }}>
        <h2 id="group-moderation-title">{moderation.action === 'block' ? 'บล็อก' : 'รายงาน'} {moderation.member.alias}</h2>
        {moderation.action === 'block' ? <p>คุณจะออกจากห้องนี้และจะไม่ถูกจับคู่กับสมาชิกคนนี้อีก</p> : <>
          <label htmlFor="group-report-reason">เหตุผล</label>
          <select name="reason" id="group-report-reason" required defaultValue="">
            <option value="" disabled>เลือกเหตุผล</option>
            {reasons.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <label htmlFor="group-report-detail">รายละเอียดเพิ่มเติม</label>
          <textarea name="detail" id="group-report-detail" maxLength={500} rows={3} />
        </>}
        {error && <p role="alert" className="error">{error}</p>}
        <div className="dialog-actions">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>ยกเลิก</button>
          <button className="primary" disabled={busy}>ยืนยัน</button>
        </div>
      </form>}
    </dialog>
  </main></>
}
