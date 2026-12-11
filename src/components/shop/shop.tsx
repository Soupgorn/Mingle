'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TopBar } from '../entry/visuals'
import { api, browserClient, errorMessage, hasBackend } from '../../lib/client/supabase'

type ShopItem = { id: string; slot: string; name: string; price_coins: number | null; owned: boolean }
type ShopData = { items: ShopItem[]; balance: number }
const slotNames: Record<string, string> = { hat: 'หมวก', outfit: 'ชุด', frame: 'กรอบชื่อ', bubble: 'ฟองข้อความ' }
const slotIcons: Record<string, string> = { hat: '✿', outfit: '◇', frame: '▣', bubble: '☁' }

export function Shop() {
  const [data, setData] = useState<ShopData | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const result = await api<ShopData>('shop')
      setData(result)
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

  const groups = useMemo(() => (data?.items ?? []).filter(item => filter === 'all' || item.slot === filter), [data, filter])

  async function buy(item: ShopItem) {
    setBusy(item.id); setError(''); setNotice('')
    try {
      const result = await api<{ purchase: { balance: number; itemId: string } }>('shop/buy', { itemId: item.id })
      setData(current => current ? { ...current, balance: result.purchase.balance, items: current.items.map(value => value.id === result.purchase.itemId ? { ...value, owned: true } : value) } : current)
      setNotice(`ได้รับ ${item.name} แล้ว แตะ “สวมใส่” เพื่อใช้งาน`)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(null) }
  }

  async function equip(item: ShopItem) {
    setBusy(item.id); setError(''); setNotice('')
    try {
      await api('shop/equip', { slot: item.slot, itemId: item.id })
      setNotice(`สวมใส่${item.name}แล้ว`)
    } catch (problem) { setError(errorMessage(problem)) }
    finally { setBusy(null) }
  }

  return <><TopBar /><main className="shell shop-page">
    <header className="shop-heading">
      <div><p className="shop-eyebrow">MINGLE STUDIO</p><h1>ร้านแต่งตัว</h1><p>เลือกของชิ้นโปรด แล้วแต่งตัวตนของคุณให้เป็นแบบที่ชอบ</p></div>
      <div className="coin-balance" aria-live="polite"><span aria-hidden="true">✦</span><div><small>เหรียญของฉัน</small><strong>{data ? data.balance.toLocaleString('th-TH') : '—'}</strong></div><Link href="/topup">เติมเหรียญ</Link></div>
    </header>
    <div className="shop-subnav"><span>เลือกดูตามหมวด</span><Link href="/settings">ตั้งค่าอวาตาร์</Link></div>
    <div className="shop-filters" aria-label="หมวดสินค้า">{[['all', 'ทั้งหมด'], ...Object.entries(slotNames)].map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</div>
    {loading && <p className="shop-message" role="status">กำลังโหลดสินค้า…</p>}
    {!loading && error && <div className="shop-message shop-error" role="alert"><p>{error}</p>{error === 'เหรียญไม่พอ กรุณาเติมเหรียญก่อนแลกไอเทม' && <Link className="back-to-shop" href="/topup">เติมเหรียญ</Link>}{hasBackend && <button type="button" onClick={() => void refresh()}>ลองอีกครั้ง</button>}</div>}
    {!loading && !error && data && <>
      <section className="shop-grid" aria-label="สินค้าในร้าน">
        {groups.map(item => <article className="product-card" key={item.id}>
          <div className={'product-art product-' + item.slot} aria-hidden="true"><span>{slotIcons[item.slot] ?? '✦'}</span><small>{slotNames[item.slot] ?? item.slot}</small></div>
          <div className="product-info"><p className="product-category">{slotNames[item.slot] ?? item.slot}</p><h2>{item.name}</h2>
            <div className="product-action">{item.owned ? <><span className="owned-label">✓ มีแล้ว</span><button type="button" className="primary" disabled={busy !== null} onClick={() => void equip(item)}>{busy === item.id ? 'กำลังบันทึก…' : 'สวมใส่'}</button></>
              : <><span className="product-price"><span aria-hidden="true">✦</span> {item.price_coins === null ? '—' : item.price_coins.toLocaleString('th-TH')}</span><button type="button" disabled={busy !== null || item.price_coins === null} onClick={() => void buy(item)}>{busy === item.id ? 'กำลังซื้อ…' : 'แลกเหรียญ'}</button></>}</div>
          </div>
        </article>)}
      </section>
      {!groups.length && <p className="shop-message">หมวดนี้ยังไม่มีสินค้า ลองเลือกหมวดอื่น</p>}
    </>}
    {notice && <p className="shop-toast" role="status">{notice}</p>}
    <p className="shop-footnote">รายการสินค้าและราคาอ้างอิงจากร้านค้าในระบบ · เหรียญไม่มีมูลค่าเป็นเงินจริง</p>
  </main></>
}
