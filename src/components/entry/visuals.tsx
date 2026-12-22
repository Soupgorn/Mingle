'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CharacterSkeleton } from '../skeleton'
import type { Avatar } from '../../lib/client/model'
import { defaultRegistrationAvatar, isRegistrationBase, registrationLayers } from '../../lib/client/registration-assets'
import { shopCatalog } from '../../lib/shop-catalog'

export function TopBar({ variant, balance, balanceLoading, balanceError, onRetryBalance }: {
  variant?: 'lobby' | 'chat' | 'shop'
  balance?: number | null
  balanceLoading?: boolean
  balanceError?: boolean
  onRetryBalance?: () => void
}) {
  const lobby = variant === 'lobby'
  const chat = variant === 'chat'
  const shop = variant === 'shop'
  const designed = lobby || chat || shop
  return <header className={'topbar' + (designed ? ' lobby-topbar' : '') + (chat ? ' chat-topbar' : '')}>
    <Link href={designed ? '/lobby' : '/'} className="brand" aria-label="mingle หน้าหลัก">
      {designed ? <>mingle<span aria-hidden="true" className="brand-dot" /></> : <><span aria-hidden="true">✿</span> mingle</>}
    </Link>
    {designed && <nav aria-label="เมนูหลัก">
      <Link href="/lobby" aria-current={lobby ? 'page' : undefined}>บ้าน</Link><Link href="/lobby#conversation" aria-current={chat ? 'page' : undefined}>คุย</Link>
      <span aria-disabled="true" title="เร็ว ๆ นี้">เพื่อน</span><Link href="/shop" aria-current={shop ? 'page' : undefined}>ร้านค้า</Link><Link href="/settings">ห้องเรา</Link>
    </nav>}
    {designed && <div className="lobby-balance-wrap">
      <Link className="lobby-balance" href={shop ? '/topup' : '/shop'} aria-label={`ยอดเหรียญ ${balance ?? 'กำลังโหลด'} ไปที่ร้านค้า`}>
        <span aria-hidden="true" className="balance-coin" />
        {balanceLoading && balance == null ? <span className="lobby-balance-skeleton" aria-hidden="true" />
          : <span>{balance?.toLocaleString('th-TH') ?? '—'}</span>}
      </Link>
      {balanceError && <button type="button" className="lobby-balance-retry" onClick={onRetryBalance}>ลองอีกครั้ง</button>}
    </div>}
    {!designed && <nav aria-label="เมนูหลัก"><Link href="/shop">ร้านค้า</Link><Link href="/settings">ตั้งค่า</Link><Link href="/terms">ข้อกำหนด</Link></nav>}
  </header>
}

function HatMark({ hat }: { hat: string }) {
  const entry = shopCatalog.find(item => item.id === hat)
  if (entry) return entry.overlay
    ? <img className="buddy-hat buddy-hat-art" src={entry.overlay} width={120} height={84} alt="" draggable={false} />
    : null
  return <span className="buddy-hat">{hat === 'hat-star' ? '★' : hat.endsWith('2') ? '✦' : hat.endsWith('3') ? '☾' : '✿'}</span>
}

// Avatar art already loaded in this visit, so moving between pages does not show the silhouette again.
const loadedArt = new Set<string>()

export function Character({ name, avatar, small = false, lobby = false, skeleton = false }: { name: string; avatar: Avatar | null; small?: boolean; lobby?: boolean; skeleton?: boolean }) {
  const frame = avatar?.frame === 'frame-sunset' ? '2' : avatar?.frame?.slice(-1) ?? '0'
  const base = isRegistrationBase(avatar?.base) ? avatar.base : defaultRegistrationAvatar.base
  const layers = registrationLayers(base, {
    top: avatar?.starterTop ?? (base === defaultRegistrationAvatar.base ? defaultRegistrationAvatar.starterTop : undefined),
    bottom: avatar?.starterBottom ?? (base === defaultRegistrationAvatar.base ? defaultRegistrationAvatar.starterBottom : undefined),
    shoes: avatar?.starterShoes,
  })
  const [artReady, setArtReady] = useState(() => !skeleton || layers.every(path => loadedArt.has(path)))
  // The layers can change while loading, leaving only art that is already here and no event to wait for.
  if (!artReady && layers.every(path => loadedArt.has(path))) setArtReady(true)
  // A failed file counts as done, so the silhouette never stays forever.
  function settle(path: string) { loadedArt.add(path); if (layers.every(item => loadedArt.has(item))) setArtReady(true) }
  return <div className={'character frame-' + frame + (small ? ' mini' : '') + (lobby ? ' lobby-character' : '')}>
    <div className="buddy buddy-registration" aria-hidden="true">
      {!artReady && <CharacterSkeleton />}
      {artReady && avatar?.hat && <HatMark hat={avatar.hat} />}
      {layers.map(path => (
        // Layer these same-origin SVGs on their shared canvas.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={path} src={path} alt="" width={1254} height={1254} draggable={false}
          style={artReady ? undefined : { visibility: 'hidden' }} onLoad={() => settle(path)} onError={() => settle(path)} />
      ))}
    </div>
    {lobby ? <div className="lobby-character-label"><strong>{name}</strong><span aria-hidden="true" className="lobby-character-smile" /></div> : <strong>{name}</strong>}
  </div>
}
