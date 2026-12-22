'use client'

import { CharacterSkeleton, Skeleton } from '../skeleton'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Character, TopBar } from './visuals'
import { defaultRegistrationAvatar } from '../../lib/client/registration-assets'
import { interests, legacyScenes, readOutfit, sceneDetails, scenes, type Avatar, type Profile } from '../../lib/client/model'
import { api, browserClient, errorMessage, hasBackend, tabId } from '../../lib/client/supabase'

type QueueResult = { status: 'waiting' | 'matched'; roomId?: string }
type FoundRoom = { id: string; location: string; interests: string[]; a_alias: string; b_alias: string; a_avatar: Avatar | null; b_avatar: Avatar | null }
// Set to true to let people start group chats again. Anyone already waiting or in a group still gets through.
const groupChatOpen: boolean = false

type GroupState = { status: 'idle' | 'waiting' | 'matched'; roomId?: string; size?: number; location?: string }
type DailyQuest = { own: boolean; peer: boolean; complete: boolean; claimed: boolean; reward: number }

const sceneNotes: Record<string, string> = {
  garden: 'คุยไปเรื่อยๆ', cafe: 'อยากรู้จัก', football: 'คุยเล่นขำๆ', sea: 'อยากเล่า',
}
const lobbyScenes = [scenes[1], scenes[0], scenes[2], scenes[3]]

export function Lobby() {
  const router = useRouter()
  const activeUserId = useRef<string | null>(null)
  const pairQueueActive = useRef(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [homeScene, setHomeScene] = useState('living-room')
  const [outfit, setOutfit] = useState<Avatar | null>(null)
  const [authReady, setAuthReady] = useState(!hasBackend)
  const [initializing, setInitializing] = useState(hasBackend)
  const [sessionReady, setSessionReady] = useState(!hasBackend)
  const [profileError, setProfileError] = useState(false)
  const [checked, setChecked] = useState(false)
  const [location, setLocation] = useState<string>('cafe')
  const [topics, setTopics] = useState<string[]>([])
  const [joined, setJoined] = useState(0)
  const [foundRoomId, setFoundRoomId] = useState('')
  const [foundRoom, setFoundRoom] = useState<FoundRoom | null>(null)
  const [foundSlot, setFoundSlot] = useState<'a' | 'b'>('a')
  const [foundCountdown, setFoundCountdown] = useState(5)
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
  const [balanceLoading, setBalanceLoading] = useState(hasBackend)
  const [balanceError, setBalanceError] = useState(false)
  const [questLoading, setQuestLoading] = useState(hasBackend)
  const [questError, setQuestError] = useState(false)

  const profileId = profile?.id
  useEffect(() => {
    let scene = 'living-room'
    try {
      if (profileId && localStorage.getItem(`mingle-home-scene:${profileId}`) === 'cafe') scene = 'cafe'
    } catch {}
    setHomeScene(scene)
  }, [profileId])

  useEffect(() => {
    let alive = true
    const savedOutfit = readOutfit()
    let profileAvatar = savedOutfit
    try {
      if (!localStorage.getItem('mingle-outfit')) profileAvatar = defaultRegistrationAvatar
    } catch { profileAvatar = defaultRegistrationAvatar }
    if (!hasBackend) setOutfit(profileAvatar)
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
      if (alive) setAuthReady(true)
      if (!data.user) {
        router.replace('/')
        return
      }
      const profileRequest = api<{ profile: Profile }>('profile/init', { avatar: profileAvatar })
        .then(({ profile }) => {
          if (alive) {
            activeUserId.current = profile.id
            setBalance(null)
            setDailyQuest(null)
            setProfile(profile)
            setProfileError(false)
            try { localStorage.removeItem('mingle-outfit') } catch {}
          }
          return profile
        })
        .catch(problem => {
          if (alive) { setProfileError(true); setError(errorMessage(problem)) }
          return null
        })
      const sessionRequest = api('session', { tabId: tabId() })
        .then(() => { if (alive) setSessionReady(true) })
        .catch(problem => {
          if (alive) { setSessionReady(false); setError(errorMessage(problem)) }
        })
      const profile = await profileRequest
      await sessionRequest
      if (profile?.age_confirmed_at) void loadBalance(profile.id)
      else if (alive) setBalanceLoading(false)
      if (alive && profile?.age_confirmed_at && new URLSearchParams(window.location.search).has('again')) {
        const choices = JSON.parse(sessionStorage.getItem('mingle-choices') ?? 'null')
        if (choices && [...scenes, ...legacyScenes].some(scene => scene.id === choices.location) && choices.topics?.length) {
          pairQueueActive.current = true
          const result = await api<QueueResult>('queue/join', { location: choices.location, interests: choices.topics })
          if (!alive) return
          if (result.status === 'matched' && result.roomId) setFoundRoomId(result.roomId)
          else setJoined(Date.now())
        }
        window.history.replaceState(null, '', '/lobby')
      }
    }
    void initialize().catch(problem => { if (alive) { setError(errorMessage(problem)); setBalanceLoading(false) } })
      .finally(() => { if (alive) { setAuthReady(true); setInitializing(false) } })
    return () => { alive = false }
  }, [router])

  async function loadBalance(userId = activeUserId.current) {
    if (!hasBackend) return
    setBalanceLoading(true)
    setBalanceError(false)
    try {
      const wallet = await api<{ balance: number }>('shop')
      if (userId !== activeUserId.current) return
      setBalance(wallet.balance)
      setBalanceError(false)
    } catch {
      if (userId !== activeUserId.current) return
      setBalanceError(true)
    } finally {
      if (userId === activeUserId.current) setBalanceLoading(false)
    }
  }

  async function loadQuest(userId: string) {
    setQuestLoading(true)
    setQuestError(false)
    try {
      const quest = await api<DailyQuest>('quest/daily')
      if (userId !== activeUserId.current) return
      setDailyQuest(quest)
      setQuestError(false)
      try { sessionStorage.setItem(`mingle-lobby-quest:${userId}`, JSON.stringify(quest)) } catch {}
    } catch {
      if (userId !== activeUserId.current) return
      setQuestError(true)
    } finally {
      if (userId === activeUserId.current) setQuestLoading(false)
    }
  }

  useEffect(() => {
    if (!profile?.age_confirmed_at) return
    const cacheKey = `mingle-lobby-quest:${profile.id}`
    try {
      const cached = sessionStorage.getItem(cacheKey)
      if (cached) setDailyQuest(JSON.parse(cached) as DailyQuest)
    } catch {}
    void loadQuest(profile.id)
  }, [profile])

  useEffect(() => {
    if (!profile?.age_confirmed_at) return
    const client = browserClient()
    let active = true
    async function findRoom() {
      const { data } = await client.from('room_members').select('room_id').eq('user_id', profile!.id).is('left_at', null).limit(1).maybeSingle()
      if (!active || !data?.room_id) return
      if (pairQueueActive.current) setFoundRoomId(data.room_id)
      else router.replace('/chat/' + data.room_id)
    }

    const rooms = client.channel('mingle-lobby-' + profile.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_members', filter: 'user_id=eq.' + profile.id }, ({ new: row }) => {
        if (!row.room_id) return
        if (pairQueueActive.current) setFoundRoomId(row.room_id)
        else router.replace('/chat/' + row.room_id)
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
    const poll = window.setInterval(() => { if (pairQueueActive.current) void findRoom() }, 2500)
    return () => { active = false; clearInterval(poll); void client.removeChannel(rooms) }
  }, [profile, router])

  useEffect(() => {
    if (!foundRoomId) { setFoundRoom(null); return }
    const client = browserClient()
    let active = true
    const timer = window.setInterval(() => setFoundCountdown(value => Math.max(0, value - 1)), 1000)
    setFoundCountdown(5)
    void client.auth.getUser().then(async ({ data: auth }) => {
      if (!auth.user) return
      const [roomResult, memberResult] = await Promise.all([
        client.from('rooms').select('id,location,interests,a_alias,b_alias,a_avatar,b_avatar').eq('id', foundRoomId).maybeSingle(),
        client.from('room_members').select('slot').eq('room_id', foundRoomId).eq('user_id', auth.user.id).maybeSingle(),
      ])
      if (active && roomResult.data && memberResult.data?.slot) {
        setFoundSlot(memberResult.data.slot)
        setFoundRoom(roomResult.data as FoundRoom)
      }
    })
    return () => { active = false; clearInterval(timer) }
  }, [foundRoomId])

  useEffect(() => {
    if (foundRoomId && foundCountdown === 0 && !busy) router.replace('/chat/' + foundRoomId)
  }, [busy, foundCountdown, foundRoomId, router])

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
    if (!joined || !hasBackend || foundRoomId) return
    let active = true
    let updated = 0
    let lastHeartbeat = 0
    async function tick() {
      const seconds = Math.floor((Date.now() - joined) / 1000)
      setElapsed(seconds)
      if (seconds >= 120) {
        active = false
        await api('queue/leave', {}).catch(() => {})
        pairQueueActive.current = false
        setJoined(0)
        setNotice('ยังไม่พบคู่ที่จับได้ในฉากนี้ ลองอีกครั้งได้เลย')
        return
      }
      if (seconds - lastHeartbeat >= 8) {
        lastHeartbeat = seconds
        await api('heartbeat', {}).catch(() => {})
      }
      if (seconds >= 15 && seconds - updated >= 3 && active) {
        updated = seconds
        const incoming = await api<{ counts: Record<string, number> }>('queue/counts').catch(() => null)
        if (active && incoming) setCounts(incoming.counts)
      }
    }
    const clock = window.setInterval(() => { if (active) void tick() }, 1000)
    return () => { active = false; clearInterval(clock) }
  }, [joined, foundRoomId])

  function toggleTopic(topic: string) {
    if (topics.includes(topic)) setTopics(topics.filter(value => value !== topic))
    else if (topics.length < 3) setTopics([...topics, topic])
  }

  async function confirmAge() {
    setBusy(true)
    setError('')
    try {
      const { profile: confirmed } = await api<{ profile: Profile }>('profile/age', {})
      setProfile(confirmed)
      void loadBalance(confirmed.id)
    }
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
      pairQueueActive.current = true
      const result = move ? await api<QueueResult>('queue/move', { location: move })
        : await api<QueueResult>('queue/join', { location, interests: topics })
      if (result.status === 'matched' && result.roomId) {
        setFoundRoomId(result.roomId)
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
      pairQueueActive.current = false
      setGroupWaiting(false)
      setJoined(0)
      setCounts({})
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  async function declineFoundMatch() {
    if (!foundRoomId) return
    setBusy(true)
    try {
      await api('room/leave', { roomId: foundRoomId })
      setFoundRoomId('')
      setFoundRoom(null)
      pairQueueActive.current = true
      const result = await api<QueueResult>('queue/join', { location: foundRoom?.location ?? location, interests: topics })
      if (result.status === 'matched' && result.roomId) setFoundRoomId(result.roomId)
      else { setJoined(Date.now()); setElapsed(0) }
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
  const visibleScenes = scenes.some(scene => scene.id === location) ? lobbyScenes : [...lobbyScenes, currentScene]
  const alternate = [...scenes].filter(scene => scene.id !== location && (counts[scene.id] ?? 0) > 0)
    .sort((a, b) => counts[b.id] - counts[a.id])[0]

  if (foundRoomId && foundRoom) {
    const mineIsA = foundSlot === 'a'
    const myAlias = mineIsA ? foundRoom.a_alias : foundRoom.b_alias
    const peerAlias = mineIsA ? foundRoom.b_alias : foundRoom.a_alias
    const myAvatar = profile?.avatar ?? (mineIsA ? foundRoom.a_avatar : foundRoom.b_avatar)
    const peerAvatar = mineIsA ? foundRoom.b_avatar : foundRoom.a_avatar
    return <div className="chat-flow-page"><TopBar variant="chat" balance={balance} balanceLoading={balanceLoading} balanceError={balanceError} onRetryBalance={() => profile && loadBalance(profile.id)} /><main className="chat-flow-stage found-stage">
      <section className="found-scene"><div className="found-scene-art" aria-hidden="true" /><div className="found-arrival">{peerAlias} มาถึงแล้ว!</div><div className={'found-person found-peer ' + (peerAvatar?.base === 'female' ? 'avatar-female' : 'avatar-male')}><Character name={peerAlias} avatar={peerAvatar} /></div><div className={'found-person found-mine ' + (myAvatar?.base === 'female' ? 'avatar-female' : 'avatar-male')}><Character name={myAlias + ' (เรา)'} avatar={myAvatar} /></div></section>
      <section className="found-panel"><p className="chat-eyebrow">จับคู่สำเร็จ</p><h1>เจอเพื่อนคุยแล้ว!</h1><p className="found-subtitle">สนใจเรื่องเดียวกันเลย</p>
        <div className="found-partner"><span className="found-thumb"><Character small name="" avatar={peerAvatar} /></span><strong>{peerAlias}</strong><div className="found-interest">{foundRoom.interests?.slice(0, 3).map(topic => <span key={topic}>{interests.find(([id]) => id === topic)?.[1] ?? topic}</span>)}</div></div>
        <p className="found-meta">{sceneDetails(foundRoom.location)?.name ?? foundRoom.location} · คุย 2 คน</p><p className="found-meta">มีการ์ดคำถามให้ในห้อง</p>
        <p className="found-countdown" role="status">อีก {foundCountdown} วินาทีเข้าห้อง ยกเลิกได้นะ</p>
        <div className="found-actions"><button type="button" className="chat-button-secondary" disabled={busy} onClick={() => void declineFoundMatch()}>ยังก่อน</button><button type="button" className="chat-button-primary" disabled={busy} onClick={() => router.replace('/chat/' + foundRoomId)}>เข้าห้องคุย</button></div>
      </section></main></div>
  }

  if (joined > 0 && mode === 'pair') return <div className="chat-flow-page"><TopBar variant="chat" balance={balance} balanceLoading={balanceLoading} balanceError={balanceError} onRetryBalance={() => profile && loadBalance(profile.id)} /><main className="chat-flow-stage matching-stage">
    <section className="matching-scene"><img className="matching-cafe-art" src="/assets/chat/cafe-scene.svg" alt="ฉากคาเฟ่ mingle" /><div className="matching-status-card"><span className="matching-status-dots"><i /><i /><i /></span><strong>แป๊ปนึงนะ ใกล้เจอคนแล้ว</strong></div><div className={'matching-avatar ' + (profile?.avatar?.base === 'female' ? 'avatar-female' : 'avatar-male')}><Character name={profile?.alias ?? 'ตัวละครของคุณ'} avatar={profile?.avatar ?? outfit} /></div><div className="empty-seat"><strong>ที่นั่งรอเพื่อนคุย</strong><span /></div><span className="matching-location">{currentScene.icon} {currentScene.name} · คุยทั่วไป · คุย 2 คน</span></section>
    <section className="matching-panel"><p className="chat-eyebrow">mingle</p><h1>หาคนมาคุยกัน</h1><p className="matching-subtitle">ใช้เวลาประมาณ 1–2 นาที ถ้าจะขยายตัวเลือก จะถามก่อนเสมอ</p>
      <div className="matching-summary"><div><span>เรื่องที่สนใจ</span><strong>{topics.map(topic => interests.find(([id]) => id === topic)?.[1] ?? topic).join(' · ')}</strong></div><div><span>สถานที่</span><strong>{currentScene.name}</strong></div><div><span>คุยกี่คน</span><strong>คุย 2 คน</strong></div><div><span>รอมาแล้ว</span><strong>{String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}</strong></div></div>
      <div className="matching-mascot"><img src="/assets/chat/mascot.svg" alt="" /><p>ระหว่างรอ ยืดเส้นยืดสายได้เลย</p></div>
      {alternate && !dismissMove && <div className="matching-move"><p>มี {counts[alternate.id]} คนรอที่{alternate.name} ต้องการย้ายฉากไหม?</p><button type="button" className="chat-button-secondary" disabled={busy} onClick={() => void join(alternate.id)}>ย้ายฉาก</button><button type="button" className="chat-button-secondary" onClick={() => setDismissMove(true)}>รอที่เดิม</button></div>}
      {alternate && dismissMove && <button type="button" className="matching-other-scenes" onClick={() => setDismissMove(false)}>ดูตัวเลือกฉากอื่น</button>}
      {error && <p className="error" role="alert">{error}</p>}<div className="matching-actions"><button type="button" className="chat-button-secondary" disabled={busy} onClick={() => { void cancel().then(() => setNotice('เลือกเรื่องที่อยากคุยได้เลย')) }}>เปลี่ยนใจ</button><button type="button" className="chat-button-danger" disabled={busy} onClick={() => void cancel()}>ไว้ก่อน</button></div>
      {notice && <p className="matching-notice" role="status">{notice}</p>}
    </section></main></div>

  if (profile && !profile.age_confirmed_at) return <div className="lobby-screen"><TopBar variant="lobby" balance={balance} balanceLoading={balanceLoading} balanceError={balanceError} onRetryBalance={() => loadBalance(profile.id)} /><main className="shell paper standalone">
    <h1>ยืนยันอายุก่อนเริ่มแชต</h1>
    <p>ระบบใช้ AI ช่วยคิดการ์ดคำถาม คุณปิด AI ได้ในหน้าตั้งค่า อ่านเพิ่มเติมใน <Link href="/terms">ข้อกำหนดและความเป็นส่วนตัว</Link></p>
    <form onSubmit={event => { event.preventDefault(); if (checked) void confirmAge() }}>
      <label className="checkbox"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} required /> ฉันอายุ 18 ปีขึ้นไป</label>
      <button className="primary" disabled={!checked || busy}>เข้าห้องรับรอง</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
  </main></div>

  const loadingCharacter = initializing && !profile && !profileError

  return <div className="lobby-screen"><TopBar variant="lobby" balance={balance} balanceLoading={balanceLoading} balanceError={balanceError} onRetryBalance={() => profile && loadBalance(profile.id)} /><main className="lobby-layout">
    <section className={'lobby-room scene-' + location} aria-label={`ห้อง${currentScene.name}`}>
      <div className="lobby-room-art" data-home-scene={homeScene} aria-hidden="true" />
      {loadingCharacter && <>
        <p className="visually-hidden" role="status">กำลังโหลดตัวละคร…</p>
        <div className="lobby-room-character" aria-hidden="true">
          <div className="lobby-character lobby-character-skeleton">
            <CharacterSkeleton />
            <div className="lobby-character-label"><Skeleton width={96} height={45} /><Skeleton width={44} height={44} /></div>
          </div>
        </div>
      </>}
      {(hasBackend ? profile !== null : outfit !== null) && (
        <div className="lobby-room-character">
          <Character lobby skeleton name={profile?.alias ?? 'ตัวละครของคุณ'} avatar={profile?.avatar ?? outfit} />
        </div>
      )}
      <div className="lobby-shortcuts" aria-label="ทางลัด">
        <Link href="/settings?tab=wardrobe" className="shortcut wardrobe-shortcut"><span aria-hidden="true" />ตู้เสื้อผ้า</Link>
        <Link href="/shop" className="shortcut shop-shortcut"><span aria-hidden="true" />ร้านค้า</Link>
      </div>
      {(profile?.age_confirmed_at || loadingCharacter) && (dailyQuest || questLoading || questError) && <aside className="lobby-quest" aria-label="ภารกิจวันนี้">
        {dailyQuest ? <>
          <h2>ภารกิจวันนี้</h2>
          <strong className="lobby-quest-reward"><span className="quest-coin" aria-hidden="true" />+{dailyQuest.reward}</strong>
          {dailyQuest.claimed ? <p role="status">รับรางวัลวันนี้แล้ว · <Link href="/shop">ไปร้านค้า</Link></p>
            : dailyQuest.complete ? <button disabled={claimingQuest} onClick={() => void claimDailyQuest()}>{claimingQuest ? 'กำลังรับเหรียญ…' : `รับ ${dailyQuest.reward} เหรียญ`}</button>
              : <><p title={`${dailyQuest.own ? 'คุณส่งข้อความแล้ว' : 'รอคุณส่งข้อความ'} · ${dailyQuest.peer ? 'คู่สนทนาส่งข้อความแล้ว' : 'รอคู่สนทนาส่งข้อความ'}`}>คุยกันครบทั้งคู่</p><strong>{Number(dailyQuest.own) + Number(dailyQuest.peer)}/2</strong></>}
        </> : <div className="lobby-quest-skeleton" aria-label={questError ? 'โหลดเควสไม่สำเร็จ' : 'กำลังโหลดเควส'}>
          <span /><span /><span />{questError && <button type="button" onClick={() => profile && void loadQuest(profile.id)}>ลองโหลดเควสอีกครั้ง</button>}
        </div>}
      </aside>}
    </section>
    <section className="paper lobby-panel" id="conversation">
      <h1>หาเรื่องคุยกันไหม</h1>
      <p className="lobby-panel-intro">เลือกเรื่องที่อยากคุยได้เลย</p>
      {!hasBackend && <p className="preview-note">โหมดตัวอย่าง · แสดงฉากและการ์ดโดยใช้ข้อมูลจำลอง</p>}
      {hasBackend && (profileError || (!initializing && !sessionReady && profile) || (authReady && !profile && error)) && <p className="error" role="alert">
        {error || 'เตรียมข้อมูลห้องรับรองไม่สำเร็จ'} <button type="button" onClick={() => window.location.reload()}>ลองอีกครั้ง</button>
      </p>}
      <form onSubmit={event => { event.preventDefault(); void join() }}>
        <fieldset className="lobby-topics" disabled={Boolean(joined) || groupWaiting || busy}>
          <legend>เรื่องที่สนใจ <small>เลือก 1–3 เรื่อง</small></legend>
          <div className="chips">{interests.map(([id, label]) => <label className="topic-option" key={id}>
            <input type="checkbox" checked={topics.includes(id)} disabled={topics.length === 3 && !topics.includes(id)} onChange={() => toggleTopic(id)} />
            <span>{label}</span>
          </label>)}</div>
        </fieldset>
        <fieldset className="lobby-scenes" disabled={Boolean(joined) || groupWaiting || busy}>
          <legend>วันนี้อยากคุยแบบไหน</legend>
          <div className="scene-choices">{visibleScenes.map(scene => <label key={scene.id}>
            <input type="radio" name="scene" value={scene.id} checked={location === scene.id} onChange={() => setLocation(scene.id)} />
            <span className={'scene-choice scene-choice-' + scene.id}><span className="scene-icon" aria-hidden="true" /><strong>{scene.name}</strong><small>{sceneNotes[scene.id] ?? scene.note}</small></span>
          </label>)}</div>
        </fieldset>
        <fieldset className="lobby-mode" disabled={Boolean(joined) || groupWaiting || busy}>
          <legend>คุยกี่คน</legend>
          <div className="group-choices">
            <label><input type="radio" name="chat-mode" checked={mode === 'pair'} onChange={() => setMode('pair')} /><span className="lobby-mode-icons" aria-hidden="true"><i /><i /></span>คุย 2 คน</label>
            <label><input type="radio" name="chat-mode" checked={mode === 'group'} disabled={!hasBackend || !groupChatOpen} onChange={() => setMode('group')} /><span className="lobby-mode-icons" aria-hidden="true"><i /><i /><i /></span>คุยเป็นวง 3–5 คน{!groupChatOpen && <span className="lobby-mode-soon">เร็ว ๆ นี้</span>}</label>
          </div>
        </fieldset>
        {mode === 'group' && <fieldset className="lobby-group-size" disabled={groupWaiting || busy}>
          <legend>ขนาดกลุ่ม</legend>
          <div className="group-choices">{[3, 4, 5].map(size =>
            <label key={size}><input type="radio" name="group-size" checked={groupSize === size} onChange={() => setGroupSize(size)} /> {size} คน</label>
          )}</div>
        </fieldset>}
        {!joined && !groupWaiting && <button className="primary full lobby-match" disabled={!topics.length || busy || (hasBackend && (!authReady || !sessionReady || !profile?.age_confirmed_at || profileError))}>{!hasBackend ? 'เปิดห้องตัวอย่าง' : mode === 'pair' ? 'หาคนคุยเลย' : `หากลุ่ม ${groupSize} คน`}</button>}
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
  </main><footer className="lobby-footer"><Link href="/terms">ข้อกำหนดและความเป็นส่วนตัว</Link></footer></div>
}
