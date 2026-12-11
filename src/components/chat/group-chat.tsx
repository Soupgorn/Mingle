'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Avatar } from '../../lib/client/model'
import { api, browserClient, errorMessage, hasBackend } from '../../lib/client/supabase'
import { Character, TopBar } from '../entry/visuals'

type Member = { id: string; alias: string; avatar: Avatar | null; active: boolean }
type Message = { id: string | number; userId: string; text: string; createdAt: string }
type Room = { status: 'active' | 'ended' | 'left'; members: Member[]; messages: Message[]; selfId: string }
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
  const [moderation, setModeration] = useState<Moderation | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const log = useRef<HTMLOListElement>(null)
  const stayAtEnd = useRef(true)
  const lastMessage = room?.messages.at(-1)?.id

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

  return <><TopBar /><main className="shell group-room">
    <section className="paper group-chat" aria-labelledby="group-title">
      <header className="group-room-header">
        <h1 id="group-title">แชตกลุ่ม</h1>
        {room?.status === 'active'
          ? <button disabled={busy} onClick={() => void act('leave')}>ออกจากห้อง</button>
          : <Link href="/lobby">กลับล็อบบี้</Link>}
      </header>
      {!room && !connectionError && <p role="status">กำลังเปิดห้อง…</p>}
      {room && room.status !== 'active' && <p role="status">การสนทนาสิ้นสุดแล้ว</p>}
      {connectionError && <p role="alert" className="error">{connectionError}</p>}
      {room && <ol className="group-log" ref={log} aria-label="ข้อความในกลุ่ม" aria-live="polite" aria-relevant="additions" onScroll={event => {
        const area = event.currentTarget
        stayAtEnd.current = area.scrollHeight - area.scrollTop - area.clientHeight < 48
      }}>
        {room.messages.map(message => <li key={message.id} className={message.userId === room.selfId ? 'group-own-message' : undefined}>
          <strong>{message.userId === room.selfId ? 'คุณ' : room.members.find(member => member.id === message.userId)?.alias ?? 'สมาชิก'}</strong>
          <p>{message.text}</p>
        </li>)}
      </ol>}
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
