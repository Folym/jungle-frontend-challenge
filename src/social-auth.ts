import type { SupabaseClient, User } from '@supabase/supabase-js'
import { authSearch, clearSession, googleOnlyAuth, readOAuthUser, setOAuthUser, type SocialProvider } from './session'

export const realSocialAuth = googleOnlyAuth || import.meta.env.VITE_SOCIAL_AUTH === 'supabase'
export const realPasswordAuth = !googleOnlyAuth && import.meta.env.VITE_PASSWORD_AUTH === 'supabase'
const callbackPath = '/auth/callback'
const returnKey = 'kurio-oauth-return'
const errorKey = 'kurio-oauth-error'
let clientPromise: Promise<SupabaseClient> | undefined

function getClient() {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Configure a URL e a chave pública do Supabase para autenticar.')
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, key, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: false,
        ...(googleOnlyAuth ? { storageKey: 'kurio-google-auth' } : {}),
      },
    }),
  )
  return clientPromise
}

function canUseAccount(user?: User | null): user is User & { email: string } {
  return Boolean(user?.email && user.email_confirmed_at &&
    (!googleOnlyAuth || user.identities?.some((identity) => identity.provider === 'google')))
}

function syncUser(user?: User | null) {
  if (!canUseAccount(user)) {
    setOAuthUser(null)
    return
  }
  const google = user.identities?.find((identity) => identity.provider === 'google')?.identity_data
  const fullName = (googleOnlyAuth ? google?.full_name ?? google?.name : user.user_metadata.username)
    ?? user.user_metadata.full_name
  setOAuthUser({
    id: `oauth:${user.id}`,
    username: typeof fullName === 'string' && fullName.trim() ? fullName : user.email.split('@')[0],
    email: user.email,
  })
}

export function takeSocialError() {
  const message = sessionStorage.getItem(errorKey) ?? ''
  sessionStorage.removeItem(errorKey)
  return message
}

export async function authenticateWithPassword(
  values: { username?: string; email: string; password: string },
  registration: boolean,
  next?: string,
) {
  const client = await getClient()
  const { email, password } = values
  const { data, error } = registration
    ? await client.auth.signUp({
      email,
      password,
      options: {
        data: { username: values.username },
        emailRedirectTo: new URL(callbackPath, window.location.origin).href,
      },
    })
    : await client.auth.signInWithPassword({ email, password })

  if (error) {
    if (error.code === 'invalid_credentials') throw new Error('E-mail ou senha incorretos.')
    if (error.code === 'email_not_confirmed') throw new Error('Confirme seu e-mail antes de entrar.')
    if (error.code === 'weak_password') throw new Error('Escolha uma senha mais forte.')
    if (error.status === 429) throw new Error('Muitas tentativas. Aguarde e tente novamente.')
    throw new Error('Não foi possível autenticar. Tente novamente.')
  }

  if (registration && !data.session) {
    localStorage.setItem(returnKey, authSearch({ next }).next ?? '/')
    return { pendingEmail: true } as const
  }
  syncUser(data.session?.user)
  if (!readOAuthUser()) throw new Error('Não foi possível iniciar a sessão.')
  return { managedSession: true } as const
}

export async function startSocialSignIn(provider: SocialProvider, next?: string) {
  if (googleOnlyAuth && provider !== 'google') throw new Error('Entre com sua conta Google.')
  const client = await getClient()
  const { data, error } = await client.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: new URL(callbackPath, window.location.origin).href,
      skipBrowserRedirect: true,
      queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
    },
  })
  if (error || !data.url) throw new Error('Não foi possível abrir o login do provedor.')
  localStorage.setItem(returnKey, authSearch({ next }).next ?? '/')
  window.location.assign(data.url)
}

export async function initializeSocialAuth() {
  if (window.location.pathname === callbackPath) {
    const next = authSearch({ next: localStorage.getItem(returnKey) }).next
    localStorage.removeItem(returnKey)
    const login = new URL('/login', window.location.origin)
    if (next) login.searchParams.set('next', next)
    try {
      const code = new URLSearchParams(window.location.search).get('code')
      if ((!realSocialAuth && !realPasswordAuth) || !code) throw new Error()
      const client = await getClient()
      const { data, error } = await client.auth.exchangeCodeForSession(code)
      if (error || !canUseAccount(data.session?.user)) throw new Error()
      clearSession()
      window.location.replace(next ?? '/')
    } catch {
      sessionStorage.setItem(errorKey, googleOnlyAuth
        ? 'Não foi possível concluir o login com Google. Tente novamente.'
        : 'Não foi possível concluir a autenticação. Se você já confirmou o e-mail, entre com sua senha.')
      window.location.replace(login.href)
    }
    return false
  }

  if ((realSocialAuth || realPasswordAuth) && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
    const client = await getClient()
    const { data } = await client.auth.getSession()
    syncUser(data.session?.user)
    client.auth.onAuthStateChange((_event, session) => syncUser(session?.user))
  }
  return true
}

export async function signOutSocialUser() {
  if (!readOAuthUser()) return
  const client = await getClient()
  const { error } = await client.auth.signOut({ scope: 'local' })
  if (error) throw error
  setOAuthUser(null)
}
