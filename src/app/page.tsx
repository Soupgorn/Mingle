'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Character, TopBar } from '../components/entry/visuals'
import { previewAvatar, readOutfit } from '../lib/client/model'
import { browserClient, hasBackend } from '../lib/client/supabase'

export default function Home() {
  const [avatar, setAvatar] = useState(previewAvatar)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { setAvatar(readOutfit() as typeof previewAvatar) }, [])

  function dress(slot: 'hat' | 'outfit', index: number) {
    const changed = { ...avatar, [slot]: slot + '-' + index }
    setAvatar(changed)
    localStorage.setItem('mingle-outfit', JSON.stringify(changed))
  }

  async function signIn() {
    setBusy(true)
    setError('')
    try {
      const supabase = browserClient()
      const { data } = await supabase.auth.getUser()
      if (data.user) {
        window.location.assign('/lobby')
        return
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + '/auth/callback' },
      })
      if (error) throw error
    } catch {
      setError('เปิดการเข้าสู่ระบบไม่ได้ ลองอีกครั้ง')
      setBusy(false)
    }
  }

  return <><TopBar /><main className="shell hero">
    <section className="hero-copy">
      <h1>ลองคุย<br />กันดู<span>!</span></h1>
      <p>เลือกบรรยากาศที่ชอบ แล้วเจอเพื่อนคุยใหม่แบบตัวต่อตัว</p>
      {hasBackend ? <button className="primary" onClick={signIn} disabled={busy}>{busy ? 'กำลังเปิด Google…' : 'เข้าสู่ระบบด้วย Google'}</button>
        : <Link className="primary" href="/lobby?preview=1">ลองดูตัวอย่าง</Link>}
      <p className="hint">{hasBackend ? 'สำหรับผู้ใช้อายุ 18 ปีขึ้นไป' : 'โหมดตัวอย่างยังไม่เชื่อมต่อการจับคู่จริง'}</p>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
    <section className="stage home-stage" aria-label="แต่งอวาตาร์">
      <div className="stage-decoration" aria-hidden="true">✦</div>
      <Character name="ตัวละครของคุณ" avatar={avatar} />
      <div className="dress">
        <div><span>หมวก</span>{[1, 2, 3].map(index => <button key={index} aria-label={'หมวกแบบ ' + index} aria-pressed={avatar.hat === 'hat-' + index} onClick={() => dress('hat', index)}>{['✿', '✦', '☾'][index - 1]}</button>)}</div>
        <div><span>ชุด</span>{[1, 2, 3].map(index => <button key={index} className={'swatch tone-' + index} aria-label={'ชุดสี ' + index} aria-pressed={avatar.outfit === 'outfit-' + index} onClick={() => dress('outfit', index)} />)}</div>
      </div>
    </section>
  </main></>
}
