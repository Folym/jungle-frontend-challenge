import { validAvatarDataUrl } from '../avatar'
import { http, HttpResponse } from 'msw'
import { passwordMaxLength, passwordMinLength, profileTextFields, validNewPassword, type Profile, type ProfileUpdate } from '../account'
import { readOAuthUser } from '../session'
import { issueSession, mockUserId, sessionHandlers } from './session'
import type { AuthResult, LocalUser, SocialProvider, VerificationMessage } from '../session'

interface Account extends LocalUser {
  salt?: number[]
  passwordHash?: number[]
  verifiedAt?: number
  confirmation?: Omit<VerificationMessage, 'email'> & { attempts: number }
  provider?: SocialProvider
  profile?: Pick<Profile, 'displayName' | 'ens' | 'avatar'>
}

const accountsKey = 'kurio-test-accounts'

function withAccountsLock<T>(action: () => T) {
  return navigator.locks ? navigator.locks.request(accountsKey, action) : action()
}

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
  return HttpResponse.json<AuthResult>(issueSession({ id, username, email }), { status })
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
    const body = await request.json().catch(() => null) as Record<string, unknown> | null
    const username = typeof body?.username === 'string' ? body.username.trim() : ''
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    if (username.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !validNewPassword(password)) {
      return failure(`Informe um nome, um e-mail válido e uma senha de ${passwordMinLength} a ${passwordMaxLength} caracteres.`, 400)
    }
    if (/^colecionador\.(google|facebook)@kurio\.example$/.test(email)) {
      return failure('Este endereço está reservado para a demonstração de login social.', 409)
    }

    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    const passwordHash = await hashPassword(password, salt)
    return withAccountsLock(() => {
      const accounts = readAccounts()
      if (accounts.some((account) => account.email === email)) {
        return failure('Já existe uma conta com este e-mail.', 409)
      }

      const account = { id: crypto.randomUUID(), username, email, salt, passwordHash }
      issueCode(account)
      saveAccounts([...accounts, account])
      return confirmationResponse(account, 201)
    })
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
    return withAccountsLock(() => {
      const accounts = readAccounts()
      const account = accounts.find((entry) => entry.id === initial.id)
      if (!account || account.email !== email || account.passwordHash?.join() !== passwordHash.join()) {
        return failure('E-mail ou senha incorretos.', 401)
      }
      if (!account.verifiedAt) {
        if (!account.confirmation) {
          issueCode(account)
          saveAccounts(accounts)
        }
        return confirmationResponse(account, 200)
      }
      return userResponse(account, 200)
    })
  }),
  http.get('/api/auth/confirmation/:id/inbox', ({ params }) => {
    const account = readAccounts().find((entry) => entry.id === params.id)
    if (!account?.confirmation) return failure('Nenhuma confirmação pendente.', 404)
    return HttpResponse.json<VerificationMessage>({
      email: account.email, code: account.confirmation.code, expiresAt: account.confirmation.expiresAt,
    })
  }),
  http.post('/api/auth/confirmation/:id/resend', ({ params }) => {
    return withAccountsLock(() => {
      const accounts = readAccounts()
      const account = accounts.find((entry) => entry.id === params.id)
      if (!account?.confirmation) return failure('Nenhuma confirmação pendente.', 404)
      issueCode(account)
      saveAccounts(accounts)
      return new HttpResponse(null, { status: 204 })
    })
  }),
  http.post('/api/auth/confirmation/:id', async ({ params, request }) => {
    const body = await request.json() as { code?: unknown } | null
    return withAccountsLock(() => {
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
    })
  }),
  http.post('/api/auth/social/:provider', ({ params }) => {
    const { provider } = params
    if (provider !== 'google' && provider !== 'facebook') return failure('Provedor indisponível.', 404)
    return withAccountsLock(() => {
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
    })
  }),
]

function findUser(id: string): LocalUser | undefined {
  const account = readAccounts().find((entry) => entry.id === id && entry.verifiedAt !== undefined)
  if (account) {
    const { username, email } = account
    return { id, username, email }
  }
  const oauth = readOAuthUser()
  if (oauth?.id === id) return oauth
}

function readExternalProfile(id: string): ProfileUpdate | undefined {
  try {
    return JSON.parse(localStorage.getItem(`kurio-external-profile:${id}`) ?? 'null') ?? undefined
  } catch {
    return undefined
  }
}

function getProfile(user: LocalUser): Profile {
  const account = readAccounts().find(({ id }) => id === user.id)
  const external = !account ? readExternalProfile(user.id) : undefined
  const fields = account?.profile ?? external
  return {
    username: external?.username ?? user.username,
    displayName: fields?.displayName ?? user.username,
    email: user.email,
    ens: fields?.ens ?? '',
    avatar: fields?.avatar ?? null,
    canChangePassword: Boolean(account?.passwordHash),
    canChangeEmail: Boolean(account && !account.provider),
  }
}

function parseProfileUpdate(body: unknown): ProfileUpdate | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return
  const fields = body as Record<string, unknown>
  const limits = {
    username: { min: 2, max: 48 },
    displayName: { min: 2, max: 80 },
    email: { min: 1, max: 254 },
    ens: { min: 0, max: 80 },
  }
  const update: ProfileUpdate = {}
  for (const field of profileTextFields) {
    if (!Object.hasOwn(fields, field)) continue
    const raw = fields[field]
    if (typeof raw !== 'string') return
    const value = raw.trim()
    if (value.length < limits[field].min || value.length > limits[field].max) return
    update[field] = field === 'email' ? value.toLowerCase() : value
  }
  if (update.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(update.email)) return
  if (update.ens && !/^(?:[\p{L}\p{N}-]+\.)+eth$/iu.test(update.ens)) return
  if (Object.hasOwn(fields, 'avatar')) {
    if (fields.avatar !== null && typeof fields.avatar !== 'string') return
    update.avatar = fields.avatar
  }
  if (Object.keys(update).length) return update
}

async function profileResponse(profile: Profile) {
  if (profile.avatar !== null && !(await validAvatarDataUrl(profile.avatar))) profile.avatar = null
  return profile
}

export const profileHandlers = [
  ...sessionHandlers(findUser),
  http.get('/api/profile', async ({ request }) => {
    const id = mockUserId(request)
    const user = id && findUser(id)
    if (!user) return failure('Entre para acessar o perfil.', 401)
    const profile = await profileResponse(getProfile(user))
    if (mockUserId(request) !== id) return failure('Sessão expirada ou inválida.', 401)
    return HttpResponse.json(profile)
  }),
  http.patch('/api/profile', async ({ request }) => {
    const body: unknown = await request.json().catch(() => null)
    const id = mockUserId(request)
    if (!id) return failure('Entre para atualizar o perfil.', 401)
    const changes = parseProfileUpdate(body)
    if (!changes) return failure('Confira nome, usuário, e-mail, ENS e formato ou tamanho do avatar.', 400)
    if (typeof changes.avatar === 'string' && !(await validAvatarDataUrl(changes.avatar))) {
      return failure('O avatar não contém uma imagem PNG, JPEG ou WebP válida de até 256 KiB.', 400)
    }

    const result = await withAccountsLock(() => {
      if (mockUserId(request) !== id) return failure('Sessão expirada ou inválida.', 401)
      const user = findUser(id)
      if (!user) return failure('Entre para atualizar o perfil.', 401)
      const current = getProfile(user)
      const accounts = readAccounts()
      const account = accounts.find((entry) => entry.id === id)
      if (changes.email !== undefined && changes.email !== current.email.toLowerCase()) {
        if (!current.canChangeEmail) return failure('O e-mail desta conta é gerenciado pelo provedor.', 403)
        if (accounts.some((entry) => entry.id !== id && entry.email === changes.email) ||
          /^colecionador\.(google|facebook)@kurio\.example$/.test(changes.email)) {
          return failure('Já existe uma conta com este e-mail.', 409)
        }
      }
      const profile = { ...current, ...changes }
      if (account) {
        account.username = profile.username
        account.email = profile.email
        const { displayName, ens, avatar } = profile
        account.profile = { displayName, ens, avatar }
        saveAccounts(accounts)
      } else {
        const { username, displayName, email, ens, avatar } = profile
        localStorage.setItem(`kurio-external-profile:${id}`, JSON.stringify({ username, displayName, email, ens, avatar }))
      }
      return profile
    })
    if (result instanceof Response) return result
    const response = changes.avatar === undefined ? await profileResponse(result) : result
    if (mockUserId(request) !== id) return failure('Sessão expirada ou inválida.', 401)
    return HttpResponse.json(response)
  }),
  http.patch('/api/profile/password', async ({ request }) => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null
    const id = mockUserId(request)
    if (!id) return failure('Entre para alterar a senha.', 401)
    const initial = readAccounts().find((account) => account.id === id)
    if (!initial?.salt || !initial.passwordHash) return failure('A senha desta conta é gerenciada pelo provedor.', 403)
    const { currentPassword, newPassword } = body ?? {}
    if (typeof currentPassword !== 'string' || !currentPassword ||
      !validNewPassword(newPassword) || currentPassword === newPassword) {
      return failure(`Informe a senha atual e uma senha diferente de ${passwordMinLength} a ${passwordMaxLength} caracteres.`, 400)
    }
    const previousHash = initial.passwordHash.join()
    const currentHash = await hashPassword(currentPassword, initial.salt)
    if (currentHash.join() !== previousHash) return failure('A senha atual está incorreta.', 400)
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    const passwordHash = await hashPassword(newPassword, salt)
    return withAccountsLock(() => {
      if (mockUserId(request) !== id) return failure('Sessão expirada ou inválida.', 401)
      const accounts = readAccounts()
      const account = accounts.find((entry) => entry.id === id)
      if (!account || account.passwordHash?.join() !== previousHash) {
        return failure('A senha mudou durante a operação. Tente novamente.', 409)
      }
      Object.assign(account, { salt, passwordHash })
      saveAccounts(accounts)
      return new HttpResponse(null, { status: 204 })
    })
  }),
]
