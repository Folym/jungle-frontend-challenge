export interface LocalUser {
  id: string
  username: string
  email: string
}

export interface MockSession {
  user: LocalUser
  token: string
  expiresAt: number
}

export type AuthResult = MockSession | { confirmationId: string }
export type SocialProvider = 'google' | 'facebook'

export interface VerificationMessage {
  email: string
  code: string
  expiresAt: number
}

export const sessionKey = 'kurio-test-session'
export const googleOnlyAuth = import.meta.env.VITE_SOCIAL_AUTH === 'google'
const managedPasswordAuth = import.meta.env.VITE_PASSWORD_AUTH === 'supabase'
const listeners = new Set<() => void>()
let oauthUser: LocalUser | null = null
let lastStored: string | null | undefined
let mockSession: MockSession | null = null

function notify() {
  for (const listener of listeners) listener()
}

window.addEventListener('storage', (event) => {
  if (event.key === sessionKey || event.key === null) notify()
})

export function subscribeSession(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setOAuthUser(user: LocalUser | null) {
  if (oauthUser?.id === user?.id && oauthUser?.username === user?.username && oauthUser?.email === user?.email) return
  oauthUser = user
  notify()
}

export function readOAuthUser() {
  return oauthUser
}

export function readMockSession() {
  if (managedPasswordAuth || googleOnlyAuth) return null
  const stored = localStorage.getItem(sessionKey)
  if (stored === lastStored) return mockSession
  lastStored = stored
  try {
    const value = JSON.parse(stored ?? 'null') as MockSession | null
    mockSession = value && typeof value.token === 'string' && Number.isFinite(value.expiresAt) &&
      typeof value.user?.id === 'string' && typeof value.user.username === 'string' &&
      typeof value.user.email === 'string' ? value : null
  } catch {
    mockSession = null
  }
  return mockSession
}

export function readSession(): LocalUser | null {
  return oauthUser ?? readMockSession()?.user ?? null
}

export function saveSession(session: MockSession) {
  localStorage.setItem(sessionKey, JSON.stringify(session))
  notify()
}

type SessionEndReason = 'logout' | 'expired'

export function sessionEndReason(): SessionEndReason | undefined {
  try {
    const state = JSON.parse(localStorage.getItem(sessionKey) ?? 'null')
    if (state?.ended === 'logout' || state?.ended === 'expired') return state.ended
  } catch {
    return undefined
  }
}

export function clearSession(reason?: SessionEndReason) {
  if (reason) localStorage.setItem(sessionKey, JSON.stringify({ ended: reason }))
  else localStorage.removeItem(sessionKey)
  notify()
}

export function authSearch(params: Record<string, unknown>): { next?: string; registered?: boolean; expired?: boolean; loggedOut?: boolean } {
  const next = params.next
  const isInternal = typeof next === 'string' &&
    /^\/(?:nft\/[a-z0-9-]+|carrinho|pagamento|perfil|carteiras|confirmacao(?:\?pedido=[a-f0-9-]{36})?)$/.test(next)
  return { next: isInternal ? next : undefined, registered: params.registered === true ? true : undefined,
    expired: params.expired === true ? true : undefined, loggedOut: params.loggedOut === true ? true : undefined }
}
