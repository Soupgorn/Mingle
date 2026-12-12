'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Character, TopBar } from './visuals'
import { interests, legacyScenes, readOutfit, sceneDetails, scenes, type Avatar, type Profile } from '../../lib/client/model'
import { api, browserClient, errorMessage, hasBackend, tabId } from '../../lib/client/supabase'

type QueueResult = { status: 'waiting' | 'matched'; roomId?: string }
type GroupState = { status: 'idle' | 'waiting' | 'matched'; roomId?: string; size?: number; location?: string }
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
  const [mode, setMode] = useState<'pair' | 'group'>('pair')
  const [groupSize, setGroupSize] = useState(3)
  const [groupWaiting, setGroupWaiting] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [dismissMove, setDismissMove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [dailyQuest, setDailyQuest] = useState<DailyQuest | null>(null)
  const [claimingQuest, setClaimingQuest] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    const savedOutfit = readOutfit()
    setOutfit(savedOutfit)
    try {
      const saved = JSON.parse(sessionStorage.getItem('mingle-choices') ?? 'null')
      if (saved && [...scenes, ...legacyScenes].some(scene => scene.id === saved.location) && Array.isArray(saved.topics)) {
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
      void api<{ balance: number }>('shop').then(wallet => { if (alive) setBalance(wallet.balance) }).catch(() => {})
      if (alive) {
        setProfile(profile)
        localStorage.removeItem('mingle-outfit')
      }
      if (alive && profile.age_confirmed_at && new URLSearchParams(window.location.search).has('again')) {
        const choices = JSON.parse(sessionStorage.getItem('mingle-choices') ?? 'null')
        if (choices && [...scenes, ...legacyScenes].some(scene => scene.id === choices.location) && choices.topics?.length) {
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
    if (!profile?.age_confirmed_at || busy) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function pollGroup() {
      try {
        const state = await api<GroupState>('group/state')
        if (!active) return
        if (state.status === 'matched' && state.roomId) {
          router.replace('/group/' + state.roomId)
          return
        }
        setGroupWaiting(state.status === 'waiting')
        if (state.status === 'waiting') {
          setMode('group')
          if (state.size && [3, 4, 5].includes(state.size)) setGroupSize(state.size)
          if (state.location) setLocation(state.location)
        }
      } catch {
        // Keep the last known queue state if the network is temporarily unavailable.
      }
      if (active) timer = setTimeout(pollGroup, 2200)
    }
    void pollGroup()
    return () => { active = false; clearTimeout(timer) }
  }, [profile?.age_confirmed_at, router, busy])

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
      if (mode === 'group' && !move) {
        const result = await api<GroupState>('group/queue', { location, interests: topics, size: groupSize })
        if (result?.status === 'matched' && result.roomId) router.push('/group/' + result.roomId)
        else setGroupWaiting(true)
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
      await api(groupWaiting ? 'group/queue/leave' : 'queue/leave', {})
      setGroupWaiting(false)
      setJoined(0)
      setCounts({})
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  async function claimDailyQuest() {
    setClaimingQuest(true)
    setError('')
    try {
      const result = await api<{ claim: { balance: number } }>('quest/daily', {})
      setBalance(result.claim.balance)
      const quest = await api<DailyQuest>('quest/daily')
      setDailyQuest(quest)
      setNotice('รับ 300 เหรียญแล้ว ดูยอดใหม่ได้ที่ร้านค้า')
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setClaimingQuest(false) }
  }

  const currentScene = sceneDetails(location)
  const visibleScenes = scenes.some(scene => scene.id === location) ? scenes : [...scenes, currentScene]
  const alternate = [...scenes].filter(scene => scene.id !== location && (counts[scene.id] ?? 0) > 0)
    .sort((a, b) => counts[b.id] - counts[a.id])[0]

  if (loading || (hasBackend && !profile)) return <div className="lobby-screen"><TopBar variant="lobby" balance={balance} /><main className="shell paper standalone">
    <h1>{loading ? 'กำลังเปิดห้องรับรอง…' : 'เปิดห้องรับรองไม่ได้'}</h1>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!loading && <Link href="/">กลับหน้าหลัก</Link>}
  </main></div>

  if (profile && !profile.age_confirmed_at) return <div className="lobby-screen"><TopBar variant="lobby" balance={balance} /><main className="shell paper standalone">
    <h1>ยืนยันอายุก่อนเริ่มแชต</h1>
    <p>ระบบใช้ AI ช่วยคิดการ์ดคำถาม คุณปิด AI ได้ในหน้าตั้งค่า อ่านเพิ่มเติมใน <Link href="/terms">ข้อกำหนดและความเป็นส่วนตัว</Link></p>
    <form onSubmit={event => { event.preventDefault(); if (checked) void confirmAge() }}>
      <label className="checkbox"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} required /> ฉันอายุ 18 ปีขึ้นไป</label>
      <button className="primary" disabled={!checked || busy}>เข้าห้องรับรอง</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
  </main></div>

  return <div className="lobby-screen"><TopBar variant="lobby" balance={balance} /><main className="lobby-layout">
    <section className={'lobby-room scene-' + location} aria-label={`ห้อง${currentScene.name}`}>
      <div className="lobby-room-art" aria-hidden="true" />
      <div className="lobby-room-character"><Character name={profile?.alias ?? 'ตัวละครของคุณ'} avatar={profile?.avatar ?? outfit} /></div>
      <div className="lobby-shortcuts" aria-label="ทางลัด"><Link href="/settings" className="shortcut wardrobe-shortcut">แต่งตัว</Link><Link href="/shop" className="shortcut shop-shortcut">ร้านค้า</Link></div>
      {dailyQuest && <aside className="daily-quest lobby-quest" aria-labelledby="daily-quest-title">
        <div className="daily-quest-heading"><div><p className="daily-quest-label">เควสประจำวัน</p><h2 id="daily-quest-title">คุยกันครบทั้งคู่</h2></div><strong><span className="quest-coin" aria-hidden="true" /> +{dailyQuest.reward} เหรียญ</strong></div>
        <progress value={Number(dailyQuest.own) + Number(dailyQuest.peer)} max={2} aria-label={`ส่งข้อความแล้ว ${Number(dailyQuest.own) + Number(dailyQuest.peer)} จาก 2 คน`} />
        <p>{dailyQuest.own ? 'คุณส่งข้อความแล้ว' : 'รอคุณส่งข้อความ'} · {dailyQuest.peer ? 'คู่สนทนาส่งข้อความแล้ว' : 'รอคู่สนทนาส่งข้อความ'}</p>
        {dailyQuest.claimed ? <p className="quest-complete" role="status">รับรางวัลวันนี้แล้ว · <Link href="/shop">ไปร้านค้า</Link></p>
          : dailyQuest.complete ? <button className="primary" disabled={claimingQuest} onClick={() => void claimDailyQuest()}>{claimingQuest ? 'กำลังรับเหรียญ…' : 'รับ 300 เหรียญ'}</button>
            : <p className="quest-hint">ส่งข้อความปกติคนละหนึ่งครั้งหลังจับคู่ เพื่อรับรางวัล</p>}
      </aside>}
    </section>
    <section className="paper lobby-panel">
      <h1>เริ่มสนทนา</h1>
      {!hasBackend && <p className="preview-note">โหมดตัวอย่าง · แสดงฉากและการ์ดโดยใช้ข้อมูลจำลอง</p>}
      <form onSubmit={event => { event.preventDefault(); void join() }}>
        <fieldset disabled={Boolean(joined) || groupWaiting || busy}>
          <legend>รูปแบบสนทนา</legend>
          <div className="group-choices">
            <label><input type="radio" name="chat-mode" checked={mode === 'pair'} onChange={() => setMode('pair')} /> คู่ · 2 คน</label>
            <label><input type="radio" name="chat-mode" checked={mode === 'group'} disabled={!hasBackend} onChange={() => setMode('group')} /> กลุ่ม</label>
          </div>
        </fieldset>
        {mode === 'group' && <fieldset disabled={groupWaiting || busy}>
          <legend>ขนาดกลุ่ม</legend>
          <div className="group-choices">{[3, 4, 5].map(size =>
            <label key={size}><input type="radio" name="group-size" checked={groupSize === size} onChange={() => setGroupSize(size)} /> {size} คน</label>
          )}</div>
        </fieldset>}
        <fieldset disabled={Boolean(joined) || groupWaiting || busy}>
          <legend>เรื่องที่สนใจ <small>เลือก 1–3 เรื่อง</small></legend>
          <div className="chips">{interests.map(([id, label]) => <label className="topic-option" key={id}>
            <input type="checkbox" checked={topics.includes(id)} disabled={topics.length === 3 && !topics.includes(id)} onChange={() => toggleTopic(id)} />
            <span>{label}</span>
          </label>)}</div>
        </fieldset>
        <fieldset disabled={Boolean(joined) || groupWaiting || busy}>
          <legend>บรรยากาศ</legend>
          <div className="scene-choices">{visibleScenes.map(scene => <label key={scene.id}>
            <input type="radio" name="scene" value={scene.id} checked={location === scene.id} onChange={() => setLocation(scene.id)} />
            <span className={'scene-choice scene-choice-' + scene.id}><span className="scene-icon" aria-hidden="true" /><strong>{scene.name}</strong><small>{scene.note}</small></span>
          </label>)}</div>
        </fieldset>
        {!joined && !groupWaiting && <button className="primary full" disabled={!topics.length || busy}>{!hasBackend ? 'เปิดห้องตัวอย่าง' : mode === 'pair' ? 'หาห้องคู่' : `หากลุ่ม ${groupSize} คน`}</button>}
      </form>
      {groupWaiting && <div className="queue-state">
        <p role="status">กำลังหาห้องกลุ่มในฉากเดียวกัน</p>
        <button disabled={busy} onClick={() => void cancel()}>ยกเลิกการค้นหากลุ่ม</button>
      </div>}
      {joined > 0 && <div className="queue-state"><p role="status">กำลังหาคู่ในฉาก{currentScene.name}</p>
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
  </main></div>
}
