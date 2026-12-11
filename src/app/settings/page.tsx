'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Character, TopBar } from '../../components/entry/visuals'
import { api, browserClient, errorMessage, hasBackend, tabId } from '../../lib/client/supabase'
import { readOutfit, type Avatar, type Profile } from '../../lib/client/model'

const slots = [['hat', 'หมวก'], ['outfit', 'ชุด'], ['frame', 'กรอบ'], ['bubble', 'ฟองข้อความ']] as const

export default function SettingsPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [avatar, setAvatar] = useState<Avatar>({})
  const [alias, setAlias] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const saved = readOutfit()
    setAvatar(saved)
    if (hasBackend) void browserClient().auth.getUser().then(async ({ data }) => {
      if (!data.user || !active) return
      const result = await api<{ profile: Profile }>('profile/init', { avatar: saved })
      await api('session', { tabId: tabId() })
      if (active) {
        setProfile(result.profile)
        setAlias(result.profile.alias)
        setAvatar(result.profile.avatar ?? {})
        localStorage.removeItem('mingle-outfit')
      }
    }).catch(problem => { if (active) setError(errorMessage(problem)) })
    return () => { active = false }
  }, [])

  async function save(path: string, value: object) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const { profile } = await api<{ profile: Profile }>(path, value)
      setProfile(profile)
      setAlias(profile.alias)
      setAvatar(profile.avatar ?? {})
      setNotice('บันทึกแล้ว')
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  function change(slot: string, index: number) {
    const updated = { ...avatar, [slot]: slot + '-' + index }
    setAvatar(updated)
    if (!profile) localStorage.setItem('mingle-outfit', JSON.stringify(updated))
  }

  return <><TopBar /><main className="shell pair-layout">
    <section className="stage home-stage"><Character name={profile?.alias ?? 'ตัวละครของคุณ'} avatar={avatar} /></section>
    <section className="paper settings">
      <h1>ตั้งค่า</h1>
      <h2>แต่งอวาตาร์</h2>
      <div className="dress settings-dress">{slots.map(([slot, name]) => <div key={slot}><span>{name}</span>
        {[1, 2, 3].map(index => <button type="button" key={index} className={'swatch tone-' + index}
          aria-label={name + ' แบบ ' + index} aria-pressed={avatar[slot] === slot + '-' + index} onClick={() => change(slot, index)} />)}
      </div>)}</div>
      {profile ? <>
        <button className="primary" type="button" disabled={busy} onClick={() => void save('profile/avatar', { avatar })}>บันทึกอวาตาร์</button>
        <form onSubmit={event => { event.preventDefault(); void save('profile/alias', { alias }) }}>
          <label htmlFor="alias">ชื่อเล่น</label><div className="compose">
            <input id="alias" value={alias} minLength={2} maxLength={20} required onChange={event => setAlias(event.target.value)} />
            <button type="submit" disabled={busy}>บันทึกชื่อ</button>
          </div>
        </form>
        <label className="checkbox"><input type="checkbox" checked={profile.ai_enabled} disabled={busy}
          onChange={event => void save('profile/ai', { enabled: event.target.checked })} /> ใช้ AI ช่วยคิดการ์ดคำถาม</label>
        <p className="hint">การตั้งค่า AI มีผลตั้งแต่ห้องถัดไป</p>
        <button type="button" onClick={() => {
          void browserClient().auth.signOut().then(({ error }) => {
            if (error) throw error
            window.location.assign('/')
          }).catch(problem => setError(errorMessage(problem)))
        }}>ออกจากระบบ</button>
      </> : <p className="hint">ชุดของคุณเก็บอยู่บนเครื่องนี้ <Link href="/">กลับไปหน้าแรก</Link></p>}
      {notice && <p role="status">{notice}</p>}{error && <p role="alert" className="error">{error}</p>}
    </section>
  </main></>
}
