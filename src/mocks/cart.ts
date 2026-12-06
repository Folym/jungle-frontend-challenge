import { http, HttpResponse } from 'msw'
import { cartSubtotal, type CartItem, type CartLine, type Nft } from '../market'
import { mockUserId } from './session'
import { readOrders } from './orders-store'
import { withCartLock } from './cart-lock'
import { delayMockRead } from './network'

export { withCartLock } from './cart-lock'

const guestKey = 'kurio-cart:guest'
const accountKey = (id: string) => `kurio-cart:account:${id}`

function readCartData(key: string): { lines: CartLine[]; appliedOrders: string[] } {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    const record = data as { lines?: unknown; appliedOrders?: unknown } | null
    const entries = Array.isArray(data) ? data : record?.lines
    const appliedOrders = Array.isArray(record?.appliedOrders)
      ? record.appliedOrders.filter((value): value is string => typeof value === 'string')
      : []
    if (!Array.isArray(entries)) return { lines: [], appliedOrders }
    const lines = entries.flatMap((entry) => {
      const nftId = entry?.nftId ?? entry?.id
      const editionId = entry?.editionId ?? '1'
      return typeof nftId === 'string' && typeof editionId === 'string' &&
        Number.isSafeInteger(entry.quantity) && entry.quantity > 0
        ? [{
          nftId, editionId, quantity: entry.quantity,
          lineId: typeof entry.lineId === 'string' ? entry.lineId : `legacy:${nftId}:${editionId}`,
        }]
        : []
    })
    return { lines, appliedOrders }
  } catch {
    return { lines: [], appliedOrders: [] }
  }
}

function saveLines(key: string, lines: CartLine[], appliedOrders: string[]) {
  localStorage.setItem(key, JSON.stringify({ lines, appliedOrders }))
}

function sameEdition(first: CartLine, second: CartLine) {
  return first.nftId === second.nftId && first.editionId === second.editionId
}

export function createCartStore(catalog: () => Nft[]) {
  function resolve(line: CartLine): CartItem | undefined {
    const nft = catalog().find(({ id }) => id === line.nftId)
    const edition = nft?.editions.find(({ id }) => id === line.editionId)
    return nft && edition ? { ...line, nft, edition } : undefined
  }

  function readCart(id: string | undefined) {
    const key = id ? accountKey(id) : guestKey
    const legacy = id ? `kurio-cart-preview:${id}` : undefined
    const data = readCartData(legacy && localStorage.getItem(key) === null ? legacy : key)
    let { lines } = data
    const { appliedOrders } = data
    let consumed = false
    if (id) {
      for (const stored of readOrders()) {
        const { order } = stored
        if (stored.userId !== id || order.status !== 'confirmed' || appliedOrders.includes(order.id)) continue
        lines = lines.flatMap((line) => {
          const purchased = order.quote.items.find((item) => sameEdition(item, line) && (!item.lineId || item.lineId === line.lineId))?.quantity ?? 0
          return line.quantity > purchased ? [{ ...line, quantity: line.quantity - purchased }] : []
        })
        appliedOrders.push(order.id)
        consumed = true
      }
    }
    const guest = id ? readCartData(guestKey).lines : []
    let adjusted = false

    for (const line of guest) {
      const stock = resolve(line)?.edition.stock ?? 0
      const existing = lines.find((item) => sameEdition(item, line))
      const accepted = Math.min(line.quantity, Math.max(0, stock - (existing?.quantity ?? 0)))
      adjusted ||= accepted < line.quantity
      if (existing) existing.quantity += accepted
      else if (accepted) lines.push({ ...line, quantity: accepted, lineId: crypto.randomUUID() })
    }

    if (consumed || guest.length || (legacy && localStorage.getItem(legacy) !== null)) {
      saveLines(key, lines, appliedOrders)
      if (guest.length) localStorage.removeItem(guestKey)
      if (legacy) localStorage.removeItem(legacy)
    }
    return { key, lines, adjusted, appliedOrders }
  }

  function itemsFor(lines: CartLine[]) {
    return lines.flatMap((line) => {
      const item = resolve(line)
      return item ? [item] : []
    })
  }

  function response(lines: CartLine[], adjusted: boolean) {
    const items = itemsFor(lines)
    return HttpResponse.json({ items, subtotal: cartSubtotal(items), adjusted })
  }

  function forCart(request: Request, action: (userId: string | undefined) => Response) {
    return withCartLock(() => {
      const userId = mockUserId(request)
      if (!userId && (request.headers.has('Authorization') || request.headers.has('X-Kurio-OAuth-User'))) {
        return HttpResponse.json({ message: 'Sessão expirada ou inválida.' }, { status: 401 })
      }
      return action(userId)
    })
  }

  function update(line: CartLine, mode: 'add' | 'set' | 'remove', userId: string | undefined) {
    const { key, lines, adjusted, appliedOrders } = readCart(userId)
    const previous = lines.find((item) => sameEdition(item, line))
    const remaining = lines.filter((item) => !sameEdition(item, line))
    if (mode !== 'remove') {
      if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) {
        return HttpResponse.json({ message: 'Informe uma quantidade inteira maior que zero.' }, { status: 400 })
      }
      const item = resolve(line)
      if (!item) return HttpResponse.json({ message: 'Edição não encontrada.' }, { status: 404 })
      if (mode === 'set' && !previous) {
        return HttpResponse.json({ message: 'Item não encontrado no carrinho.' }, { status: 404 })
      }
      const quantity = line.quantity + (mode === 'add' ? previous?.quantity ?? 0 : 0)
      if (quantity > item.edition.stock) {
        return HttpResponse.json({ message: 'A quantidade solicitada excede o estoque desta edição.' }, { status: 409 })
      }
      if (previous) previous.quantity = quantity
      else lines.push({ ...line, quantity, lineId: crypto.randomUUID() })
    }
    const next = mode === 'remove' ? remaining : lines
    saveLines(key, next, appliedOrders)
    return response(next, adjusted)
  }

  const handlers = [
    http.get('/api/cart', async ({ request }) => {
      await delayMockRead()
      return forCart(request, (userId) => {
        const { lines, adjusted } = readCart(userId)
        return response(lines, adjusted)
      })
    }),
    http.post('/api/cart/items', async ({ request }) => {
      const body = await request.json().catch(() => null) as Partial<CartLine> | null
      if (typeof body?.nftId !== 'string' || typeof body.editionId !== 'string' || typeof body.quantity !== 'number') {
        return HttpResponse.json({ message: 'Informe NFT, edição e quantidade.' }, { status: 400 })
      }
      const { nftId, editionId, quantity } = body
      return forCart(request, (userId) => update({ nftId, editionId, quantity }, 'add', userId))
    }),
    http.patch('/api/cart/items/:nftId/:editionId', async ({ request, params }) => {
      const body = await request.json().catch(() => null) as { quantity?: number } | null
      return forCart(request, (userId) => update({ nftId: String(params.nftId), editionId: String(params.editionId), quantity: body?.quantity ?? 0 }, 'set', userId))
    }),
    http.delete('/api/cart/items/:nftId/:editionId', ({ request, params }) => {
      return forCart(request, (userId) => update({ nftId: String(params.nftId), editionId: String(params.editionId), quantity: 0 }, 'remove', userId))
    }),
  ]
  return { handlers, readCart, itemsFor }
}
