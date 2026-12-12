'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { filterMessage } from '../../lib/filter'
import {
  registrationCharacters, registrationDefaults, registrationItems, registrationLayers,
  type RegistrationBase, type RegistrationSelections,
} from '../../lib/client/registration-assets'
import {
  clearRegistrationPending, hasRegistrationAttempt, markRegistrationPending, readRegistrationDraft,
  registrationCallbackPath, saveRegistrationDraft, type RegistrationDraft,
} from '../../lib/client/registration-draft'
import { browserClient, hasBackend } from '../../lib/client/supabase'
import './registration.css'

const bases = Object.keys(registrationCharacters) as RegistrationBase[]
const slots = [
  { id: 'top', avatarKey: 'starterTop', label: 'เสื้อ' },
  { id: 'bottom', avatarKey: 'starterBottom', label: 'กางเกง' },
  { id: 'shoes', avatarKey: 'starterShoes', label: 'รองเท้า' },
] as const

const aliasErrors: Record<string, string> = {
  'too-short': 'ชื่อเล่นต้องมีอย่างน้อย 2 ตัวอักษร',
  'too-long': 'ชื่อเล่นต้องมีไม่เกิน 20 ตัวอักษร',
  'blocked-link': 'กรุณาตั้งชื่อเล่นโดยไม่ใส่ลิงก์',
  'phone-number': 'กรุณาตั้งชื่อเล่นโดยไม่ใส่เบอร์โทรศัพท์',
}

const recoveryMessages: Record<string, string> = {
  cancelled: 'คุณยกเลิกการเข้าสู่ระบบด้วย Google แต่งตัวต่อหรือสมัครอีกครั้งได้',
  expired: 'ไม่พบข้อมูลการสมัคร กรุณาเลือกตัวละครแล้วลองอีกครั้ง',
  invalid: 'บันทึกชุดที่เลือกไม่ได้ กรุณาตรวจสอบชุดแล้วลองอีกครั้ง',
}

function makeDraft(base: RegistrationBase, alias: string, selections: RegistrationSelections): RegistrationDraft {
  const avatar: RegistrationDraft['avatar'] = { base }
  for (const { id, avatarKey } of slots) {
    const item = selections[id]
    if (item) avatar[avatarKey] = item
  }
  return { alias, avatar }
}

function CharacterArt({ base, selections, portrait = false }: {
  base: RegistrationBase
  selections: RegistrationSelections
  portrait?: boolean
}) {
  return <span className={portrait ? 'registration-portrait' : 'registration-character'} aria-hidden="true">
    {registrationLayers(base, selections).map(image =>
      <img key={image} src={image} width="1254" height="1254" alt="" />
    )}
  </span>
}

const stepLabels = ['เลือกตัวละคร', 'แต่งตัว', 'ตั้งชื่อ', 'ลงทะเบียน'] as const

function RegistrationProgress({ step }: { step: 0 | 1 | 2 | 3 }) {
  return <div className="registration-progress">
    <span className="registration-step"><span className="visually-hidden">ขั้นตอนที่ </span>{step + 1}/4</span>
    <span>{stepLabels[step]}</span>
    <span className="registration-progress-bars" aria-hidden="true">
      {stepLabels.map((label, index) => <i key={label} data-complete={index <= step} />)}
    </span>
  </div>
}

export function Registration() {
  const router = useRouter()
  const [base, setBase] = useState<RegistrationBase>(bases[0])
  const [outfits, setOutfits] = useState<Record<RegistrationBase, RegistrationSelections>>(registrationDefaults)
  const [alias, setAlias] = useState('')
  const [dressing, setDressing] = useState(false)
  const [welcome, setWelcome] = useState(false)
  const [recovery, setRecovery] = useState('')
  const [busy, setBusy] = useState(false)
  const [authError, setAuthError] = useState<{ registering: boolean; message: string } | null>(null)
  const [aliasError, setAliasError] = useState('')
  const nicknameDialog = useRef<HTMLDialogElement>(null)
  const signupDialog = useRef<HTMLDialogElement>(null)
  const nicknameField = useRef<HTMLInputElement>(null)
  const signupButton = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const authInProgress = useRef(false)
  const moveFocus = useRef(false)
  const reopenNickname = useRef(false)
  const welcomeDialog = useRef<HTMLDialogElement>(null)
  const selections = outfits[base]

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const resuming = params.get('resume') === '1'
    const interrupted = hasRegistrationAttempt()
    let shouldWelcome = false
    if (resuming || interrupted) {
      const saved = readRegistrationDraft()
      if (saved) {
        const restored = Object.fromEntries(slots.map(({ id, avatarKey }) => [id, saved.avatar[avatarKey]]))
        setBase(saved.avatar.base)
        setOutfits(current => ({ ...current, [saved.avatar.base]: restored }))
        setAlias(saved.alias)
        setDressing(true)
      }
      const reason = params.get('reason') ?? (saved ? 'cancelled' : 'expired')
      if (reason === 'alias' && saved) {
        reopenNickname.current = true
        setAliasError('บันทึกชื่อเล่นนี้ไม่ได้ กรุณาเปลี่ยนชื่อแล้วลองอีกครั้ง')
      } else {
        setRecovery(recoveryMessages[reason] ?? '')
      }
      if (interrupted) {
        try { clearRegistrationPending() } catch {}
      }
    } else if (hasBackend) {
      void browserClient().auth.getUser().then(({ data, error }) => {
        if (!active || error || !data.user) return
        window.location.replace('/lobby')
      }).catch(() => {})
    }

    if (!resuming && !interrupted) {
      try {
        shouldWelcome = sessionStorage.getItem('mingle-welcome-seen') !== '1'
        if (shouldWelcome) sessionStorage.setItem('mingle-welcome-seen', '1')
      } catch {
        shouldWelcome = false
      }
    }
    if (shouldWelcome) {
      setWelcome(true)
      requestAnimationFrame(() => welcomeDialog.current?.showModal())
    }

    function resumeFromCache(event: PageTransitionEvent) {
      if (!event.persisted) return
      authInProgress.current = false
      setBusy(false)
      if (hasRegistrationAttempt()) {
        try { clearRegistrationPending() } catch {}
        if (signupDialog.current?.open) {
          setAuthError({ registering: true, message: recoveryMessages.cancelled })
        } else {
          setRecovery(recoveryMessages.cancelled)
        }
      }
    }

    window.addEventListener('pageshow', resumeFromCache)
    return () => {
      active = false
      window.removeEventListener('pageshow', resumeFromCache)
    }
  }, [])

  useEffect(() => {
    if (moveFocus.current) {
      title.current?.focus()
      moveFocus.current = false
    }
    if (dressing && reopenNickname.current) {
      reopenNickname.current = false
      nicknameDialog.current?.showModal()
      nicknameField.current?.focus()
    }
  }, [dressing])

  function setStep(isDressing: boolean) {
    moveFocus.current = true
    setDressing(isDressing)
    setRecovery('')
    setAuthError(null)
  }

  function changeItem(slot: (typeof slots)[number]['id'], item: string | null) {
    setOutfits(current => ({ ...current, [base]: { ...current[base], [slot]: item } }))
  }

  function randomize() {
    const randomized: RegistrationSelections = {}
    for (const { id } of slots) {
      const alternatives = [
        null,
        ...registrationItems.filter(item => item.base === base && item.slot === id).map(item => item.id),
      ]
      randomized[id] = alternatives[Math.floor(Math.random() * alternatives.length)]
    }
    setOutfits(current => ({ ...current, [base]: randomized }))
  }

  function openNickname() {
    nicknameDialog.current?.showModal()
    nicknameField.current?.focus()
  }

  function continueFromWelcome() {
    welcomeDialog.current?.close()
    setWelcome(false)
  }

  function openSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = filterMessage(alias, 2, 20)
    if (!result.ok) {
      setAliasError(aliasErrors[result.error] ?? 'กรุณาตรวจสอบชื่อเล่นแล้วลองอีกครั้ง')
      nicknameField.current?.focus()
      return
    }
    setAlias(result.text)
    setAliasError('')
    setAuthError(null)
    nicknameDialog.current?.close()
    signupDialog.current?.showModal()
    signupButton.current?.focus()
  }

  async function signIn(registering: boolean) {
    if (authInProgress.current) return
    authInProgress.current = true
    setBusy(true)
    setAuthError(null)
    try {
      if (registering) {
        saveRegistrationDraft(makeDraft(base, alias, selections))
        markRegistrationPending()
      } else {
        try { clearRegistrationPending() } catch {}
      }
      const client = browserClient()
      const { data } = await client.auth.getUser()
      const destination = registering ? registrationCallbackPath : '/auth/callback'
      if (data.user) {
        window.location.assign(registering ? destination : '/lobby')
        return
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + '/auth/callback' },
      })
      if (error) throw error
    } catch {
      if (registering) {
        try { clearRegistrationPending() } catch {}
      }
      setAuthError({ registering, message: 'เปิดการเข้าสู่ระบบด้วย Google ไม่ได้ กรุณาลองอีกครั้ง' })
      setBusy(false)
      authInProgress.current = false
    }
  }

  function preview() {
    try {
      localStorage.setItem('mingle-outfit', JSON.stringify(makeDraft(base, alias, selections).avatar))
    } catch {
      // The preview lobby can still open when storage is unavailable.
    }
    router.push('/lobby?preview=1')
  }

  return <main className={'registration-room' + (dressing ? ' registration-room--dressing' : '') + (welcome ? ' registration-room--welcome' : '')}>
    <div className="registration-floor" aria-hidden="true" />
    <div className="registration-curtain" aria-hidden="true" />
    {!dressing && <>
      <div className="registration-mirror" aria-hidden="true" />
      <div className="registration-shelves" aria-hidden="true"><i /><i /></div>
    </>}
    <div className="registration-basket" aria-hidden="true" />
    {!dressing && <div className="registration-plant" aria-hidden="true"><i /><i /><i /></div>}
    <header className="registration-top">
      <Link href="/" className="registration-brand" aria-label="mingle หน้าหลัก">
        <span aria-hidden="true">✿</span> mingle
      </Link>
      {hasBackend && <button className="registration-text-button" onClick={() => void signIn(false)} disabled={busy}>
        เข้าสู่ระบบ
      </button>}
    </header>

    <div className="registration-layout">
      <section className="registration-stage" aria-labelledby="registration-title">
        <header className="registration-stage-heading">
          <RegistrationProgress step={dressing ? 1 : 0} />
          <h1 id="registration-title" ref={title} tabIndex={-1}>
            {dressing ? 'แต่งตัวให้ตัวละครเลย' : 'เลือกตัวละครได้เลย'}
          </h1>
          <p>{dressing ? 'เลือกชุดที่ชอบให้ตัวละครของคุณ' : 'เลือกตัวละครเพื่อเริ่มแต่งตัว'}</p>
          {recovery && <p className="registration-error" role="status">{recovery}</p>}
          {authError && !authError.registering && <p className="registration-error" role="alert">{authError.message}</p>}
        </header>
        {dressing
          ? <div className="registration-dressed">
            <CharacterArt base={base} selections={selections} />
            <span className="registration-character-label">{registrationCharacters[base].label}</span>
          </div>
          : <fieldset className="registration-bases">
            <legend className="visually-hidden">ตัวละคร</legend>
            {bases.map(choice => <label className="registration-base" key={choice}>
              <input className="visually-hidden" type="radio" name="registration-base" value={choice}
                checked={base === choice} onChange={() => setBase(choice)} />
              <CharacterArt base={choice} selections={outfits[choice]} />
              <span className="registration-character-label">{registrationCharacters[choice].label}</span>
            </label>)}
          </fieldset>}
      </section>

      {dressing && <section className="registration-wardrobe" aria-labelledby="registration-wardrobe-title">
        <h2 id="registration-wardrobe-title">ชุดเริ่มต้น</h2>
        <p>ลองชุดได้ก่อนยืนยันตัวละคร</p>
        <div className="registration-options">
          {slots.map(({ id, label }) => {
            const items = registrationItems.filter(item => item.slot === id && item.base === base)
            if (!items.length) return null
            return <fieldset key={id} className="registration-item-group">
              <legend>{label}</legend>
              <div>
                <label className="registration-item">
                  <input className="visually-hidden" type="radio" name={id} checked={!selections[id]}
                    onChange={() => changeItem(id, null)} />
                  <span className="registration-item-placeholder" aria-hidden="true">−</span>
                  <span>แบบเดิม</span>
                </label>
                {items.map(item => <label key={item.id} className="registration-item">
                  <input className="visually-hidden" type="radio" name={id} checked={selections[id] === item.id}
                    onChange={() => changeItem(id, item.id)} />
                  <img src={item.thumbnail} width="64" height="49" alt="" />
                  <span>{item.label}</span>
                </label>)}
              </div>
            </fieldset>
          })}
        </div>
        <div className="registration-actions">
          <button type="button" className="registration-secondary" onClick={() => setStep(false)}>เปลี่ยนตัวละคร</button>
          <button type="button" className="registration-secondary" onClick={randomize}>สุ่มชุด</button>
          <button type="button" className="registration-primary" onClick={openNickname}>ต่อไป ตั้งชื่อ</button>
        </div>
      </section>}
    </div>

    {!dressing && <div className="registration-next">
      <button type="button" className="registration-primary" onClick={() => setStep(true)}>ถัดไป</button>
    </div>}

    <dialog ref={welcomeDialog} className="registration-dialog registration-welcome" aria-labelledby="registration-welcome-title" onClose={continueFromWelcome}>
      <div className="registration-welcome-awning" aria-hidden="true" />
      <Link href="/" className="registration-welcome-brand" aria-label="mingle">mingle<span>✿</span></Link>
      <button type="button" className="registration-welcome-close" aria-label="ปิด" onClick={continueFromWelcome}>×</button>
      <div className="registration-welcome-content">
        <CharacterArt base="male" selections={{}} />
        <section>
          <h1 id="registration-welcome-title">ยินดีต้อนรับสู่ <span>mingle</span></h1>
          <p>พื้นที่ที่คุณจะได้พบเพื่อนใหม่และเริ่มบทสนทนาในแบบของคุณ</p>
          <p>เลือกตัวละคร แต่งตัว และตั้งชื่อ เพื่อให้เพื่อนจดจำคุณได้</p>
          <p>จากนั้นเลือกบรรยากาศและหัวข้อที่สนใจ เพื่อพบกับเพื่อนใหม่</p>
          <p>มาร่วมสร้างบทสนทนาดี ๆ และทำความรู้จักกันอย่างสบายใจ</p>
          <button type="button" className="registration-primary" onClick={continueFromWelcome}>มาดูวิธีเล่นเลย <span aria-hidden="true">›</span></button>
        </section>
      </div>
    </dialog>

    <dialog ref={nicknameDialog} className="registration-dialog" aria-labelledby="registration-name-title">
      <form onSubmit={openSignup} noValidate>
        <RegistrationProgress step={2} />
        <CharacterArt base={base} selections={selections} portrait />
        <h1 id="registration-name-title">ตั้งชื่อตัวละคร</h1>
        <p>คนที่คุยด้วยจะเห็นชื่อเล่นนี้</p>
        <div className="registration-field">
          <label htmlFor="registration-alias">ชื่อเล่น</label>
          <input id="registration-alias" ref={nicknameField} value={alias} autoComplete="nickname"
            aria-describedby={aliasError ? 'registration-alias-hint registration-alias-error' : 'registration-alias-hint'}
            aria-invalid={Boolean(aliasError)} onChange={event => { setAlias(event.target.value); setAliasError('') }} />
          <small id="registration-alias-hint">2–20 ตัวอักษร</small>
          {aliasError && <p id="registration-alias-error" className="registration-error" role="alert">{aliasError}</p>}
        </div>
        <div className="registration-actions">
          <button type="button" className="registration-secondary" onClick={() => nicknameDialog.current?.close()}>ย้อนกลับ</button>
          <button type="submit" className="registration-primary">บันทึกชื่อ</button>
        </div>
      </form>
    </dialog>

    <dialog ref={signupDialog} className="registration-dialog" aria-labelledby="registration-signup-title">
      <RegistrationProgress step={3} />
      <CharacterArt base={base} selections={selections} portrait />
      <h1 id="registration-signup-title">เก็บตัวละครไว้ ไม่ให้หาย</h1>
      <p>ชื่อเล่นของคุณ <strong className="registration-alias">{alias}</strong></p>
      <div className="registration-signup">
        <button type="button" ref={signupButton} className="registration-google" disabled={busy}
          onClick={hasBackend ? () => void signIn(true) : preview}>
          {hasBackend && <span className="registration-google-mark" aria-hidden="true">G</span>}
          {hasBackend ? (busy ? 'กำลังเปิด Google…' : 'เข้าด้วย Google') : 'เข้าสู่ล็อบบี้ตัวอย่าง'}
        </button>
        {authError?.registering && <p className="registration-error" role="alert">{authError.message}</p>}
        {hasBackend
          ? <small>เมื่อสมัคร คุณยอมรับ <Link href="/terms" target="_blank" rel="noopener">ข้อกำหนดและความเป็นส่วนตัว</Link></small>
          : <small>โหมดตัวอย่างใช้ข้อมูลจำลอง</small>}
      </div>
      <div className="registration-actions">
        <button type="button" className="registration-secondary" disabled={busy}
          onClick={() => { signupDialog.current?.close(); openNickname() }}>แก้ชื่อเล่น</button>
        <button type="button" className="registration-secondary" disabled={busy}
          onClick={() => signupDialog.current?.close()}>ยกเลิก</button>
      </div>
    </dialog>
  </main>
}
