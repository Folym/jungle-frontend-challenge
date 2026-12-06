import { http, HttpResponse, ws } from 'msw'
import type { Nft } from '../market'
import { isRealtimeUpdate, realtimePath } from '../realtime-contract'
import { readOAuthUser } from '../session'
import { withCartLock } from './cart-lock'
import { changeMockNft, readOrders, saveOrders } from './orders-store'
import { replayNftUpdate, subscribeMockEvents } from './realtime-events'
import { activeTokenValue, mockUserId } from './session'

const socketUrl = new URL(`${realtimePath}/`, window.location.href)
socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:'
const link = ws.link(socketUrl.href)
const disconnectors = new Set<() => void>()
let offlineUntil = 0

interface SocketAuth {
  token?: string
  oauthId?: string
}

function socketUser(auth: SocketAuth) {
  if (auth.token) return activeTokenValue(auth.token)?.userId
  const oauth = readOAuthUser()
  if (oauth && auth.oauthId === oauth.id) return oauth.id
}

// Engine.IO 4 over WebSocket, with the Socket.IO default namespace and text events.
const socketHandler = link.addEventListener('connection', ({ client }) => {
  if (Date.now() < offlineUntil) {
    window.setTimeout(() => client.close(1013, 'Simulated outage'), 0)
    return
  }

  const sid = crypto.randomUUID()
  let heartbeat: number | undefined
  let pongTimeout: number | undefined
  let unsubscribe: (() => void) | undefined
  const disconnect = () => client.close(1012, 'Simulated reconnect')

  function onMessage(event: MessageEvent) {
    if (event.data === '3') {
      window.clearTimeout(pongTimeout)
      return
    }
    if (typeof event.data !== 'string' || !event.data.startsWith('40') || unsubscribe) return

    let auth: SocketAuth
    try {
      auth = JSON.parse(event.data.slice(2) || '{}') ?? {}
    } catch {
      client.close(1002, 'Invalid Socket.IO handshake')
      return
    }
    const userId = socketUser(auth)
    if ((auth.token || auth.oauthId) && !userId) {
      client.send('44' + JSON.stringify({ message: 'Sessão inválida.' }))
      return
    }
    client.send('40' + JSON.stringify({ sid: crypto.randomUUID() }))
    unsubscribe = subscribeMockEvents(({ name, update, userId: owner }) => {
      if (owner && (owner !== userId || socketUser(auth) !== owner)) return
      client.send('42' + JSON.stringify([name, update]))
    })
  }

  disconnectors.add(disconnect)
  client.addEventListener('message', onMessage)
  client.addEventListener('close', () => {
    disconnectors.delete(disconnect)
    window.clearInterval(heartbeat)
    window.clearTimeout(pongTimeout)
    unsubscribe?.()
  }, { once: true })

  client.send('0' + JSON.stringify({ sid, upgrades: [], pingInterval: 25000, pingTimeout: 20000, maxPayload: 1000000 }))
  heartbeat = window.setInterval(() => {
    client.send('2')
    pongTimeout = window.setTimeout(() => client.close(1001, 'Heartbeat timeout'), 20000)
  }, 25000)
})

export function realtimeHandlers(catalog: () => Nft[]) {
  return [
    socketHandler,
    http.post('/api/mock/realtime', async ({ request }) => {
      const body = await request.json().catch(() => null) as Record<string, unknown> | null
      if (body?.action === 'disconnect' && typeof body.duration === 'number' &&
        Number.isInteger(body.duration) && body.duration > 0 && body.duration <= 10000) {
        offlineUntil = Date.now() + body.duration
        for (const disconnect of disconnectors) disconnect()
        return new HttpResponse(null, { status: 204 })
      }

      if (body?.action === 'replay' && isRealtimeUpdate(body.update)) {
        replayNftUpdate(body.update)
        return new HttpResponse(null, { status: 204 })
      }

      return withCartLock(() => {
        if (body?.action === 'nft' && typeof body.id === 'string') {
          const nft = catalog().find(({ id }) => id === body.id)
          const price = body.price
          const stock = body.stock
          const editionId = body.editionId
          const priceValid = price === undefined || (typeof price === 'string' && /^\d{1,10}(\.\d{1,18})?$/.test(price))
          const stockValid = stock === undefined || (typeof stock === 'number' && Number.isSafeInteger(stock) && stock >= 0 && stock <= 50 &&
            nft?.editions.some(({ id }) => id === editionId))
          if (nft && priceValid && stockValid && (price !== undefined || stock !== undefined)) {
            return HttpResponse.json(changeMockNft(nft.id, typeof price === 'string' ? price : undefined,
              typeof editionId === 'string' ? editionId : undefined, typeof stock === 'number' ? stock : undefined))
          }
        }

        if (body?.action === 'finish-order') {
          const userId = mockUserId(request)
          if (!userId) return HttpResponse.json({ message: 'Entre para consultar o pedido.' }, { status: 401 })
          const orders = readOrders()
          const stored = orders.find((entry) => entry.userId === userId && entry.order.id === body.id)
          if (!stored) return HttpResponse.json({ message: 'Pedido não encontrado.' }, { status: 404 })
          if (stored.order.status === 'pending') {
            stored.readyAt = Date.now()
            saveOrders(orders)
            readOrders()
          }
          return new HttpResponse(null, { status: 204 })
        }

        return HttpResponse.json({ message: 'Cenário inválido.' }, { status: 400 })
      })
    }),
  ]
}
