import type { Avatar } from './model'
import { isRegistrationBase, type RegistrationBase } from './registration-assets'

const draftKey = 'mingle-registration-draft'
const pendingKey = 'mingle-registration-pending'
const pendingUserKey = 'mingle-registration-user'
const pendingLifetimeMs = 60 * 60 * 1000

export const registrationCallbackPath = '/auth/callback'

export type RegistrationDraft = {
  alias: string
  avatar: Avatar & { base: RegistrationBase }
}

export function saveRegistrationDraft(draft: RegistrationDraft) {
  sessionStorage.setItem(draftKey, JSON.stringify(draft))
}

export function readRegistrationDraft(): RegistrationDraft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')
    if (typeof draft?.alias !== 'string' || !isRegistrationBase(draft?.avatar?.base)) return null
    return draft
  } catch {
    return null
  }
}

export function markRegistrationPending() {
  sessionStorage.setItem(pendingKey, String(Date.now()))
  sessionStorage.removeItem(pendingUserKey)
}

function pendingTimestamp() {
  try {
    return sessionStorage.getItem(pendingKey)
  } catch {
    return null
  }
}

export function hasRegistrationAttempt() {
  return pendingTimestamp() !== null
}

export function hasPendingRegistration() {
  const startedAt = Number(pendingTimestamp())
  const elapsed = Date.now() - startedAt
  return startedAt > 0 && elapsed >= 0 && elapsed < pendingLifetimeMs
}

export function bindPendingRegistration(userId: string) {
  const current = sessionStorage.getItem(pendingUserKey)
  if (current && current !== userId) return false
  sessionStorage.setItem(pendingUserKey, userId)
  return true
}

export function clearRegistrationPending() {
  try {
    sessionStorage.removeItem(pendingUserKey)
    sessionStorage.removeItem(pendingKey)
  } catch {
    // Storage may be disabled after an OAuth attempt.
  }
}

export function clearRegistrationDraft() {
  clearRegistrationPending()
  sessionStorage.removeItem(draftKey)
}
