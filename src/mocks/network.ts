import { delay, http, HttpResponse } from 'msw'

const modes = ['normal', 'slow', 'offline', 'timeout', 'server-error'] as const
type NetworkMode = typeof modes[number]
const storageKey = 'kurio-catalog-network'

function parseMode(value: unknown) {
  return modes.find((mode) => value === mode)
}

export function initializeNetworkScenario() {
  const mode = parseMode(new URLSearchParams(location.search).get('rede'))
  if (mode) sessionStorage.setItem(storageKey, mode)
}

export const networkHandler = http.post('/api/mock/network', async ({ request }) => {
  const body = await request.json().catch(() => null) as { mode?: NetworkMode } | null
  const mode = parseMode(body?.mode)
  if (!mode) return HttpResponse.json({ message: 'Cenário de rede inválido.' }, { status: 400 })
  sessionStorage.setItem(storageKey, mode)
  return new HttpResponse(null, { status: 204 })
})

export async function catalogNetworkFailure(search: string) {
  const mode = parseMode(sessionStorage.getItem(storageKey))
  if (mode === 'offline') return HttpResponse.error()
  if (mode === 'server-error') return HttpResponse.json({ message: 'Catálogo temporariamente indisponível.' }, { status: 503 })
  await delay(mode === 'timeout' ? 3600 : mode === 'slow' ? 1200 : search.length === 1 ? 450 : 150)
}

export async function delayMockRead() {
  if (sessionStorage.getItem(storageKey) === 'slow') await delay(1200)
}
