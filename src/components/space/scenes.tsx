'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Character } from '../entry/visuals'
import type { Avatar } from '../../lib/client/model'
import { api, hasBackend } from '../../lib/client/supabase'
import { Skeleton } from '../skeleton'
import './panels.css'

const scenes = [
  { id: 'living-room', name: 'ห้องนั่งเล่นอุ่น ๆ', image: '/assets/my-space/living-thumb.svg' },
  { id: 'cafe', name: 'คาเฟ่อบอุ่น', image: '/assets/my-space/cafe-thumb.svg' },
] as const
type Scene = typeof scenes[number]['id']

export default function Scenes({ avatar, alias, profileId }: { avatar: Avatar; alias: string; profileId?: string }) {
  const [cafeOwned, setCafeOwned] = useState(false)
  const [loadingOwned, setLoadingOwned] = useState(Boolean(hasBackend && profileId))
  const [saved, setSaved] = useState<Scene>('living-room')
  const [preview, setPreview] = useState<Scene>('cafe')
  const [notice, setNotice] = useState('')
  const selected = scenes.find(scene => scene.id === preview) ?? scenes[0]
  const owned = preview !== 'cafe' || cafeOwned

  useEffect(() => {
    if (!profileId) return
    let active = true
    let preferred: string | null = null
    try { preferred = localStorage.getItem('mingle-home-scene:' + profileId) } catch {}
    if (hasBackend) void api<{ items?: { id: string; slot: string; owned: boolean }[] }>('shop')
      .then(({ items }) => {
        const ownsCafe = items?.some(item => item.id === 'scene-cafe' && item.slot === 'scene' && item.owned) ?? false
        if (!active) return
        setCafeOwned(ownsCafe)
        if (preferred === 'cafe' && ownsCafe) setSaved('cafe')
      }).catch(() => {}).finally(() => { if (active) setLoadingOwned(false) })
    return () => { active = false }
  }, [profileId])

  function apply() {
    if (!profileId || !owned) return
    try {
      localStorage.setItem('mingle-home-scene:' + profileId, preview)
      setSaved(preview)
      setNotice('บันทึกฉากหน้าบ้านแล้ว')
    } catch {
      setNotice('บันทึกฉากหน้าบ้านบนเบราว์เซอร์นี้ไม่สำเร็จ')
    }
  }

  return <>
    <div className={'space-visual space-visual-scenes space-visual-' + preview} aria-label={selected.name}>
      <span className="space-scene-preview">พรีวิว : {selected.name}</span>
      <div className="space-avatar space-avatar-scenes"><Character lobby skeleton avatar={avatar} name={alias} /></div>
    </div>
    <section className="space-detail space-collection">
      <header className="space-collection-heading"><h2>ฉากเรา</h2><p>เลือกฉากใส่หน้าบ้านได้เลย</p></header>
      <div className="space-item-grid" aria-busy={loadingOwned}>
        {scenes.map(scene => <button className="space-item space-scene-card" type="button" key={scene.id}
          aria-pressed={scene.id === preview} onClick={() => { setPreview(scene.id); setNotice('') }}>
          <span className="space-scene-art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={scene.image} alt="" />
          </span>
          <strong>{scene.name}</strong>
          {loadingOwned ? <Skeleton width={56} height={24} /> : <span className={'space-item-status' + (scene.id === saved ? ' space-item-active' : '')}>{scene.id === saved ? 'ใช้อยู่' : scene.id === 'living-room' || cafeOwned ? 'มีแล้ว' : 'ยังไม่มี'}</span>}
        </button>)}
        <Link className="space-scene-store" href="/shop"><span aria-hidden="true">+</span>ดูฉากเพิ่ม<br />ในร้านค้า</Link>
      </div>
      <p className="space-scene-info">ฉากใช้ได้เฉพาะหน้าบ้าน ส่วนห้องคุยจะเป็นฉากตามสถานที่ที่เลือก</p>
      {notice && <p role="status" className="space-collection-note">{notice}</p>}
      <footer className="space-collection-actions">
        <button type="button" className="space-collection-cancel" onClick={() => { setPreview(saved); setNotice('') }}>ยกเลิก</button>
        <button type="button" className="space-collection-save" disabled={!profileId || !owned || preview === saved} onClick={apply}>ใช้ฉาก{selected.name}</button>
      </footer>
    </section>
  </>
}
