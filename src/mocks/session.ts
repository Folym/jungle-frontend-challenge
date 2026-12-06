import { http, HttpResponse } from 'msw'
import { readMockSession, readOAuthUser, type LocalUser, type MockSession } from '../session'

const storageKey = 'kurio-mock-session-tokens'
const sessionDuration = 60 * 60 * 1000

type TokenRecord = Pick<MockSession, 'expiresAt'> & { userId: string }

function readTokens(): Record<string, TokenRecord> {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

export function issueSession(user: LocalUser): MockSession {
  const token = crypto.randomUUID()
  const now = Date.now()
  const expiresAt = now + sessionDuration
  const tokens = Object.fromEntries(Object.entries(readTokens()).filter(([, entry]) => entry.expiresAt > now))
  const previous = readMockSession()?.token
  if (previous) delete tokens[previous]
  tokens[token] = { userId: user.id, expiresAt }
  localStorage.setItem(storageKey, JSON.stringify(tokens))
  return { user, token, expiresAt }
}

export function activeToken(request: Request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([\w-]+)$/)?.[1]
  return activeTokenValue(token)
}

export function activeTokenValue(token: string | undefined) {
  if (!token) return
  const entry = readTokens()[token]
  if (!entry || entry.expiresAt <= Date.now()) return
  return { token, ...entry }
}

export function mockUserId(request: Request) {
  if (request.headers.has('Authorization')) return activeToken(request)?.userId
  const oauth = readOAuthUser()
  if (oauth && request.headers.get('X-Kurio-OAuth-User') === oauth.id) return oauth.id
}

export function sessionHandlers(findUser: (id: string) => LocalUser | undefined) {
  return [
    http.get('/api/auth/session', ({ request }) => {
      const entry = activeToken(request)
      const user = entry && findUser(entry.userId)
      if (!entry || !user) return HttpResponse.json({ message: 'Sessão expirada ou inválida.' }, { status: 401 })
      return HttpResponse.json<MockSession>({ user, token: entry.token, expiresAt: entry.expiresAt })
    }),
    http.post('/api/auth/logout', ({ request }) => {
      const entry = activeToken(request)
      if (entry) {
        const tokens = readTokens()
        delete tokens[entry.token]
        localStorage.setItem(storageKey, JSON.stringify(tokens))
      }
      return new HttpResponse(null, { status: 204 })
    }),
  ]
}
