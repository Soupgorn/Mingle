'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Character, TopBar } from '../entry/visuals'
import { CardSkeletons, CharacterSkeleton, Skeleton } from '../skeleton'
import { PurchaseModal } from './purchase-modal'
import { api, browserClient, errorMessage, hasBackend } from '../../lib/client/supabase'
import type { Avatar, Profile } from '../../lib/client/model'
import { type HomeScene, type ShopCard, type ShopItem, type ShopTab, sceneKey, shopCards, shopCatalog, shopTabs } from '../../lib/shop-catalog'
import './shop.css'

type ShopData = { items: ShopItem[]; balance: number }

const sceneImages: Record<HomeScene, string> = {
  cafe: '/assets/my-space/cafe.svg',
  'living-room': '/assets/scenes/lobby/scene-furniture.svg',
}
const insufficientCoins = 'เหรียญไม่พอ กรุณาเติมเหรียญก่อนแลกไอเทม'

function sceneItemId(scene: HomeScene): string {
  return scene === 'cafe' ? 'scene-cafe' : 'scene-living-room'
}

function readAppliedScene(profileId: string): HomeScene {
  try {
    return localStorage.getItem('mingle-home-scene:' + profileId) === 'cafe' ? 'cafe' : 'living-room'
  } catch {
    return 'living-room'
  }
}

export function Shop() {
  const [data, setData] = useState<ShopData | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [applied, setApplied] = useState<HomeScene>('living-room')
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<ShopTab>('head')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<ShopCard | null>(null)
  const [purchaseError, setPurchaseError] = useState('')
  const buyingRef = useRef(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [shop, initialised] = await Promise.all([
        api<ShopData>('shop'),
        api<{ profile: Profile }>('profile/init', {}),
      ])
      setData(shop)
      setProfile(initialised.profile)
      setApplied(readAppliedScene(initialised.profile.id))
      setError('')
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    let active = true
    if (!hasBackend) { setError('ร้านค้าใช้ได้เมื่อเข้าสู่ระบบ'); setLoading(false); return }
    void browserClient().auth.getUser().then(({ data: result }) => {
      if (!active) return
      if (!result.user) { setError('เข้าสู่ระบบเพื่อดูร้านค้าและยอดเหรียญ'); setLoading(false); return }
      void refresh()
    }).catch(problem => { if (active) { setError(errorMessage(problem)); setLoading(false) } })
    return () => { active = false }
  }, [refresh])

  const cards = useMemo(() => (data ? shopCards(tab, data.items, applied) : []), [data, tab, applied])
  const catalogCount = shopCatalog.filter(entry => entry.tab === tab).length
  const selected = cards.find(card => card.id === selectedId) ?? null
  const hatEquipped = Boolean(data?.items.some(item => item.slot === 'hat' && item.equipped))
  const previewHat = tab === 'head' && selected ? selected.id : null
  // Until the account arrives there is no avatar to draw; Character would fall back to the default boy.
  const loadingProfile = loading && !profile
  const characterAvatar: Avatar | null = profile
    ? previewHat ? { ...profile.avatar, hat: previewHat } : profile.avatar
    : null
  const stageScene: HomeScene = (selected && sceneKey(selected.id)) || applied

  function selectTab(next: ShopTab) {
    setTab(next)
    setSelectedId(next === 'scene' ? sceneItemId(applied) : null)
    setNotice('')
  }

  async function equipHat(itemId: string | null) {
    const result = await api<{ avatar: Avatar }>('shop/equip', { slot: 'hat', itemId })
    setProfile(current => current ? { ...current, avatar: result.avatar } : current)
    setData(current => current ? {
      ...current,
      items: current.items.map(item => item.slot === 'hat' ? { ...item, equipped: item.id === itemId } : item),
    } : current)
  }

  async function wear(itemId: string | null) {
    setBusy(true); setError(''); setNotice('')
    try {
      await equipHat(itemId)
      setNotice(itemId ? 'ใส่แล้ว' : 'ถอดออกแล้ว')
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(false) }
  }

  function applyScene(card: ShopCard, message = 'ใช้ฉากนี้แล้ว'): boolean {
    const scene = sceneKey(card.id)
    if (!scene || !profile) return false
    try {
      localStorage.setItem('mingle-home-scene:' + profile.id, scene)
      setApplied(scene)
      setNotice(message)
      return true
    } catch {
      setError('บันทึกฉากหน้าบ้านบนเบราว์เซอร์นี้ไม่สำเร็จ')
      return false
    }
  }

  function openConfirm(card: ShopCard) {
    setPurchaseError('')
    setConfirm(card)
  }

  async function purchase(card: ShopCard) {
    if (buyingRef.current) return
    buyingRef.current = true
    setBusy(true); setPurchaseError(''); setError(''); setNotice('')
    let bought = false
    try {
      const result = await api<{ purchase: { balance: number; itemId: string } }>('shop/buy', { itemId: card.id })
      bought = true
      setData(current => current ? {
        ...current,
        balance: result.purchase.balance,
        items: current.items.map(item => item.id === card.id ? { ...item, owned: true } : item),
      } : current)
      if (card.tab === 'scene') {
        applyScene(card, `ได้${card.name}แล้ว ใช้เป็นฉากหน้าบ้านแล้ว`)
      } else {
        await equipHat(card.id)
        setNotice(`ได้${card.name}แล้ว ใส่ให้เลยนะ`)
      }
      setConfirm(null)
    } catch (problem) {
      if (bought) {
        setConfirm(null)
        setError(errorMessage(problem))
      } else {
        setPurchaseError(errorMessage(problem))
      }
    } finally {
      buyingRef.current = false
      setBusy(false)
    }
  }

  function primaryAction(): { label: string; disabled: boolean; onClick?: () => void } {
    if (!selected) return { label: 'เลือกของที่อยากลอง', disabled: true }
    if (tab === 'scene') {
      if (!selected.owned) {
        if (selected.price === null) return { label: 'เลือกของที่อยากลอง', disabled: true }
        return { label: `ซื้อฉากนี้ · ${selected.price.toLocaleString('th-TH')} เหรียญ`, disabled: busy, onClick: () => openConfirm(selected) }
      }
      if (selected.equipped) return { label: 'ใช้อยู่', disabled: true }
      return { label: 'ใช้ฉากนี้', disabled: busy, onClick: () => applyScene(selected) }
    }
    if (!selected.owned) {
      if (selected.price === null) return { label: 'เลือกของที่อยากลอง', disabled: true }
      return { label: `ซื้อ ${selected.price.toLocaleString('th-TH')} เหรียญ`, disabled: busy, onClick: () => openConfirm(selected) }
    }
    if (selected.equipped) return { label: 'ใส่อยู่', disabled: true }
    return { label: 'ใส่เลย', disabled: busy, onClick: () => void wear(selected.id) }
  }

  const primary = primaryAction()
  const secondaryIsReset = tab === 'scene'
  const secondaryDisabled = secondaryIsReset
    ? busy || !data
    : busy || !data || tab !== 'head' || !hatEquipped

  function renderStatus(card: ShopCard) {
    if (tab === 'scene') {
      if (card.equipped) return <span className="shop-pill shop-pill-applied">มีแล้ว · ใช้อยู่</span>
      if (card.owned) return <span className="shop-pill shop-pill-owned">มีแล้ว</span>
      if (card.comingSoon) return <span className="shop-pill shop-pill-applied">เร็ว ๆ นี้</span>
      if (card.price !== null) return <span className="shop-price"><img src="/assets/shop/coin-small.svg" width={16} height={16} alt="" />{card.price.toLocaleString('th-TH')}</span>
      return null
    }
    if (card.equipped) return <span className="shop-pill shop-pill-equipped">ใส่อยู่</span>
    if (card.owned) return <span className="shop-pill shop-pill-owned">มีแล้ว</span>
    if (card.price !== null) return <span className="shop-price"><img src="/assets/shop/coin-small.svg" width={16} height={16} alt="" />{card.price.toLocaleString('th-TH')}</span>
    return null
  }

  return <div className={tab === 'scene' ? 'shop-page' : 'shop-page shop-page-room'}><main className="shop-screen">
    <TopBar variant="shop" balance={data?.balance ?? null} balanceLoading={loading} />

    {tab === 'scene' ? <>
      <div className="shop-scene-box">
        <img className="shop-scene-bg" src={sceneImages[stageScene]} alt="" />
        {selected && <span className="shop-preview-label">ลองฉากอยู่: {selected.name}</span>}
        {(profile || loadingProfile) && <div className="shop-avatar shop-avatar-scene">
          {profile ? <Character skeleton name="" avatar={characterAvatar} /> : <CharacterSkeleton />}
        </div>}
      </div>
    </> : <>
      <img className="shop-backdrop" src="/assets/shop/fitting-room-full.svg" width={1440} height={900} alt="" />
      <img className="shop-stage-art" src="/assets/shop/fitting-room-stage.svg" width={800} height={780} alt="" />
      <img className="shop-spotlight" src="/assets/shop/spotlight.svg" width={368} height={634} alt="" />
      {selected && <span className="shop-preview-label shop-preview-head">ลองใส่อยู่: {selected.name}</span>}
      <div className="shop-avatar shop-avatar-head">
        {profile && <Character skeleton name="" avatar={characterAvatar} />}
        {loadingProfile && <>
          <CharacterSkeleton />
          <div className="shop-name-row"><Skeleton width={96} height={45} /><Skeleton width={45} height={45} /></div>
        </>}
        {profile && <div className="shop-name-row">
          <span className="shop-name-pill">{profile.alias}</span>
          <button type="button" className="shop-smile" aria-label="ส่งอีโมจิ"><img src="/assets/shop/smile.svg" width={26} height={26} alt="" /></button>
        </div>}
      </div>
    </>}

    <section className="shop-panel" aria-label="ร้านค้า">
      <header className="shop-panel-head">
        <div>
          <h1 className="shop-panel-title">ร้านค้า</h1>
          <p className="shop-panel-sub">ของแต่งตัวและฉากบ้าน ไม่ต้องจ่ายเพื่อเข้าห้องคุย</p>
        </div>
        <span className="shop-coin-pill" aria-live="polite">
          <img src="/assets/shop/coin.svg" width={22} height={22} alt="" />
          {data ? data.balance.toLocaleString('th-TH') : loading ? <Skeleton width={34} height={12} /> : '—'}
        </span>
      </header>

      <div className="shop-tabs" role="tablist" aria-label="หมวดสินค้า">
        {shopTabs.map(item => <button key={item.id} type="button" role="tab" className="shop-tab"
          aria-selected={tab === item.id} onClick={() => selectTab(item.id)}>{item.label}</button>)}
      </div>

      {loading && <>
        <p className="visually-hidden" role="status">กำลังโหลดสินค้า…</p>
        {catalogCount > 0 && <div className="shop-grid"><CardSkeletons count={catalogCount} statusHeight={tab === 'scene' ? 24 : 20} scene={tab === 'scene'} className={'shop-card shop-card-loading' + (tab === 'scene' ? ' shop-card-scene' : '')} /></div>}
      </>}
      {(loading ? catalogCount === 0 : data && tab !== 'scene' && cards.length === 0) && <p className="shop-empty">ยังไม่มีของในหมวดนี้ เร็ว ๆ นี้</p>}
      {!loading && data && cards.length > 0 && <div className="shop-grid">
        {cards.map(card => {
          const isSelected = card.id === selectedId
          const isScene = tab === 'scene'
          return <button key={card.id} type="button" aria-pressed={isSelected}
            className={'shop-card' + (isScene ? ' shop-card-scene' : '')}
            disabled={card.comingSoon} onClick={() => setSelectedId(card.id)}>
            {isScene
              ? <img className="shop-card-thumb" src={card.art} width={126} height={84} alt="" />
              : <span className="shop-card-art"><img src={card.art} width={64} height={64} alt="" /></span>}
            <span className="shop-card-name">{card.name}</span>
            {renderStatus(card)}
          </button>
        })}
      </div>}

      {tab === 'scene' && <p className="shop-scene-note">ฉากใช้ได้เฉพาะหน้าบ้าน ส่วนห้องคุยจะเป็นฉากตามสถานที่ที่เลือก</p>}

      {error && <div className="shop-alert" role="alert">
        <p>{error}</p>
        {error === insufficientCoins && <Link className="shop-alert-link" href="/topup">เติมเหรียญ</Link>}
        {!loading && hasBackend && !data && <button type="button" className="shop-btn-inline" onClick={() => void refresh()}>ลองอีกครั้ง</button>}
      </div>}
      {notice && <p className="shop-notice" role="status">{notice}</p>}

      <div className="shop-actions">
        <button type="button" className="shop-btn shop-btn-secondary"
          disabled={secondaryDisabled}
          onClick={() => secondaryIsReset ? setSelectedId(sceneItemId(applied)) : void wear(null)}>
          {secondaryIsReset ? 'กลับฉากเดิม' : 'ถอดออก'}
        </button>
        <button type="button" className="shop-btn shop-btn-primary" disabled={primary.disabled} onClick={primary.onClick}>{primary.label}</button>
      </div>
    </section>

    {confirm && <PurchaseModal card={confirm} balance={data?.balance ?? 0} busy={busy} error={purchaseError}
      onCancel={() => setConfirm(null)} onConfirm={() => void purchase(confirm)} />}
  </main></div>
}
