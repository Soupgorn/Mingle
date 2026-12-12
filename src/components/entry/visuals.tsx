import Link from 'next/link'
import type { Avatar } from '../../lib/client/model'

export function TopBar({ variant, balance }: { variant?: 'lobby'; balance?: number | null }) {
  const lobby = variant === 'lobby'
  return <header className={'topbar' + (lobby ? ' lobby-topbar' : '')}>
    <Link href="/" className="brand" aria-label="mingle หน้าหลัก">
      {lobby ? <span aria-hidden="true" className="brand-dot" /> : <span aria-hidden="true">✿</span>} mingle
    </Link>
    {lobby && <Link className="lobby-balance" href="/shop" aria-label={`ยอดเหรียญ ${balance ?? '—'} ไปที่ร้านค้า`}>
      <span aria-hidden="true" className="balance-coin" />
      <span>{balance ?? '—'} <small>เหรียญ</small></span>
    </Link>}
    <nav aria-label="เมนูหลัก"><Link href="/shop">ร้านค้า</Link><Link href="/settings">ตั้งค่า</Link><Link href="/terms">ข้อกำหนด</Link></nav>
  </header>
}

export function Character({ name, avatar, small = false }: { name: string; avatar: Avatar | null; small?: boolean }) {
  const tone = avatar?.outfit?.slice(-1) ?? '1'
  const frame = avatar?.frame?.slice(-1) ?? '0'
  return <div className={'character frame-' + frame + (small ? ' mini' : '')}>
    <div className={'buddy tone-' + tone} aria-hidden="true">
      {avatar?.hat && <span className="buddy-hat">{avatar.hat.endsWith('2') ? '✦' : avatar.hat.endsWith('3') ? '☾' : '✿'}</span>}
      <span className="buddy-face"><i /><i /><b /></span>
      <span className="buddy-body"><span>✦</span></span>
      <span className="buddy-feet" />
    </div>
    <strong>{name}</strong>
  </div>
}
