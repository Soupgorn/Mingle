import Link from 'next/link'
import type { Avatar } from '../../lib/client/model'
import { isRegistrationBase, registrationLayers } from '../../lib/client/registration-assets'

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
  const frame = avatar?.frame === 'frame-sunset' ? '2' : avatar?.frame?.slice(-1) ?? '0'
  const hat = avatar?.hat
  const hatSymbol = hat === 'hat-star' ? '★' : hat?.endsWith('2') ? '✦' : hat?.endsWith('3') ? '☾' : '✿'
  const layers = isRegistrationBase(avatar?.base) ? registrationLayers(avatar.base, {
    top: avatar.starterTop,
    bottom: avatar.starterBottom,
    shoes: avatar.starterShoes,
  }) : null

  return <div className={'character frame-' + frame + (small ? ' mini' : '')}>
    <div className={'buddy tone-' + tone} aria-hidden="true">
      {hat && <span className="buddy-hat">{hatSymbol}</span>}
      {layers ? <>
        {layers.map(path => (
          // Layer these same-origin SVGs on their shared canvas.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={path} src={path} alt="" width={152} height={238}
            style={{ position: 'absolute', inset: 0, objectFit: 'contain' }} draggable={false} />
        ))}
        {avatar?.outfit && <span style={{
          position: 'absolute',
          insetInlineEnd: 10,
          bottom: 12,
          background: 'var(--buddy)',
          color: '#24170f',
          borderRadius: '50%',
          width: 24,
          lineHeight: '24px',
          textAlign: 'center',
        }}>{avatar.outfit === 'outfit-cloud' ? '☁' : '✦'}</span>}
      </> : <>
        <span className="buddy-face"><i /><i /><b /></span>
        <span className="buddy-body"><span>{avatar?.outfit === 'outfit-cloud' ? '☁' : '✦'}</span></span>
        <span className="buddy-feet" />
      </>}
    </div>
    <strong>{name}</strong>
  </div>
}
