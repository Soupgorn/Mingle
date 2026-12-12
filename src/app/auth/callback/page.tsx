'use client'

import Link from 'next/link'
import { LoadingScreen } from '../../../components/loading-screen'
import { useEffect, useRef, useState } from 'react'
import type { Profile } from '../../../lib/client/model'
import {
  bindPendingRegistration,
  clearRegistrationDraft,
  clearRegistrationPending,
  hasPendingRegistration,
  hasRegistrationAttempt,
  readRegistrationDraft,
  type RegistrationDraft,
} from '../../../lib/client/registration-draft'
import { api, browserClient, errorMessage } from '../../../lib/client/supabase'

const aliasErrors = ['invalid-alias', 'too-short', 'too-long', 'blocked-link', 'phone-number']

function resumeRegistration(reason: string) {
  clearRegistrationPending()
  window.location.replace('/register?resume=1&reason=' + reason)
}

export default function Callback() {
  const [status, setStatus] = useState<'sign-in' | 'saving' | 'auth-error' | 'save-error'>('sign-in')
  const [problem, setProblem] = useState('')
  const started = useRef(false)
  const pending = useRef<{ draft: RegistrationDraft; userId: string } | null>(null)

  async function saveProfile(draft: RegistrationDraft, userId: string) {
    setStatus('saving')
    try {
      const { data } = await browserClient().auth.getSession()
      if (data.session?.user.id !== userId) {
        resumeRegistration('cancelled')
        return
      }
      const { profile } = await api<{ profile: Profile | null }>('profile/init', { ...draft, expectedUserId: userId })
      if (!profile) throw new Error('profile-not-found')
      clearRegistrationDraft()
      window.location.replace('/lobby')
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      if (code === 'registration-session-changed') {
        resumeRegistration('cancelled')
        return
      }
      if (aliasErrors.includes(code) || code === 'invalid-avatar') {
        resumeRegistration(code === 'invalid-avatar' ? 'invalid' : 'alias')
        return
      }
      setProblem(errorMessage(error))
      setStatus('save-error')
    }
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    async function complete() {
      const parameters = new URLSearchParams(window.location.search)
      const registration = parameters.get('registration') === '1' || hasRegistrationAttempt()
      const fragment = new URLSearchParams(window.location.hash.slice(1))
      if ([parameters, fragment].some(part => part.has('error') || part.has('error_code'))) {
        if (registration) {
          resumeRegistration('cancelled')
          return
        }
        throw new Error('oauth-cancelled')
      }
      const draft = registration ? readRegistrationDraft() : null
      if (registration && (!hasPendingRegistration() || !draft)) {
        resumeRegistration('expired')
        return
      }

      const client = browserClient()
      const code = parameters.get('code')
      let session
      if (code) {
        const { data, error } = await client.auth.exchangeCodeForSession(code)
        if (error || !data.session) {
          if (registration) {
            resumeRegistration('cancelled')
            return
          }
          throw new Error('oauth-exchange-failed')
        }
        session = data.session
      } else {
        const { data } = await client.auth.getSession()
        session = data.session
      }
      if (!session) {
        if (registration) {
          resumeRegistration('cancelled')
          return
        }
        throw new Error('missing-session')
      }
      if (!draft) {
        window.location.replace('/lobby')
        return
      }
      if (!bindPendingRegistration(session.user.id)) {
        resumeRegistration('cancelled')
        return
      }
      if (code) window.history.replaceState(window.history.state, '', window.location.pathname + '?registration=1')
      pending.current = { draft, userId: session.user.id }
      await saveProfile(draft, session.user.id)
    }
    void complete().catch(() => setStatus('auth-error'))
  }, [])

  const title = {
    'sign-in': 'กำลังเข้าสู่ระบบ…',
    saving: 'กำลังบันทึกตัวละคร…',
    'auth-error': 'เข้าสู่ระบบไม่สำเร็จ',
    'save-error': 'บันทึกตัวละครไม่สำเร็จ',
  }[status]
  if (status === 'sign-in' || status === 'saving') return <LoadingScreen label={title} />

  return <main className="shell paper standalone">
    <h1>{title}</h1>
    {status === 'auth-error' && <Link href="/register?resume=1">กลับไปลองใหม่</Link>}
    {status === 'save-error' && <div>
      <p role="alert">{problem}</p>
      <button className="primary" type="button" onClick={() => {
        if (pending.current) void saveProfile(pending.current.draft, pending.current.userId)
      }}>ลองบันทึกอีกครั้ง</button>
      <Link href="/register?resume=1" onClick={clearRegistrationPending}>กลับไปแต่งตัวละคร</Link>
    </div>}
  </main>
}
