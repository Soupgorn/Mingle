import Link from 'next/link'
import type { Avatar } from '../../lib/client/model'
import { isRegistrationBase, registrationLayers } from '../../lib/client/registration-assets'

export function TopBar({ variant, balance, balanceLoading, balanceError, onRetryBalance }: {
  variant?: 'lobby'
  balance?: number | null
  balanceLoading?: boolean
  balanceError?: boolean
  onRetryBalance?: () => void
}) {
  const lobby = variant === 'lobby'
  return <header className={'topbar' + (lobby ? ' lobby-topbar' : '')}>
    <Link href="/" className="brand" aria-label="mingle หน้าหลัก">
      {lobby ? <span aria-hidden="true" className="brand-dot" /> : <span aria-hidden="true">✿</span>} mingle
    </Link>
    {lobby && <div className="lobby-balance-wrap">
      <Link className="lobby-balance" href="/shop" aria-label={`ยอดเหรียญ ${balance ?? 'กำลังโหลด'} ไปที่ร้านค้า`}>
        <span aria-hidden="true" className="balance-coin" />
        {balanceLoading && balance == null ? <span className="lobby-balance-skeleton" aria-hidden="true" />
          : <span>{balance ?? '—'} <small>เหรียญ</small></span>}
      </Link>
      {balanceError && <button type="button" className="lobby-balance-retry" onClick={onRetryBalance}>ลองอีกครั้ง</button>}
    </div>}
    <nav aria-label="เมนูหลัก"><Link href="/shop">ร้านค้า</Link><Link href="/settings">ตั้งค่า</Link><Link href="/terms">ข้อกำหนด</Link></nav>
  </header>
}

export function Character({ name, avatar, small = false }: { name: string; avatar: Avatar | null; small?: boolean }) {
  const tone = avatar?.outfit?.slice(-1) ?? '1'
  const frame = avatar?.frame === 'frame-sunset' ? '2' : avatar?.frame?.slice(-1) ?? '0'
  const base = isRegistrationBase(avatar?.base) ? avatar.base : null
  const layers = base ? registrationLayers(base, {
    top: avatar?.starterTop ?? (base === 'male' ? 'ocean-tshirt' : undefined),
    bottom: avatar?.starterBottom ?? (base === 'male' ? 'sport-shorts' : undefined),
    shoes: avatar?.starterShoes,
  }) : null
  return <div className={'character frame-' + frame + (small ? ' mini' : '')}>
    <div className={'buddy tone-' + tone + (layers ? ' buddy-registration' : '')} aria-hidden="true">
      {avatar?.hat && <span className="buddy-hat">{avatar.hat === 'hat-star' ? '★' : avatar.hat.endsWith('2') ? '✦' : avatar.hat.endsWith('3') ? '☾' : '✿'}</span>}
      {layers ? layers.map(path => (
        // Layer these same-origin SVGs on their shared canvas.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={path} src={path} alt="" width={152} height={238}
          style={{ position: 'absolute', inset: 0, objectFit: 'fill' }} draggable={false} />
      )) : <>
        <span className="buddy-face"><i /><i /><b /></span>
        <span className="buddy-body"><span>✦</span></span>
        <span className="buddy-feet" />
      </>}
    </div>
    <strong>{name}</strong>
  </div>
}
