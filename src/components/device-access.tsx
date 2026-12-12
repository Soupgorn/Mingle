'use client'

import { useEffect, useState, type ReactNode } from 'react'

function isPhoneOrTablet() {
  const userAgent = navigator.userAgent
  const isIPadDesktopMode = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(userAgent) || isIPadDesktopMode
}

export function DeviceAccess({ children }: { children: ReactNode }) {
  const [blocked, setBlocked] = useState<boolean | null>(null)

  useEffect(() => {
    const narrowViewport = window.matchMedia('(max-width: 743px)')
    const updateAccess = () => setBlocked(isPhoneOrTablet() || narrowViewport.matches)
    updateAccess()
    narrowViewport.addEventListener('change', updateAccess)
    return () => narrowViewport.removeEventListener('change', updateAccess)
  }, [])

  if (blocked === null) return <main className="device-checking" role="status">กำลังตรวจสอบอุปกรณ์…</main>
  if (blocked) return <main className="device-notice" aria-labelledby="device-notice-title">
    <div className="brand"><span aria-hidden="true">✿</span> mingle</div>
    <h1 id="device-notice-title">เปิด mingle บนคอมพิวเตอร์</h1>
    <p>mingle ใช้งานได้บนคอมพิวเตอร์เท่านั้น โปรดเปิดเว็บไซต์นี้บนคอมพิวเตอร์เพื่อเริ่มสนทนา</p>
  </main>
  return <div className="desktop-shell">{children}</div>
}
