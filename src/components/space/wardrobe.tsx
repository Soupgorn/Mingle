'use client'

import { useEffect, useState } from 'react'
import { Character } from '../entry/visuals'
import type { Avatar } from '../../lib/client/model'
import {
  defaultRegistrationAvatar, isRegistrationBase, registrationItems, type RegistrationBase,
} from '../../lib/client/registration-assets'
import { api, errorMessage, hasBackend } from '../../lib/client/supabase'
import { shopCatalog } from '../../lib/shop-catalog'
import './panels.css'

type WardrobeItem = { id: string; label: string; thumbnail?: string }

const categories = [
  { id: 'hat', field: 'hat', label: 'หมวก & หัว' },
  { id: 'top', field: 'starterTop', label: 'เสื้อ' },
  { id: 'bottom', field: 'starterBottom', label: 'กางเกง' },
  { id: 'shoes', field: 'starterShoes', label: 'รองเท้า' },
] as const
type Category = typeof categories[number]

const starterHats = [
  { id: 'hat-1', label: 'หมวกดอกไม้' },
  { id: 'hat-2', label: 'หมวกประกาย' },
  { id: 'hat-3', label: 'หมวกพระจันทร์' },
]

export default function Wardrobe({ avatar, alias, profileId, onSaveAvatar, onEquipAvatar, busy }: {
  avatar: Avatar
  alias: string
  profileId?: string
  onSaveAvatar: (patch: Avatar) => Promise<boolean>
  onEquipAvatar: (avatar: Avatar) => void
  busy: boolean
}) {
  const [category, setCategory] = useState<Category>(categories[0])
  const [draft, setDraft] = useState<Avatar>({})
  const [shopHats, setShopHats] = useState<WardrobeItem[]>([])
  const [savingHat, setSavingHat] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const preview = { ...avatar, ...draft }
  const base = isRegistrationBase(preview.base) ? preview.base : defaultRegistrationAvatar.base
  const selected = preview[category.field] ??
    (base === 'male' && category.field !== 'hat' && category.field !== 'starterShoes' ? defaultRegistrationAvatar[category.field] : null)
  // Legacy starter hats stay only while one of them is the saved hat, so existing accounts keep their look.
  const legacyHats = starterHats.filter(hat => hat.id === avatar.hat)
  const items: WardrobeItem[] = category.id === 'hat'
    ? [...legacyHats, ...shopHats]
    : registrationItems.filter(item => item.base === base && item.slot === category.id)

  useEffect(() => {
    if (!hasBackend || !profileId) return
    let active = true
    void api<{ items?: { id: string; slot: string; name: string; owned: boolean }[] }>('shop')
      .then(({ items }) => {
        // Only catalog hats: they carry the display name and art. Legacy starter rows from the database are skipped.
        if (active) setShopHats((items ?? []).filter(item => item.slot === 'hat' && item.owned)
          .flatMap(item => {
            const entry = shopCatalog.find(catalogItem => catalogItem.id === item.id && catalogItem.tab === 'head')
            return entry ? [{ id: entry.id, label: entry.name, thumbnail: entry.art }] : []
          }))
      }).catch(() => {})
    return () => { active = false }
  }, [profileId])

  function changeBase(next: RegistrationBase) {
    if (next === base) return
    setDraft({ ...draft, base: next, starterTop: null, starterBottom: null, starterShoes: null })
  }

  async function save() {
    setNotice('')
    setFailure('')
    const patch = { ...draft }
    const paidHat = shopHats.find(item => item.id === patch.hat)
    if (paidHat) {
      delete patch.hat
    }
    if (categories.slice(1).some(item => Object.hasOwn(patch, item.field))) patch.base = base
    if (Object.keys(patch).length && !await onSaveAvatar(patch)) return
    if (paidHat) {
      setSavingHat(true)
      try {
        const result = await api<{ avatar: Avatar }>('shop/equip', { slot: 'hat', itemId: paidHat.id })
        onEquipAvatar(result.avatar)
      } catch (problem) {
        setDraft({ hat: paidHat.id })
        setFailure(Object.keys(patch).length
          ? `บันทึกชุดแล้ว แต่ยังสวมหมวกไม่สำเร็จ · ${errorMessage(problem)}`
          : errorMessage(problem))
        return
      } finally {
        setSavingHat(false)
      }
    }
    setDraft({})
    setNotice('บันทึกชุดแล้ว')
  }

  return <>
    <div className="space-visual space-visual-wardrobe">
      <div className="space-avatar space-avatar-wardrobe">
        <Character lobby avatar={preview} name={alias} />
        <span className="space-own-name">{alias} (คุณ)</span>
      </div>
    </div>
    <section className="space-detail space-collection">
      <header className="space-collection-heading"><h2>ตู้เสื้อผ้า</h2><p>ของที่คุณมี กดเพื่อลองใส่</p></header>
      <fieldset className="space-base" disabled={busy || savingHat}>
        <legend>ตัวละคร</legend>
        <div className="space-base-choices">
          <label><input type="radio" name="wardrobe-base" checked={base === 'male'} onChange={() => changeBase('male')} /><span>ผู้ชาย</span></label>
          <label><input type="radio" name="wardrobe-base" checked={base === 'female'} onChange={() => changeBase('female')} /><span>ผู้หญิง</span></label>
        </div>
      </fieldset>
      <div className="space-categories" role="group" aria-label="หมวดตู้เสื้อผ้า">
        {categories.map(option => <button type="button" key={option.id} aria-pressed={category.id === option.id} onClick={() => setCategory(option)}>{option.label}</button>)}
      </div>
      <div className="space-item-grid">
        {items.map(item => <button className="space-item" type="button" key={item.id}
          aria-pressed={selected === item.id} disabled={busy || savingHat}
          onClick={() => { setNotice(''); setDraft({ ...draft, [category.field]: selected === item.id && category.id === 'hat' ? null : item.id }) }}>
          <span className="space-item-art">{item.thumbnail &&
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.thumbnail} alt="" />}</span>
          <strong>{item.label}</strong>
          <span className="space-item-status">{selected === item.id ? 'ใส่อยู่' : 'มีแล้ว'}</span>
        </button>)}
      </div>
      {!items.length && <p className="space-item-empty">ยังไม่มีไอเท็มในหมวดนี้สำหรับตัวละครที่เลือก</p>}
      {failure && <p role="alert" className="space-collection-error">{failure}</p>}
      {notice && <p role="status" className="space-collection-note">{notice}</p>}
      <footer className="space-collection-actions">
        <button type="button" className="space-collection-cancel" disabled={busy || savingHat} onClick={() => { setDraft({}); setNotice(''); setFailure('') }}>ยกเลิก</button>
        <button type="button" className="space-collection-save" disabled={!Object.keys(draft).length || busy || savingHat} onClick={() => void save()}>บันทึกชุดนี้</button>
      </footer>
    </section>
    <section className="space-wardrobe-extras" aria-label="ตัวเลือกการแสดงผลเพิ่มเติม">
      {([['frame', 'กรอบชื่อ'], ['bubble', 'ฟองข้อความ']] as const).map(([field, label]) => <fieldset className="space-base" key={field} disabled={busy || savingHat}>
        <legend>{label}</legend>
        <div className="space-extra-choices">
          {[1, 2, 3].map(index => {
            const id = field + '-' + index
            return <button type="button" key={id} aria-pressed={preview[field] === id}
              onClick={() => { setNotice(''); setDraft({ ...draft, [field]: id }) }}>แบบ {index}</button>
          })}
        </div>
      </fieldset>)}
      <button className="space-collection-save" type="button" disabled={!Object.keys(draft).length || busy || savingHat} onClick={() => void save()}>บันทึกรูปแบบ</button>
    </section>
  </>
}
