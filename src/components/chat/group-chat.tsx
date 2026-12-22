'use client'

import Link from 'next/link'
import { sharedIcebreakerQuestions } from '../../lib/icebreaker-presets'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Avatar } from '../../lib/client/model'
import { api, browserClient, errorMessage, hasBackend } from '../../lib/client/supabase'
import { Character, TopBar } from '../entry/visuals'
import { CharacterSkeleton, Skeleton } from '../skeleton'
import { LeaveDialog } from './leave-dialog'

type Member = { id: string; alias: string; avatar: Avatar | null; active: boolean }
type Message = { id: string | number; userId: string; text: string; createdAt: string; kind?: 'text' | 'icebreaker' }
type Room = { status: 'active' | 'ended' | 'left'; members: Member[]; messages: Message[]; selfId: string }
type Quest = { ownProgress: boolean; ownTarget: number; completedMembers: number; totalMembers: number; canClaim: boolean; claimed: boolean; reward: number }
type IcebreakerCard = { id: string; text: string; source: string }
type Moderation = { member: Member; action: 'profile' | 'block' | 'report' }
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
  const [loadingInitialCards, setLoadingInitialCards] = useState(true)
  const [refreshingCards, setRefreshingCards] = useState(false)
  const [claimingQuest, setClaimingQuest] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [moderation, setModeration] = useState<Moderation | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState(false)
  const [selectedCard, setSelectedCard] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const stayAtEnd = useRef(true)
  const loadingCards = refreshingCards || loadingInitialCards
  const displayedCards = loadingCards
    ? sharedIcebreakerQuestions.slice(0, 2).map((text, index) => ({ id: 'preset-preview-' + index, text, source: 'mock' }))
    : cards
  const lastMessage = room?.messages.at(-1)?.id

  const roomOver = room != null && room.status !== 'active'
  useEffect(() => {
    if (roomOver) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const [nextQuest, icebreakers] = await Promise.all([
          api<Quest>('group/quest?roomId=' + encodeURIComponent(roomId)),
          api<{ cards: IcebreakerCard[] }>('group/icebreaker?roomId=' + encodeURIComponent(roomId)),
        ])
        if (active) { setQuest(nextQuest); setCards(icebreakers.cards) }
      } catch (problem) { if (active) setError(errorMessage(problem)) }
      finally { if (active) { setLoadingInitialCards(false); timer = setTimeout(load, 10000) } }
    }
    void load()
    return () => { active = false; clearTimeout(timer) }
  }, [roomId, roomOver])

  useEffect(() => {
    if (hasBackend) void api<{ balance: number }>('shop').then(value => setBalance(value.balance)).catch(() => {})
  }, [])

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
          // A closed room comes back without members; keep them so the scene and names stay readable.
          members: current.members.length || !previous ? current.members : previous.members,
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
  }, [lastMessage, panel])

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
      return true
    } catch (problem) {
      setError(errorMessage(problem))
      return false
    } finally {
      setBusy(false)
    }
  }

  function openMember(member: Member) { setError(''); setModeration({ member, action: 'profile' }) }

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
    setRefreshingCards(true); setError('')
    try {
      const updated = await api<{ cards: IcebreakerCard[] }>('group/icebreaker', { roomId, action: 'refresh' })
      setCards(updated.cards)
      setSelectedCard(null)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setRefreshingCards(false) }
  }

  async function sendCard(card: IcebreakerCard) {
    setBusy(true); setError(''); setNotice('')
    try {
      await api('group/icebreaker/answer', { roomId, cardId: card.id })
      setSelectedCard(null)
      setPanel(false)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  if (!room && connectionError) return <div className="lobby-screen"><TopBar variant="chat" balance={balance} /><main className="shell paper standalone">
    <h1>เปิดห้องแชตไม่ได้</h1>
    <p role="alert">{connectionError}</p>
    <Link href="/lobby">กลับห้องรับรอง</Link>
  </main></div>

  const active = room?.status === 'active'
  const self = room?.members.find(member => member.id === room.selfId)
  const others = room?.members.filter(member => member.active && member.id !== room.selfId) ?? []
  // Everyone sees themselves in the middle of the group.
  const middle = Math.floor(others.length / 2)
  const people = self ? [...others.slice(0, middle), self, ...others.slice(middle)] : others
  const chosen = displayedCards.find(card => card.id === selectedCard)
  const target = moderation?.member
  const targetActive = target && room?.members.find(member => member.id === target.id)?.active

  return <div className="chat-flow-page"><TopBar variant="chat" balance={balance} balanceLoading={hasBackend && balance == null} balanceError={false} />
    <main className="chat-flow-stage room-stage">
      <section className="room-scene" aria-label="คนในห้อง">
        <div className="group-bar">
          <span className="group-size">{room ? `คุยเป็นวง ${people.length} คน` : 'คุยเป็นวง'}</span>
          {quest ? <article className="group-quest" aria-labelledby="group-quest-title">
            <div className="group-quest-text"><h2 id="group-quest-title">ทักทายให้ครบทุกคน</h2>
              <p>{quest.claimed ? 'รับรางวัลแล้ววันนี้' : `ส่งข้อความแล้ว ${quest.completedMembers}/${quest.totalMembers} คน${quest.ownProgress ? '' : ' · เหลือคุณด้วย'}`}</p></div>
            {!quest.claimed && (quest.canClaim
              ? <button type="button" disabled={claimingQuest || !active} onClick={() => void claimQuest()}>{claimingQuest ? 'กำลังรับ…' : `รับ ${quest.reward} เหรียญ`}</button>
              : <strong><span className="balance-coin" aria-hidden="true" />+{quest.reward}</strong>)}
            <progress value={quest.claimed ? 1 : quest.completedMembers} max={quest.claimed ? 1 : Math.max(1, quest.totalMembers)} aria-label="จำนวนคนที่ส่งข้อความแล้ว" />
          </article> : <div className="group-quest" aria-hidden="true"><Skeleton width={170} height={20} /><Skeleton width={48} height={20} /><Skeleton className="group-quest-line" width="100%" height={8} /></div>}
          <button type="button" className="group-leave" disabled={!room} onClick={() => { if (active) setLeaving(true); else router.replace('/lobby') }}>{room && !active ? 'กลับห้องรับรอง' : 'ขอตัวก่อนนะ'} <span aria-hidden="true">↗</span></button>
        </div>
        <ul className={'group-people of-' + (room ? Math.max(3, people.length) : 3)}>
          {!room && [0, 1, 2].map(spot => <li key={spot} className="group-person"><CharacterSkeleton /></li>)}
          {people.map(member => {
            const own = member.id === room?.selfId
            const body = <><span className="room-name-tag">{member.alias}{own && ' (เรา)'}</span><Character skeleton name="" avatar={member.avatar} /></>
            return <li key={member.id} className={'group-person' + (own ? ' is-self' : '')}>
              {own ? body : <button type="button" aria-label={`ดูโปรไฟล์ ${member.alias}`} onClick={() => openMember(member)}>{body}</button>}
            </li>
          })}
        </ul>
      </section>

      <section className="chat-panel" aria-label={panel ? 'เลือกการ์ดคำถาม' : 'ห้องสนทนากลุ่ม'}>
        <div className="chat-panel-conversation" hidden={panel}>
          <header className="chat-panel-header"><div className="chat-panel-heading"><h1>ช่องพูดคุย</h1><img src="/assets/chat/mascot-host.png" alt="" /></div>
            <div className="chat-panel-tools"><span className={'online-pill' + (connectionError ? ' is-offline' : '')}><i />{connectionError ? 'กำลังเชื่อมต่อ' : 'ออนไลน์'}</span>
              <button className="chat-question-button" type="button" disabled={!active} onClick={() => { setError(''); setPanel(true) }}>✦ การ์ดคำถาม</button></div>
          </header>
          <div className="chat-divider" />
          <div className="chat-online-info" role="status">{!room ? 'กำลังเปิดห้อง…' : notice}</div>
          <div ref={log} className="chat-message-log" role="log" aria-label="ข้อความในกลุ่ม" tabIndex={0} onScroll={event => {
            const area = event.currentTarget
            stayAtEnd.current = area.scrollHeight - area.scrollTop - area.clientHeight < 48
          }}>
            {!room && [220, 150, 260].map((width, index) => <div key={width} className={'chat-message-row ' + (index === 1 ? 'mine' : 'other')}><Skeleton width={width} height={44} radius={18} /></div>)}
            {room && !room.messages.length && <div className="chat-system-pill">ยังไม่มีใครทักเลย เริ่มก่อนได้นะ</div>}
            {room?.messages.map((message, index) => {
              const own = message.userId === room.selfId
              const member = room.members.find(item => item.id === message.userId)
              const alias = own ? 'คุณ' : member?.alias ?? 'สมาชิก'
              const showMeta = room.messages[index + 1]?.userId !== message.userId
              const thumb = <Character small name="" avatar={member?.avatar ?? null} />
              return <div className={'chat-message-row ' + (own ? 'mine' : 'other')} key={message.id}>
                {!own && (showMeta && member
                  ? <button type="button" className="chat-thumb-wrap" aria-label={`ดูโปรไฟล์ ${alias}`} onClick={() => openMember(member)}>{thumb}</button>
                  : <div className="chat-thumb-wrap is-empty" />)}
                <div className="chat-bubble-wrap">
                  {message.kind === 'icebreaker'
                    ? <article className="chat-question-ticket group-ticket"><span className="chat-ticket-mascot"><img src="/assets/chat/mascot-host.png" alt="" /></span><div><small>{own ? 'คุณ' : alias}ชวนคุย:</small><p>{message.text}</p></div></article>
                    : <p className="chat-message-bubble">{message.text}</p>}
                  {showMeta && <small>{alias} · {new Date(message.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}</small>}
                </div>
                {own && <div className={'chat-thumb-wrap' + (showMeta ? '' : ' is-empty')}>{showMeta && thumb}</div>}
              </div>
            })}
          </div>
          {roomOver && <div className="chat-ended-banner"><span>การสนทนาสิ้นสุดแล้ว</span></div>}
          {connectionError && <p role="alert" className="chat-error">{connectionError}</p>}
          {!moderation && error && <p role="alert" className="chat-error">{error}</p>}
          <form className="chat-composer" onSubmit={event => {
            event.preventDefault()
            if (!busy && text.trim()) void act('send', { text: text.trim() })
          }}>
            <input value={text} maxLength={500} aria-label="ข้อความ" placeholder="ไม่ต้องคิดมาก พิมพ์ได้เลย" disabled={!active}
              onChange={event => setText(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} />
            <button className="chat-send" aria-label="ส่งข้อความ" disabled={busy || !text.trim() || !active}>➤</button><button className="chat-emoji" type="button" aria-label="ใส่อีโมจิ" disabled={!active} onClick={() => setText(value => value + ' 🙂')}>☺</button>
          </form>
          <p className="chat-safety-hint"><span>!</span> ระมัดระวังเรื่องการบอกชื่อจริง ที่อยู่ เบอร์ หรือโซเชียลในนี้นะ</p>
        </div>
        <div className="chat-panel-questions" hidden={!panel}>
          <header className="question-panel-header"><h2>การ์ดคำถาม</h2><button type="button" onClick={() => setPanel(false)}>‹ กลับไปแชต</button></header>
          <p className="question-panel-intro">เลือกการ์ดไปชวนคุยได้เลย ทุกคนในห้องเห็นการ์ดที่ส่ง</p>
          <p className="visually-hidden" role="status">{loadingCards ? 'กำลังเตรียมการ์ดคำถามเพิ่ม 2 ใบ' : ''}</p>
          <ul className="question-ticket-list group-ticket-list" aria-busy={loadingCards}>
            {displayedCards.map(card => <li key={card.id}><button type="button" className={selectedCard === card.id ? 'selected' : ''} aria-pressed={selectedCard === card.id} disabled={busy || loadingCards} onClick={() => setSelectedCard(card.id)}><img src={selectedCard === card.id ? '/assets/chat/ticket-selected.svg' : '/assets/chat/ticket-default.svg'} alt="" /><span className="ticket-question-mark">?</span><span>{card.text}</span></button></li>)}
            {loadingCards && [0, 1].map(slot => <li key={slot} className="question-card-skeleton" aria-hidden="true" />)}
          </ul>
          <div className="question-hint"><img src="/assets/chat/mascot.svg" alt="หยิบการ์ดสักใบ ไปชวนคุยกันนะ!" /></div>
          <p className="group-card-note">การ์ดคำถามไม่นับเป็นความคืบหน้าภารกิจ</p>
          {error && <p className="chat-error" role="alert">{error}</p>}
          <div className="question-actions"><button className="chat-button-secondary" type="button" disabled={loadingCards || busy || !active} onClick={() => void refreshCards()}>{refreshingCards ? 'กำลังสุ่ม…' : 'สุ่มใหม่'}</button><button className="chat-button-primary" type="button" disabled={!chosen || loadingCards || busy || !active} onClick={() => chosen && void sendCard(chosen)}>ส่งการ์ดนี้เลย</button></div>
        </div>
      </section>
    </main>

    {leaving && <LeaveDialog detail="ทุกคนในห้องจะรู้ว่าออกไปแล้ว และจะกลับเข้าห้องนี้ไม่ได้" onLeave={() => act('leave')} onClose={() => setLeaving(false)} />}
    <dialog className="chat-modal profile-modal" ref={dialog} aria-labelledby="group-person-title" onClose={() => { setModeration(null); setError('') }}>
      {moderation && target && <>
        <button type="button" className="chat-modal-close" onClick={() => dialog.current?.close()}>ปิด</button>
        <div className="profile-thumb"><Character name="" avatar={target.avatar} /></div>
        <h2 id="group-person-title">{moderation.action === 'block' ? 'บล็อก' : moderation.action === 'report' ? 'รายงาน' : ''} {target.alias}</h2>
        {moderation.action === 'profile' ? <>
          {!targetActive && <p>ออกจากห้องแล้ว</p>}
          {active && <div className="chat-modal-actions">
            {targetActive && <button type="button" className="modal-outline-red" onClick={() => setModeration({ member: target, action: 'block' })}>บล็อก</button>}
            <button type="button" className="modal-outline-red" onClick={() => setModeration({ member: target, action: 'report' })}>รายงาน</button>
          </div>}
          {active && targetActive && <p className="chat-modal-note">การบล็อกจะไม่แจ้งให้อีกฝ่ายรู้ และจะไม่ถูกจับคู่กันอีก</p>}
        </> : <form onSubmit={event => {
          event.preventDefault()
          if (busy) return
          const data = new FormData(event.currentTarget)
          const details = moderation.action === 'report' ? { reason: data.get('reason'), detail: data.get('detail') } : {}
          void act(moderation.action as 'block' | 'report', { targetId: target.id, ...details })
        }}>
          {moderation.action === 'block' ? <p>คุณจะออกจากห้องนี้และจะไม่ถูกจับคู่กับสมาชิกคนนี้อีก</p> : <>
            <label htmlFor="group-report-reason">เหตุผล</label>
            <select name="reason" id="group-report-reason" required defaultValue="">
              <option value="" disabled>เลือกเหตุผล</option>
              {reasons.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <label htmlFor="group-report-detail">รายละเอียดเพิ่มเติม</label>
            <textarea name="detail" id="group-report-detail" maxLength={500} rows={3} />
          </>}
          {error && <p role="alert" className="chat-error">{error}</p>}
          <div className="chat-modal-actions">
            <button type="button" className="modal-outline" disabled={busy} onClick={() => setModeration({ member: target, action: 'profile' })}>ย้อนกลับ</button>
            <button className="modal-red" disabled={busy}>{moderation.action === 'block' ? 'บล็อกและออก' : 'ส่งรายงาน'}</button>
          </div>
        </form>}
      </>}
    </dialog>
  </div>
}
