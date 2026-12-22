'use client'

import { Skeleton } from '../skeleton'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { TopBar } from '../entry/visuals'
import './topup.css'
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

  const selectedPack = packs.find(pack => pack.id === selected)
  const formattedBalance = balance?.toLocaleString('th-TH') ?? '—'

  return <div className="fig-topup"><TopBar variant="shop" balance={balance} balanceLoading={loading} />
    <main className="fig-topup-stage">
      <div className="fig-topup-balance" aria-live="polite">
        <span>เหรียญที่มี:</span>
        <strong><img src="/assets/topup/coin-large.svg" width={43} height={43} alt="" />{loading ? <Skeleton width={72} height={24} /> : formattedBalance}</strong>
      </div>
      <aside className="fig-topup-mascots" aria-hidden="true">
        <img src="/assets/topup/mascot-heart.png" alt="" />
        <img src="/assets/topup/mascot-wave.png" alt="" />
      </aside>
      <section className="fig-topup-panel">
        <header><h1>{checkoutPaid ? 'เติมเหรียญสำเร็จ' : 'เติมเหรียญ'}</h1><p>เหรียญใช้ซื้อของแต่งตัวและฉากบ้านเท่านั้น</p></header>
      {checkoutPending && sessionId && <p className="topup-pending" role="status">{polling ? 'กำลังตรวจสอบการชำระเงินและเพิ่มเหรียญเข้าบัญชี…' : pollTimedOut ? 'ยังไม่ได้รับการยืนยัน ยอดเหรียญจะอัปเดตเมื่อระบบยืนยันการชำระเงิน' : 'รอการยืนยันการชำระเงิน'}</p>}
      {checkoutPending && !sessionId && <p className="topup-pending" role="status">กลับจากหน้าชำระเงินแล้ว แต่ไม่พบรหัสรายการสำหรับตรวจสอบสถานะ กรุณาลองโหลดหน้านี้อีกครั้ง</p>}
      {checkoutPaid && <p className="topup-pending" role="status">รับเหรียญเรียบร้อยแล้ว ยอดเหรียญของคุณอัปเดตแล้ว</p>}
      {pollTimedOut && checkoutPending && sessionId && <button type="button" onClick={() => { setPollTimedOut(false); setPollRetry(value => value + 1) }}>ตรวจสอบอีกครั้ง</button>}
      {loading && <>
        <p className="visually-hidden" role="status">กำลังโหลดแพ็กเหรียญ…</p>
        <div className="fig-topup-packs" aria-hidden="true">{[0, 1, 2].map(slot => <span key={slot} className="fig-topup-pack">
          <Skeleton width={26} height={26} /><Skeleton width={110} height={18} /><Skeleton className="fig-topup-price-skeleton" width={56} height={20} />
        </span>)}</div>
      </>}
      {!loading && error && <div className="shop-message shop-error" role="alert"><p>{error}</p><button type="button" onClick={() => window.location.reload()}>ลองอีกครั้ง</button></div>}
        {!loading && packs.length > 0 && <fieldset className="fig-topup-packs" disabled={busy || checkoutPending}>
          <legend className="visually-hidden">เลือกแพ็กเหรียญ</legend>
          {packs.map(pack => <label key={pack.id}>
            <input type="radio" name="coin-pack" value={pack.id} checked={selected === pack.id} onChange={() => setSelected(pack.id)} />
            <span className="fig-topup-pack">
              <span className="balance-coin" aria-hidden="true" />
              <strong>{pack.coins.toLocaleString('th-TH')} เหรียญ</strong>
              {Boolean(pack.bonus_coins) && <small>+{pack.bonus_coins} โบนัส</small>}
              <b>฿{pack.amount_thb.toLocaleString('th-TH')}</b>
            </span>
          </label>)}
        </fieldset>}
        {!loading && !error && !packs.length && <p role="status">ขณะนี้ยังไม่มีแพ็กเหรียญให้เลือก</p>}
        <footer>
          <button type="button" disabled={!selectedPack || busy || checkoutPending} onClick={() => void checkout()}>
            {busy ? 'กำลังเปิดหน้าชำระเงิน…' : selectedPack ? `ไปชำระเงิน · ${selectedPack.coins.toLocaleString('th-TH')} เหรียญ` : 'ไปชำระเงิน'}
          </button>
        </footer>
      </section>
      <div className="fig-topup-links">
        <Link href="/shop">← กลับไปที่ร้านค้า</Link>
        <span>ชำระผ่าน Stripe · เหรียญไม่มีมูลค่าเป็นเงินจริงและไม่สามารถขอคืนได้</span>
      </div>
    </main>
  </div>
}
