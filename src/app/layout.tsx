import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { DeviceAccess } from '../components/device-access'
import './globals.css'
import './loading-screen.css'

export const metadata: Metadata = {
  title: 'mingle — ลองคุยกันดู',
  description: 'เลือกบรรยากาศ แล้วเริ่มคุยตัวต่อตัวกับเพื่อนใหม่',
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="th"><body><DeviceAccess>{children}</DeviceAccess></body></html>
}
