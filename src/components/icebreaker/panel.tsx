import type { Card } from '../../lib/client/model'

export function IcebreakerPanel({ open, cards, busy, loading, error, onRetry, onClose, onChoose }: {
  open: boolean
  cards: Card[]
  busy: boolean
  loading: boolean
  error: string
  onRetry: () => void
  onClose: () => void
  onChoose: (card: Card) => void
}) {
  return <section id="icebreaker-deck" className="card-panel" aria-labelledby="icebreaker-deck-title" hidden={!open}>
    <header><div><p className="icebreaker-eyebrow">mingle ถามว่า</p><h2 id="icebreaker-deck-title">การ์ดคำถาม</h2></div><button type="button" onClick={onClose} aria-label="ปิดการ์ดคำถาม">×</button></header>
    <p className="hint">เลือกคำถามที่อยากชวนคุย</p>
    {error && <p className="error" role="alert">{error} <button type="button" onClick={onRetry}>ลองอีกครั้ง</button></p>}
    <ul className="icebreaker-cards" aria-busy={loading} {...(loading ? { inert: true, 'aria-hidden': true } : {})}>
      {loading ? Array.from({ length: 4 }, (_, index) => <li key={'pending-' + index} className="icebreaker-card-skeleton" aria-hidden="true" inert>
        <article><span aria-hidden="true">♟</span><p>กำลังเตรียมคำถาม</p></article>
      </li>) : cards.map(card => <li key={card.id} className="icebreaker-card">
        <article><span aria-hidden="true">♟</span><p>{card.text}</p><button type="button" disabled={busy} onClick={() => onChoose(card)}>ส่งคำถามนี้ในแชต</button></article>
      </li>)}
    </ul>
  </section>
}
