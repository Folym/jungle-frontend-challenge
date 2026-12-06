import axios from 'axios'
import { useSyncExternalStore } from 'react'
import { clearSession, readMockSession, readOAuthUser, readSession, saveSession, subscribeSession, type MockSession } from './session'

export const accountApi = axios.create()

accountApi.interceptors.request.use((config) => {
  const oauth = readOAuthUser()
  const session = readMockSession()
  if (oauth) config.headers.set('X-Kurio-OAuth-User', oauth.id)
  else if (session && !config.headers.has('Authorization')) {
    config.headers.set('Authorization', `Bearer ${session.token}`)
  }
  return config
}, undefined, { synchronous: true })

accountApi.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401) {
    const authorization = error.config?.headers.get('Authorization')
    const session = readMockSession()
    if (session && authorization === `Bearer ${session.token}`) clearSession('expired')
  }
  return Promise.reject(error)
})

export function useSession() {
  return useSyncExternalStore(subscribeSession, readSession, readSession)
}

export async function validateSession() {
  const oauth = readOAuthUser()
  if (oauth) return oauth
  const session = readMockSession()
  if (!session) return null
  try {
    const { data } = await accountApi.get<MockSession>('/api/auth/session')
    if (readMockSession()?.token !== session.token) return readSession()
    if (session.expiresAt !== data.expiresAt || session.user.username !== data.user.username || session.user.email !== data.user.email) {
      saveSession(data)
    }
    return data.user
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) return readSession()
    throw error
  }
}
