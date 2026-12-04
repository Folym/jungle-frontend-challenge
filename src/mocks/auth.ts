import { http, HttpResponse } from 'msw'
import type { AuthResult, LocalUser, SocialProvider, VerificationMessage } from '../session'

interface Account extends LocalUser {
  salt?: number[]
  passwordHash?: number[]
  verifiedAt?: number
  confirmation?: Omit<VerificationMessage, 'email'> & { attempts: number }
  provider?: SocialProvider
}

const accountsKey = 'kurio-test-accounts'

function readAccounts(): Account[] {
  try {
    const accounts = JSON.parse(localStorage.getItem(accountsKey) ?? '[]')
    return Array.isArray(accounts) ? accounts : []
  } catch {
    return []
  }
}

async function hashPassword(password: string, salt: number[]) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt), iterations: 600_000,
  }, key, 256)
  return Array.from(new Uint8Array(bits))
}

function failure(message: string, status: number) {
  return HttpResponse.json({ message }, { status })
}

function userResponse({ id, username, email }: Account, status: number) {
  return HttpResponse.json<AuthResult>({ user: { id, username, email } }, { status })
}

function saveAccounts(accounts: Account[]) {
  localStorage.setItem(accountsKey, JSON.stringify(accounts))
}

function issueCode(account: Account) {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000
  account.confirmation = {
    code: String(value).padStart(6, '0'),
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
  }
}

function confirmationResponse(account: Account, status: number) {
  return HttpResponse.json<AuthResult>({ confirmationId: account.id }, { status })
}

export const authHandlers = [
  http.post('/api/auth/register', async ({ request }) => {
    const body = await request.json() as Record<string, unknown> | null
    const username = typeof body?.username === 'string' ? body.username.trim() : ''
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    if (username.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
      return failure('Informe um nome, um e-mail válido e uma senha com pelo menos 8 caracteres.', 400)
    }
    if (/^colecionador\.(google|facebook)@kurio\.example$/.test(email)) {
      return failure('Este endereço está reservado para a demonstração de login social.', 409)
    }

    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    const passwordHash = await hashPassword(password, salt)
    const accounts = readAccounts()
    if (accounts.some((account) => account.email === email)) {
      return failure('Já existe uma conta com este e-mail.', 409)
    }

    const account = { id: crypto.randomUUID(), username, email, salt, passwordHash }
    issueCode(account)
    saveAccounts([...accounts, account])
    return confirmationResponse(account, 201)
  }),
  http.post('/api/auth/login', async ({ request }) => {
    const body = await request.json() as Record<string, unknown> | null
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    const initial = readAccounts().find((entry) => entry.email === email)
    if (!initial?.salt || !initial.passwordHash || !password) return failure('E-mail ou senha incorretos.', 401)

    const { salt, passwordHash } = initial
    const hash = await hashPassword(password, salt)
    if (hash.some((byte, index) => byte !== passwordHash[index])) {
      return failure('E-mail ou senha incorretos.', 401)
    }
    const accounts = readAccounts()
    const account = accounts.find((entry) => entry.id === initial.id)
    if (!account) return failure('E-mail ou senha incorretos.', 401)
    if (!account.verifiedAt) {
      if (!account.confirmation) {
        issueCode(account)
        saveAccounts(accounts)
      }
      return confirmationResponse(account, 200)
    }
    return userResponse(account, 200)
  }),
  http.get('/api/auth/confirmation/:id/inbox', ({ params }) => {
    const account = readAccounts().find((entry) => entry.id === params.id)
    if (!account?.confirmation) return failure('Nenhuma confirmação pendente.', 404)
    return HttpResponse.json<VerificationMessage>({
      email: account.email, code: account.confirmation.code, expiresAt: account.confirmation.expiresAt,
    })
  }),
  http.post('/api/auth/confirmation/:id/resend', ({ params }) => {
    const accounts = readAccounts()
    const account = accounts.find((entry) => entry.id === params.id)
    if (!account?.confirmation) return failure('Nenhuma confirmação pendente.', 404)
    issueCode(account)
    saveAccounts(accounts)
    return new HttpResponse(null, { status: 204 })
  }),
  http.post('/api/auth/confirmation/:id', async ({ params, request }) => {
    const body = await request.json() as { code?: unknown } | null
    const accounts = readAccounts()
    const account = accounts.find((entry) => entry.id === params.id)
    const confirmation = account?.confirmation
    if (!account || !confirmation) return failure('Nenhuma confirmação pendente.', 404)
    if (confirmation.expiresAt <= Date.now()) return failure('O código expirou. Solicite um novo.', 410)
    if (confirmation.attempts >= 5) return failure('Limite de tentativas atingido. Solicite um novo código.', 429)
    if (body?.code !== confirmation.code) {
      confirmation.attempts++
      saveAccounts(accounts)
      return failure('Código incorreto.', 400)
    }
    account.verifiedAt = Date.now()
    delete account.confirmation
    saveAccounts(accounts)
    return new HttpResponse(null, { status: 204 })
  }),
  http.post('/api/auth/social/:provider', ({ params }) => {
    const { provider } = params
    if (provider !== 'google' && provider !== 'facebook') return failure('Provedor indisponível.', 404)
    const accounts = readAccounts()
    const existing = accounts.find((entry) => entry.provider === provider)
    if (existing) return userResponse(existing, 200)

    const account: Account = {
      id: crypto.randomUUID(),
      username: provider === 'google' ? 'Colecionador Google' : 'Colecionador Facebook',
      email: `colecionador.${provider}@kurio.example`,
      verifiedAt: Date.now(),
      provider,
    }
    saveAccounts([...accounts, account])
    return userResponse(account, 201)
  }),
]
