import type { Card } from '../../lib/client/model'

export function IcebreakerPanel({ cards, busy, onClose, onChoose }: {
  cards: Card[]
  busy: boolean
  onClose: () => void
  onChoose: (card: Card) => void
}) {
  return <aside className="card-panel" aria-label="การ์ดคำถาม" aria-busy={busy}>
    <header><h2>การ์ดคำถาม</h2><button type="button" onClick={onClose} aria-label="ปิดการ์ดคำถาม">×</button></header>
    <p className="hint">เลือกใบที่อยากส่งเข้าห้องแชต</p>
    {busy && !cards.length && <p role="status">กำลังเตรียมการ์ด…</p>}
    <ul>{cards.map(card => <li key={card.id}>
      <button type="button" disabled={busy} onClick={() => onChoose(card)}>{card.text}<span aria-hidden="true">›</span></button>
    </li>)}</ul>
    <div className="mascot" aria-hidden="true">✿</div>
  </aside>
}
