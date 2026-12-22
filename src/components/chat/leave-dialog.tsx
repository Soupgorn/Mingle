'use client'

import { useEffect, useRef, useState } from 'react'

/** Figma frame 17: asks before leaving, because the room cannot be reopened. */
export function LeaveDialog({ detail, onLeave, onClose }: { detail: string; onLeave: () => Promise<boolean>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stay = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    stay.current?.focus()
  }, [])

  async function leave() {
    setBusy(true)
    // On failure the page behind shows the reason, so get out of its way.
    if (!await onLeave()) onClose()
  }

  return <dialog ref={dialog} className="chat-modal leave-modal" aria-labelledby="leave-title" aria-describedby="leave-detail" onClose={onClose}>
    <img src="/assets/chat/mascot-crying.webp" width={253} height={253} alt="" />
    <h2 id="leave-title">จะออกจากห้องไหม</h2>
    <p id="leave-detail">{detail}</p>
    <div className="chat-modal-actions">
      <button type="button" className="modal-outline" disabled={busy} onClick={() => void leave()}>ขอตัวก่อนนะ</button>
      <button type="button" className="modal-red" ref={stay} disabled={busy} onClick={onClose}>อยู่ต่อ</button>
    </div>
  </dialog>
}
