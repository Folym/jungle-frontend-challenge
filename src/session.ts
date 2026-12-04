export interface LocalUser {
  id: string
  username: string
  email: string
}

export type AuthResult = { user: LocalUser } | { confirmationId: string }
export type SocialProvider = 'google' | 'facebook'

export interface VerificationMessage {
  email: string
  code: string
  expiresAt: number
}

const sessionKey = 'kurio-test-session'
const managedPasswordAuth = import.meta.env.VITE_PASSWORD_AUTH === 'supabase'
let oauthUser: LocalUser | null = null

export function setOAuthUser(user: LocalUser | null) {
  oauthUser = user
}

export function readOAuthUser() {
  return oauthUser
}

export function readSession(): LocalUser | null {
  if (oauthUser) return oauthUser
  if (managedPasswordAuth) return null
  try {
    const user = JSON.parse(localStorage.getItem(sessionKey) ?? 'null')
    return user && typeof user.id === 'string' && typeof user.username === 'string' &&
      typeof user.email === 'string' ? user : null
  } catch {
    return null
  }
}

export function saveSession(user: LocalUser) {
  localStorage.setItem(sessionKey, JSON.stringify(user))
}

export function clearSession() {
  localStorage.removeItem(sessionKey)
}

export function authSearch(params: Record<string, unknown>): { next?: string; registered?: boolean } {
  const next = params.next
  const isInternal = typeof next === 'string' &&
    /^\/(?:nft\/[a-z0-9-]+|carrinho|pagamento|perfil|carteiras|confirmacao)$/.test(next)
  return { next: isInternal ? next : undefined, registered: params.registered === true ? true : undefined }
}
