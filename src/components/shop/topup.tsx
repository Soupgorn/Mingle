'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { TopBar } from '../entry/visuals'
import { api, browserClient, errorMessage, hasBackend } from '../../lib/client/supabase'

type Pack = { id: string; name?: string; coins: number; amount_thb: number; bonus_coins?: number }
type PackResponse = { packs: Pack[]; balance?: number }

export function Topup() {
  const [packs, setPacks] = useState<Pack[]>([])
  const [balance, setBalance] = useState<number | null>(null)
  const [selected, setSelected] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [checkoutPending, setCheckoutPending] = useState(false)
  const [checkoutPaid, setCheckoutPaid] = useState(false)
  const [sessionId, setSessionId] = useState('')
  const [polling, setPolling] = useState(false)
  const [pollTimedOut, setPollTimedOut] = useState(false)
  const [pollRetry, setPollRetry] = useState(0)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const success = params.get('topup') === 'success' || params.get('success') === '1'
    const returnedSessionId = params.get('session_id') ?? ''
    setSessionId(returnedSessionId)
    setCheckoutPending(success)
    if (!hasBackend) { setError('การเติมเหรียญใช้ได้เมื่อเข้าสู่ระบบ'); setLoading(false); return }
    void browserClient().auth.getUser().then(async ({ data }) => {
      if (!active) return
      if (!data.user) { setError('เข้าสู่ระบบเพื่อเติมเหรียญ'); setLoading(false); return }
      try {
        const result = await api<PackResponse>('topup/packs')
        if (!active) return
        setPacks(result.packs)
        setBalance(result.balance ?? null)
        setSelected(result.packs[0]?.id ?? '')
        setError('')
      } catch (problem) { if (active) setError(errorMessage(problem)) }
      finally { if (active) setLoading(false) }
    }).catch(problem => { if (active) { setError(errorMessage(problem)); setLoading(false) } })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!checkoutPending || !sessionId) return
    let active = true
    let attempts = 0
    let timer: ReturnType<typeof setTimeout>
    setPolling(true)
    setPollTimedOut(false)
    const poll = async () => {
      attempts += 1
      try {
        const result = await api<{ status: 'pending' | 'paid'; balance?: number }>(`topup/status?session_id=${encodeURIComponent(sessionId)}`)
        if (!active) return
        if (result.status === 'paid') {
          if (typeof result.balance === 'number') setBalance(result.balance)
          setCheckoutPending(false)
          setCheckoutPaid(true)
          setPolling(false)
          return
        }
      } catch {
        // A temporary status request failure gets another bounded attempt.
      }
      if (!active) return
      if (attempts >= 20) {
        setPolling(false)
        setPollTimedOut(true)
        return
      }
      timer = setTimeout(() => void poll(), 3000)
    }
    void poll()
    return () => { active = false; clearTimeout(timer) }
  }, [checkoutPending, sessionId, pollRetry])

  async function checkout() {
    if (!selected) return
    setBusy(true); setError('')
    try {
      const result = await api<{ url: string; sessionId: string }>('topup', { packId: selected })
      if (!/^https:\/\//.test(result.url)) throw new Error('invalid-checkout-url')
      window.location.assign(result.url)
    } catch (problem) { setError(problem instanceof Error && problem.message === 'invalid-checkout-url' ? 'เปิดหน้าชำระเงินไม่ได้ ลองใหม่อีกครั้ง' : errorMessage(problem)); setBusy(false) }
  }

  return <><TopBar /><main className="shell topup-page">
    <section className="topup-intro"><p className="shop-eyebrow">เติมเหรียญ</p><h1>อีกนิดเดียว<br />ก็ได้ไอเทมที่ชอบ</h1><p>เลือกแพ็กเหรียญที่เหมาะกับคุณ แล้วกลับไปช้อปต่อได้เลย</p><div className="topup-mascot" aria-hidden="true">✿<span>✦</span></div></section>
    <section className="topup-panel">
      <div className="topup-panel-head"><div><h2>{checkoutPaid ? 'เติมเหรียญสำเร็จ' : 'เลือกแพ็กเหรียญ'}</h2><p>ชำระเงินอย่างปลอดภัยผ่าน Stripe</p></div><div className="coin-balance compact"><span aria-hidden="true">✦</span><div><small>ยอดปัจจุบัน</small><strong>{balance === null ? '—' : balance.toLocaleString('th-TH')}</strong></div></div></div>
      {checkoutPending && sessionId && <p className="topup-pending" role="status">{polling ? 'กำลังตรวจสอบการชำระเงินและเพิ่มเหรียญเข้าบัญชี…' : pollTimedOut ? 'ยังไม่ได้รับการยืนยัน ยอดเหรียญจะอัปเดตเมื่อระบบยืนยันการชำระเงิน' : 'รอการยืนยันการชำระเงิน'}</p>}
      {checkoutPending && !sessionId && <p className="topup-pending" role="status">กลับจากหน้าชำระเงินแล้ว แต่ไม่พบรหัสรายการสำหรับตรวจสอบสถานะ กรุณาลองโหลดหน้านี้อีกครั้ง</p>}
      {checkoutPaid && <p className="topup-pending" role="status">รับเหรียญเรียบร้อยแล้ว ยอดเหรียญของคุณอัปเดตแล้ว</p>}
      {pollTimedOut && checkoutPending && sessionId && <button type="button" onClick={() => { setPollTimedOut(false); setPollRetry(value => value + 1) }}>ตรวจสอบอีกครั้ง</button>}
      {loading && <p className="shop-message" role="status">กำลังโหลดแพ็กเหรียญ…</p>}
      {!loading && error && <div className="shop-message shop-error" role="alert"><p>{error}</p><button type="button" onClick={() => window.location.reload()}>ลองอีกครั้ง</button></div>}
      {!loading && !error && <>
        <fieldset className="pack-list"><legend className="visually-hidden">เลือกแพ็กเหรียญ</legend>
          {packs.map(pack => <label key={pack.id} className={'pack-option' + (selected === pack.id ? ' is-selected' : '')}>
            <input type="radio" name="coin-pack" value={pack.id} checked={selected === pack.id} onChange={() => setSelected(pack.id)} />
            <span className="pack-coins"><strong>{pack.coins.toLocaleString('th-TH')}</strong><small>เหรียญ</small></span>
            <span className="pack-detail"><strong>{pack.name ?? `${pack.coins.toLocaleString('th-TH')} เหรียญ`}</strong>{pack.bonus_coins ? <small>รวมโบนัส {pack.bonus_coins} เหรียญ</small> : <small>เติมเหรียญเข้าบัญชี</small>}</span>
            <strong className="pack-price">฿{pack.amount_thb.toLocaleString('th-TH')}</strong>
          </label>)}
        </fieldset>
        {!packs.length && <p className="shop-message">ขณะนี้ยังไม่มีแพ็กเหรียญให้เลือก</p>}
        <button className="primary checkout-button" type="button" disabled={!selected || busy || !packs.length} onClick={() => void checkout()}>{busy ? 'กำลังเปิดหน้าชำระเงิน…' : 'ไปชำระเงิน'}</button>
      </>}
      <p className="topup-legal">เหรียญใช้แลกไอเทมใน mingle เท่านั้น ไม่มีมูลค่าเป็นเงินจริงและไม่สามารถขอคืนได้</p>
      <Link className="back-to-shop" href="/shop">← กลับไปที่ร้านค้า</Link>
    </section>
  </main></>
}
