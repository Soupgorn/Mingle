'use client'

import Link from 'next/link'
import { LoadingScreen } from '../../components/loading-screen'
import { Suspense, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { Character } from '../../components/entry/visuals'
import Wardrobe from '../../components/space/wardrobe'
import { SpaceSkeleton } from '../../components/space/space-skeleton'
import { Skeleton } from '../../components/skeleton'
import Scenes from '../../components/space/scenes'
import { api, browserClient, errorMessage, hasBackend, tabId } from '../../lib/client/supabase'
import { readOutfit, type Avatar, type Profile } from '../../lib/client/model'
import '../../components/space/space.css'

const tabs = [
  ['profile', 'โปรไฟล์ของฉัน', 'profile'],
  ['wardrobe', 'ตู้เสื้อผ้าของฉัน', 'hanger'],
  ['scenes', 'ฉากของฉัน', 'scene'],
  ['settings', 'ตั้งค่า', 'settings'],
] as const
const profileTopics = ['คุยทั่วไป', 'ความรู้สึก', 'ความรัก', 'การเรียน', 'เกม', 'เพลง & หนัง']
const defaultAlias = 'ตัวละครของคุณ'
type PersonalProfile = { alias: string; bio: string; interests: string[] }
const emptyDetails: PersonalProfile = { alias: '', bio: '', interests: [] }

function localProfileKey(profileId: string | undefined) {
  return 'mingle:personal-profile:' + (profileId ?? 'guest')
}

function readDetails(profileId: string | undefined): PersonalProfile {
  try {
    const stored = JSON.parse(localStorage.getItem(localProfileKey(profileId)) ?? 'null')
    if (!stored) return emptyDetails
    return {
      alias: typeof stored.alias === 'string' ? stored.alias : '',
      bio: typeof stored.bio === 'string' ? stored.bio : '',
      interests: profileTopics.filter(topic => Array.isArray(stored.interests) && stored.interests.includes(topic)),
    }
  } catch {
    return emptyDetails
  }
}

export default function SettingsPage() {
  return <Suspense fallback={<LoadingScreen label="กำลังเปิดพื้นที่ของฉัน…" />}><MySpace /></Suspense>
}

function MySpace() {
  const params = useSearchParams()
  const tab = tabs.find(([key]) => key === params.get('tab'))?.[0] ?? 'profile'
  const [profile, setProfile] = useState<Profile | null>(null)
  const [avatar, setAvatar] = useState<Avatar>({})
  const [balance, setBalance] = useState<number | null>(null)
  const [walletLoading, setWalletLoading] = useState(hasBackend)
  const [savedDetails, setSavedDetails] = useState(emptyDetails)
  const [details, setDetails] = useState(emptyDetails)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const savedAvatar = readOutfit()
    setAvatar(savedAvatar)

    function loadDetails(account?: Profile) {
      const stored = readDetails(account?.id)
      const values = { ...stored, alias: account?.alias ?? stored.alias }
      setSavedDetails(values)
      setDetails(values)
    }

    async function initialize() {
      if (!hasBackend) {
        loadDetails()
        setReady(true)
        return
      }
      const { data, error } = await browserClient().auth.getUser()
      if (!active) return
      if (error && error.name !== 'AuthSessionMissingError') throw error
      if (!data.user) {
        loadDetails()
        setWalletLoading(false)
        setReady(true)
        return
      }
      const { profile } = await api<{ profile: Profile }>('profile/init', { avatar: savedAvatar })
      await api('session', { tabId: tabId() })
      if (!active) return
      setProfile(profile)
      setAvatar(profile.avatar ?? {})
      loadDetails(profile)
      setReady(true)
      try { localStorage.removeItem('mingle-outfit') } catch {}
      const wallet = await api<{ balance: number }>('shop').catch(() => null)
      if (active && wallet) setBalance(wallet.balance)
      if (active) setWalletLoading(false)
    }

    void initialize().catch(problem => { if (active) { setError(errorMessage(problem)); setWalletLoading(false) } })
    return () => { active = false }
  }, [])

  const loading = !ready && !error

  async function perform(action: () => Promise<void | false>) {
    if (!ready || busy) return false
    setBusy(true)
    setNotice('')
    setError('')
    try {
      if (await action() === false) return false
      setNotice('บันทึกแล้ว')
      return true
    } catch (problem) {
      setError(errorMessage(problem))
      return false
    } finally {
      setBusy(false)
    }
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void perform(async () => {
      let saved = { ...details, alias: details.alias.trim() }
      if (profile && saved.alias !== profile.alias) {
        const response = await api<{ profile: Profile }>('profile/alias', { alias: saved.alias })
        setProfile(response.profile)
        saved = { ...saved, alias: response.profile.alias }
      }
      try {
        localStorage.setItem(localProfileKey(profile?.id), JSON.stringify(saved))
      } catch {
        if (profile) setSavedDetails(current => ({ ...current, alias: saved.alias }))
        setError(profile
          ? 'ชื่อเล่นในบัญชีพร้อมใช้งาน แต่บันทึกข้อมูลเพิ่มเติมบนเบราว์เซอร์นี้ไม่ได้'
          : 'บันทึกโปรไฟล์บนเบราว์เซอร์นี้ไม่ได้')
        return false
      }
      setDetails(saved)
      setSavedDetails(saved)
    })
  }

  function saveAvatar(avatarPatch: Avatar) {
    return perform(async () => {
      if (profile) {
        const response = await api<{ profile: Profile }>('profile/avatar', { avatarPatch })
        setProfile(response.profile)
        setAvatar(response.profile.avatar ?? {})
      } else {
        const saved = { ...avatar, ...avatarPatch }
        localStorage.setItem('mingle-outfit', JSON.stringify(saved))
        setAvatar(saved)
      }
    })
  }

  function setAi(enabled: boolean) {
    void perform(async () => {
      const response = await api<{ profile: Profile }>('profile/ai', { enabled })
      setProfile(response.profile)
    })
  }

  function signOut() {
    void perform(async () => {
      const { error } = await browserClient().auth.signOut()
      if (error) throw error
      window.location.assign('/')
    })
  }

  function changeTopic(topic: string) {
    setDetails(current => ({
      ...current,
      interests: current.interests.includes(topic)
        ? current.interests.filter(value => value !== topic)
        : [...current.interests, topic],
    }))
  }

  const alias = savedDetails.alias || defaultAlias
  const editingDisabled = busy || !ready

  return <div className={`my-space my-space-${tab}`}>
    <header className="space-topbar">
      <Link href="/lobby" className="space-logo" aria-label="mingle หน้าหลัก">mingle<span /></Link>
      <nav aria-label="เมนูหลัก">
        <Link href="/lobby">{tab === 'wardrobe' ? 'หน้าหลัก' : 'บ้าน'}</Link>
        <Link href="/lobby#conversation">คุย</Link>
        <span aria-disabled="true">เพื่อน</span>
        <Link href="/shop">ร้านค้า</Link>
        <Link href="/settings" aria-current="page">{tab === 'wardrobe' ? 'พื้นที่ของฉัน' : 'ห้องเรา'}</Link>
      </nav>
      <Link href="/topup" className="space-wallet" aria-label={`ยอดเหรียญ ${balance ?? 'กำลังโหลด'} ไปหน้าเติมเหรียญ`}>
        <i aria-hidden="true" />{balance?.toLocaleString('th-TH') ?? (walletLoading ? <Skeleton width={34} height={12} /> : '—')}
      </Link>
    </header>
    <main className={`space-content space-content-${tab}`}>
      <aside className="space-sidebar">
        <div className="space-side-heading">
          <Link href="/lobby">← กลับหน้าแรก</Link>
          <h1>พื้นที่ของฉัน</h1>
        </div>
        <nav aria-label="พื้นที่ของฉัน" className="space-side-menu">
          {tabs.map(([key, label, icon]) => <Link
            key={key} aria-current={tab === key ? 'page' : undefined}
            href={key === 'profile' ? '/settings' : `/settings?tab=${key}`}
          >
            <span className="space-side-icon" style={{ maskImage: `url('/assets/my-space/${icon}.svg')` }} />
            {label}
          </Link>)}
        </nav>
      </aside>

      {loading && <SpaceSkeleton tab={tab} />}
      {!ready && error && <section className="space-panel space-load-error" role="alert"><p>{error}</p><button type="button" className="space-secondary-button" onClick={() => window.location.reload()}>ลองอีกครั้ง</button></section>}
      {ready && tab === 'profile' && <section className="space-panel space-profile" aria-labelledby="space-profile-title">
        <h2 id="space-profile-title">โปรไฟล์เรา</h2>
        <div className="space-portrait" aria-hidden="true"><Character skeleton name={alias} avatar={avatar} /></div>
        <form className="space-profile-form" onSubmit={saveProfile} aria-busy={!ready}>
          <label htmlFor="space-alias">ชื่อเล่น</label>
          <input id="space-alias" value={details.alias} required minLength={2} maxLength={20} disabled={editingDisabled}
            onChange={event => setDetails({ ...details, alias: event.target.value })} />
          <fieldset className="space-profile-interests" disabled={editingDisabled}>
            <legend>เรื่องที่สนใจ</legend>
            <div>{profileTopics.map(topic => <button type="button" key={topic} aria-pressed={details.interests.includes(topic)}
              onClick={() => changeTopic(topic)}>{topic}</button>)}</div>
          </fieldset>
          <label className="space-bio-label" htmlFor="space-bio">แนะนำตัวสั้น ๆ</label>
          <textarea id="space-bio" value={details.bio} maxLength={240} disabled={editingDisabled}
            onChange={event => setDetails({ ...details, bio: event.target.value })} />
          <div className="space-profile-actions">
            <button type="button" className="space-secondary-button" disabled={editingDisabled} onClick={() => {
              setDetails(savedDetails)
              setNotice('')
              setError('')
            }}>ยกเลิก</button>
            <button type="submit" className="space-main-button" disabled={editingDisabled}>บันทึก</button>
          </div>
        </form>
      </section>}

      {ready && tab === 'wardrobe' && <Wardrobe key={profile?.id ?? 'preview'} profileId={profile?.id}
        avatar={avatar} alias={alias} onSaveAvatar={saveAvatar} busy={editingDisabled}
        onEquipAvatar={next => {
          setAvatar(next)
          setProfile(current => current ? { ...current, avatar: next } : current)
        }} />}
      {ready && tab === 'scenes' && <div className="space-scene-state" inert={!ready} aria-busy={!ready}>
        <Scenes key={profile?.id ?? 'preview'} avatar={avatar} alias={alias} profileId={profile?.id} />
      </div>}

      {ready && tab === 'settings' && <section className="space-panel space-account" aria-labelledby="space-account-title">
        <h2 id="space-account-title">ตั้งค่า</h2>
        <p className="space-account-subtitle">บัญชี ความเป็นส่วนตัว และความช่วยเหลือ</p>
        <h3>บัญชี</h3>
        <div className="space-account-group">
          <div><span>อีเมลสำหรับกู้คืนบัญชี</span><span className="space-account-unset">ยังไม่ได้ตั้ง</span></div>
          <button type="button" onClick={() => setNotice('ระบบยังไม่รองรับการเปลี่ยนรหัสผ่านจากหน้านี้')}>
            <span>เปลี่ยนรหัสผ่าน</span><span aria-hidden="true">›</span>
          </button>
        </div>
        {profile && <>
          <h3>การคุย</h3>
          <div className="space-account-group">
            <label className="space-account-switch">
              <span>
                <span id="space-ai-label">ใช้ AI ช่วยคิดการ์ดคำถาม</span>
                <small id="space-ai-note">มีผลตั้งแต่ห้องถัดไป</small>
              </span>
              <input type="checkbox" role="switch" aria-labelledby="space-ai-label" aria-describedby="space-ai-note"
                checked={profile.ai_enabled} disabled={busy} onChange={event => setAi(event.target.checked)} />
            </label>
          </div>
        </>}
        <h3>ช่วยเหลือ</h3>
        <div className="space-account-group">
          <details className="space-help">
            <summary><span>ศูนย์ช่วยเหลือ</span><span aria-hidden="true">›</span></summary>
            <Link href="/terms">อ่านข้อกำหนดการใช้งาน</Link>
          </details>
          <a href="tel:1323"><span>สายด่วนสุขภาพจิต 1323</span><span aria-hidden="true">›</span></a>
        </div>
        <div className="space-account-actions">
          <button className="space-secondary-button" type="button" disabled={!profile || busy} onClick={signOut}>ออกจากระบบ</button>
          <button className="space-delete-button" type="button" onClick={() => setNotice('ระบบยังไม่รองรับการลบบัญชีจากหน้านี้')}>ลบบัญชี</button>
        </div>
      </section>}

      {ready && (notice || error) && <p className="space-feedback" role={error ? 'alert' : 'status'}>{error || notice}</p>}
    </main>
  </div>
}
