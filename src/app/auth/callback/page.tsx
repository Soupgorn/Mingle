'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { browserClient } from '../../../lib/client/supabase'

export default function Callback() {
  const [failed, setFailed] = useState(false)
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    async function complete() {
      const client = browserClient()
      const code = new URLSearchParams(window.location.search).get('code')
      if (code) {
        const { error } = await client.auth.exchangeCodeForSession(code)
        if (error) {
          const { data } = await client.auth.getSession()
          if (!data.session) throw error
        }
      } else {
        const { data } = await client.auth.getSession()
        if (!data.session) throw new Error('missing-session')
      }
      window.location.replace('/lobby')
    }
    void complete().catch(() => setFailed(true))
  }, [])
  return <main className="shell paper standalone">
    <h1>{failed ? 'เข้าสู่ระบบไม่สำเร็จ' : 'กำลังเข้าสู่ระบบ…'}</h1>
    {failed && <Link href="/">กลับหน้าหลักแล้วลองใหม่</Link>}
  </main>
}
