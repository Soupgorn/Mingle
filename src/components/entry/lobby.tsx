'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Character, TopBar } from './visuals'
import { interests, readOutfit, scenes, type Avatar, type Profile } from '../../lib/client/model'
import { api, browserClient, errorMessage, hasBackend, tabId } from '../../lib/client/supabase'

type QueueResult = { status: 'waiting' | 'matched'; roomId?: string }
type DailyQuest = { own: boolean; peer: boolean; complete: boolean; claimed: boolean; reward: number }

export function Lobby() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [outfit, setOutfit] = useState<Avatar | null>(null)
  const [loading, setLoading] = useState(hasBackend)
  const [checked, setChecked] = useState(false)
  const [location, setLocation] = useState<string>('cafe')
  const [topics, setTopics] = useState<string[]>([])
  const [joined, setJoined] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [dismissMove, setDismissMove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [dailyQuest, setDailyQuest] = useState<DailyQuest | null>(null)
  const [claimingQuest, setClaimingQuest] = useState(false)

  useEffect(() => {
    let alive = true
    const savedOutfit = readOutfit()
    setOutfit(savedOutfit)
    try {
      const saved = JSON.parse(sessionStorage.getItem('mingle-choices') ?? 'null')
      if (saved && scenes.some(scene => scene.id === saved.location) && Array.isArray(saved.topics)) {
        setLocation(saved.location)
        setTopics(saved.topics)
      }
    } catch {}
    if (!hasBackend) return
    const client = browserClient()

    async function initialize() {
      const { data } = await client.auth.getUser()
      if (!data.user) {
        router.replace('/')
        return
      }
      const { profile } = await api<{ profile: Profile }>('profile/init', { avatar: savedOutfit })
      await api('session', { tabId: tabId() })
      if (alive) {
        setProfile(profile)
        localStorage.removeItem('mingle-outfit')
      }
      if (alive && profile.age_confirmed_at && new URLSearchParams(window.location.search).has('again')) {
        const choices = JSON.parse(sessionStorage.getItem('mingle-choices') ?? 'null')
        if (choices && scenes.some(scene => scene.id === choices.location) && choices.topics?.length) {
          const result = await api<QueueResult>('queue/join', { location: choices.location, interests: choices.topics })
          if (!alive) return
          if (result.status === 'matched' && result.roomId) router.replace('/chat/' + result.roomId)
          else setJoined(Date.now())
        }
        window.history.replaceState(null, '', '/lobby')
      }
    }
    void initialize().catch(problem => { if (alive) setError(errorMessage(problem)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [router])

  useEffect(() => {
    if (!profile?.age_confirmed_at) return
    let active = true
    void api<DailyQuest>('quest/daily').then(quest => { if (active) setDailyQuest(quest) })
      .catch(problem => { if (active) setError(errorMessage(problem)) })
    return () => { active = false }
  }, [profile])

  useEffect(() => {
    if (!profile?.age_confirmed_at) return
    const client = browserClient()
    let active = true
    async function findRoom() {
      const { data } = await client.from('room_members').select('room_id').is('left_at', null).limit(1).maybeSingle()
      if (active && data?.room_id) router.replace('/chat/' + data.room_id)
    }

    const rooms = client.channel('mingle-lobby-' + profile.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_members', filter: 'user_id=eq.' + profile.id }, ({ new: row }) => {
        if (row.room_id) router.replace('/chat/' + row.room_id)
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: 'user_id=eq.' + profile.id }, ({ new: row }) => {
        if (row.tab_id !== tabId()) {
          setJoined(0)
          setNotice('เปิด mingle ในอีกแท็บแล้ว')
          setProfile(null)
        }
      })
      .subscribe(status => { if (status === 'SUBSCRIBED') void findRoom() })
    void findRoom()
    return () => { active = false; void client.removeChannel(rooms) }
  }, [profile, router])

  useEffect(() => {
    if (!joined || !hasBackend) return
    let active = true
    let updated = 0
    async function tick() {
      const seconds = Math.floor((Date.now() - joined) / 1000)
      setElapsed(seconds)
      if (seconds >= 120) {
        active = false
        await api('queue/leave', {}).catch(() => {})
        setJoined(0)
        setNotice('ตอนนี้ยังไม่มีใคร ลองหาห้องอีกครั้งได้เลย')
        return
      }
      if (seconds > 0 && seconds % 10 === 0) await api('heartbeat', {}).catch(() => {})
      if (seconds >= 15 && seconds - updated >= 3 && active) {
        updated = seconds
        const incoming = await api<{ counts: Record<string, number> }>('queue/counts').catch(() => null)
        if (active && incoming) setCounts(incoming.counts)
      }
    }
    const clock = window.setInterval(() => { if (active) void tick() }, 1000)
    return () => { active = false; clearInterval(clock) }
  }, [joined])

  function toggleTopic(topic: string) {
    if (topics.includes(topic)) setTopics(topics.filter(value => value !== topic))
    else if (topics.length < 3) setTopics([...topics, topic])
  }

  async function confirmAge() {
    setBusy(true)
    setError('')
    try { setProfile((await api<{ profile: Profile }>('profile/age', {})).profile) }
    catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  async function join(move?: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      sessionStorage.setItem('mingle-choices', JSON.stringify({ location: move ?? location, topics }))
      if (!hasBackend) {
        router.push('/chat/preview?scene=' + location)
        return
      }
      const result = move ? await api<QueueResult>('queue/move', { location: move })
        : await api<QueueResult>('queue/join', { location, interests: topics })
      if (result.status === 'matched' && result.roomId) {
        router.push('/chat/' + result.roomId)
        return
      }
      if (move) setLocation(move)
      else {
        setJoined(Date.now())
        setElapsed(0)
        setDismissMove(false)
      }
      setCounts({})
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  async function cancel() {
    setBusy(true)
    try {
      await api('queue/leave', {})
      setJoined(0)
      setCounts({})
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  async function claimDailyQuest() {
    setClaimingQuest(true)
    setError('')
    try {
      await api('quest/daily', {})
      const quest = await api<DailyQuest>('quest/daily')
      setDailyQuest(quest)
      setNotice('รับ 300 เหรียญแล้ว ดูยอดใหม่ได้ที่ร้านค้า')
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setClaimingQuest(false) }
  }

  const alternate = [...scenes].filter(scene => scene.id !== location && (counts[scene.id] ?? 0) > 0)
    .sort((a, b) => counts[b.id] - counts[a.id])[0]

  if (loading || (hasBackend && !profile)) return <><TopBar /><main className="shell paper standalone">
    <h1>{loading ? 'กำลังเปิดห้องรับรอง…' : 'เปิดห้องรับรองไม่ได้'}</h1>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!loading && <Link href="/">กลับหน้าหลัก</Link>}
  </main></>

  if (profile && !profile.age_confirmed_at) return <><TopBar /><main className="shell paper standalone">
    <h1>ยืนยันอายุก่อนเริ่มแชต</h1>
    <p>ระบบใช้ AI ช่วยคิดการ์ดคำถาม คุณปิด AI ได้ในหน้าตั้งค่า อ่านเพิ่มเติมใน <Link href="/terms">ข้อกำหนดและความเป็นส่วนตัว</Link></p>
    <form onSubmit={event => { event.preventDefault(); if (checked) void confirmAge() }}>
      <label className="checkbox"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} required /> ฉันอายุ 18 ปีขึ้นไป</label>
      <button className="primary" disabled={!checked || busy}>เข้าห้องรับรอง</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
  </main></>

  return <><TopBar /><main className="shell pair-layout">
    <section className={'stage scene-' + location}>
      <div className="stage-decoration" aria-hidden="true">{scenes.find(scene => scene.id === location)?.icon}</div>
      <Character name={profile?.alias ?? 'ตัวละครของคุณ'} avatar={profile?.avatar ?? outfit} />
      {profile && <Link className="quiet-button" href="/settings">ตั้งค่าอวาตาร์</Link>}
    </section>
    <section className="paper">
      {dailyQuest && <aside className="daily-quest" aria-labelledby="daily-quest-title">
        <div className="daily-quest-heading"><div><p className="daily-quest-label">เควสประจำวัน</p><h2 id="daily-quest-title">คุยกันครบทั้งคู่</h2></div><strong>+{dailyQuest.reward} เหรียญ</strong></div>
        <progress value={Number(dailyQuest.own) + Number(dailyQuest.peer)} max={2} aria-label={`ส่งข้อความแล้ว ${Number(dailyQuest.own) + Number(dailyQuest.peer)} จาก 2 คน`} />
        <p>{dailyQuest.own ? 'คุณส่งข้อความแล้ว' : 'รอคุณส่งข้อความ'} · {dailyQuest.peer ? 'คู่สนทนาส่งข้อความแล้ว' : 'รอคู่สนทนาส่งข้อความ'}</p>
        {dailyQuest.claimed ? <p className="quest-complete" role="status">รับรางวัลวันนี้แล้ว · <Link href="/shop">ไปร้านค้า</Link></p>
          : dailyQuest.complete ? <button className="primary" disabled={claimingQuest} onClick={() => void claimDailyQuest()}>{claimingQuest ? 'กำลังรับเหรียญ…' : 'รับ 300 เหรียญ'}</button>
            : <p className="quest-hint">ส่งข้อความปกติคนละหนึ่งครั้งหลังจับคู่ เพื่อรับรางวัล</p>}
      </aside>}
      <h1>เริ่มสนทนา</h1>
      {!hasBackend && <p className="preview-note">โหมดตัวอย่าง · แสดงฉากและการ์ดโดยใช้ข้อมูลจำลอง</p>}
      <form onSubmit={event => { event.preventDefault(); void join() }}>
        <fieldset disabled={Boolean(joined) || busy}>
          <legend>เรื่องที่สนใจ <small>เลือก 1–3 เรื่อง</small></legend>
          <div className="chips">{interests.map(([id, label]) => <button type="button" key={id} aria-pressed={topics.includes(id)}
            disabled={topics.length === 3 && !topics.includes(id)} onClick={() => toggleTopic(id)}>{label}</button>)}</div>
        </fieldset>
        <fieldset disabled={Boolean(joined) || busy}>
          <legend>บรรยากาศ</legend>
          <div className="scene-choices">{scenes.map(scene => <label key={scene.id}>
            <input type="radio" name="scene" value={scene.id} checked={location === scene.id} onChange={() => setLocation(scene.id)} />
            <span className="scene-choice"><span className="scene-icon" aria-hidden="true">{scene.icon}</span><strong>{scene.name}</strong><small>{scene.note}</small></span>
          </label>)}</div>
        </fieldset>
        {!joined && <button className="primary full" disabled={!topics.length || busy}>{hasBackend ? 'หาห้องคู่' : 'เปิดห้องตัวอย่าง'}</button>}
      </form>
      {joined > 0 && <div className="queue-state"><p role="status">กำลังหาคู่ในฉาก{scenes.find(scene => scene.id === location)?.name}</p>
        <p className="hint">รอมาแล้ว {elapsed} วินาที</p>
        {alternate && (dismissMove ? <button onClick={() => setDismissMove(false)}>ดูฉากอื่น</button>
          : <div className="move-option"><p>มี {counts[alternate.id]} คนรอที่{alternate.name} ต้องการย้ายฉากไหม?</p>
            <button disabled={busy} onClick={() => void join(alternate.id)}>ย้ายฉาก</button>
            <button onClick={() => setDismissMove(true)}>รอที่เดิม</button>
          </div>)}
        <button disabled={busy} onClick={() => void cancel()}>ยกเลิกการหาคู่</button>
      </div>}
      {notice && <p role="status">{notice}</p>}{error && <p role="alert" className="error">{error}</p>}
    </section>
  </main></>
}
