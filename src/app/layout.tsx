import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'mingle — ลองคุยกันดู',
  description: 'เลือกบรรยากาศ แล้วเริ่มคุยตัวต่อตัวกับเพื่อนใหม่',
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="th"><body>
    <div className="desktop-shell">{children}</div>
    <main className="device-notice">
      <div className="brand"><span aria-hidden="true">✿</span> mingle</div>
      <h1>เปิด mingle บน iPad หรือคอมพิวเตอร์</h1>
      <p>ใช้หน้าจอ iPad หรือเดสก์ท็อปเพื่อเลือกฉากและเข้าห้องแชต</p>
    </main>
  </body></html>
}
