'use client'

import Link from 'next/link'
import { useEffect, useId, useRef } from 'react'
import { type ShopCard, purchaseSummary } from '../../lib/shop-catalog'

export function PurchaseModal({ card, balance, busy, error, onCancel, onConfirm }: {
  card: ShopCard
  balance: number
  busy: boolean
  error?: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const price = card.price ?? 0
  const { after, enough } = purchaseSummary(price, balance)

  function cancel() {
    if (!busy) onCancel()
  }

  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>('.purchase-btn-primary')?.focus()
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return <div className="purchase-layer">
    <div className="purchase-dim" aria-hidden="true" onClick={cancel} />
    <div ref={dialogRef} className="purchase-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <header className="purchase-head">
        <div>
          <h2 id={titleId} className="purchase-title">เอาอันนี้ไหม</h2>
          <p className="purchase-sub">ตรวจดูก่อนนะ ซื้อแล้วใส่ได้ทันที</p>
        </div>
        <button type="button" className="purchase-close" onClick={cancel}>ปิด</button>
      </header>

      <div className="purchase-item">
        <div className="purchase-item-art">
          <img src={card.overlay ?? card.art} width={120} height={84} alt="" />
        </div>
        <div className="purchase-item-text">
          <p className="purchase-item-name">{card.name}</p>
          <p className="purchase-item-desc">{card.description}</p>
        </div>
      </div>

      <div className="purchase-summary">
        <div className="purchase-row">
          <span className="purchase-row-label">ราคา</span>
          <span className="purchase-row-value">{price.toLocaleString('th-TH')} เหรียญ</span>
        </div>
        <div className="purchase-row">
          <span className="purchase-row-label">เหรียญตอนนี้</span>
          <span className="purchase-row-value">{balance.toLocaleString('th-TH')}</span>
        </div>
        <div className="purchase-row purchase-row-total">
          <span className="purchase-row-label">หลังซื้อเหลือ</span>
          {enough
            ? <span className="purchase-row-value">{after.toLocaleString('th-TH')} เหรียญ</span>
            : <span className="purchase-row-value purchase-row-short">เหรียญไม่พอ</span>}
        </div>
      </div>

      {error && <p className="purchase-error" role="alert">{error}</p>}

      <div className="purchase-actions">
        <button type="button" className="purchase-btn purchase-btn-secondary" disabled={busy} onClick={cancel}>ไว้ก่อน</button>
        {enough
          ? <button type="button" className="purchase-btn purchase-btn-primary" disabled={busy} onClick={onConfirm}>
            ซื้อเลย · {price.toLocaleString('th-TH')} เหรียญ
          </button>
          : <Link href="/topup" className="purchase-btn purchase-btn-primary" aria-disabled={busy || undefined}
            tabIndex={busy ? -1 : undefined}>เติมเหรียญ</Link>}
      </div>
    </div>
  </div>
}
