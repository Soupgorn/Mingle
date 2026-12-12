'use client'

import { useRef, useState } from 'react'

const reasons = [
  ['abusive', 'คุกคามหรือใช้คำพูดรุนแรง'],
  ['sexual', 'เนื้อหาทางเพศ'],
  ['spam', 'สแปมหรือโฆษณา'],
  ['underage', 'สงสัยว่าอายุต่ำกว่า 18 ปี'],
  ['other', 'อื่น ๆ'],
]

export function Moderation({ onBlock, onReport, children }: {
  onBlock: () => Promise<boolean>
  onReport: (reason: string, detail: string) => Promise<boolean>
  children?: (actions: { report: () => void; block: () => void }) => React.ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [action, setAction] = useState<'report' | 'block'>('report')
  const [reason, setReason] = useState('abusive')
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  function open(next: 'report' | 'block') {
    setAction(next)
    setFailed(false)
    dialog.current?.showModal()
  }

  async function submit() {
    setBusy(true)
    setFailed(false)
    const success = action === 'block' ? await onBlock() : await onReport(reason, detail)
    setBusy(false)
    if (success) {
      setDetail('')
      dialog.current?.close()
    } else setFailed(true)
  }

  return <>
    {children ? children({ report: () => open('report'), block: () => open('block') }) : <>
      <button type="button" onClick={() => open('report')}>รายงาน</button>
      <button type="button" onClick={() => open('block')}>บล็อก</button>
    </>}
    <dialog ref={dialog} aria-labelledby="moderation-title" className="paper chat-dialog">
      <h2 id="moderation-title">{action === 'report' ? 'รายงานคู่สนทนา' : 'บล็อกคู่สนทนา'}</h2>
      <form onSubmit={event => { event.preventDefault(); void submit() }}>
        {action === 'report' ? <>
          <label htmlFor="report-reason">เหตุผล</label>
          <select id="report-reason" value={reason} onChange={event => setReason(event.target.value)}>
            {reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label htmlFor="report-detail">รายละเอียดเพิ่มเติม (ไม่บังคับ)</label>
          <textarea id="report-detail" maxLength={300} value={detail} onChange={event => setDetail(event.target.value)} />
        </> : <p>ระบบจะพาคุณออกจากห้องและจะไม่จับคู่คุณกับคนนี้อีก</p>}
        {failed && <p role="alert">ทำรายการไม่สำเร็จ ลองอีกครั้ง</p>}
        <div className="dialog-actions"><button type="button" disabled={busy} onClick={() => dialog.current?.close()}>ยกเลิก</button>
          <button className="primary" disabled={busy}>{action === 'report' ? 'ส่งรายงาน' : 'ยืนยันการบล็อก'}</button>
        </div>
      </form>
    </dialog>
  </>
}
