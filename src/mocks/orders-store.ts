import type { Order, OrderRequest } from '../checkout'
import type { Nft } from '../market'
import { withCartLock } from './cart-lock'
import { publishMockEvent } from './realtime-events'

export interface StoredOrder {
  userId: string
  key: string
  request: OrderRequest
  order: Order
  readyAt: number
  outcome: 'confirmed' | 'declined'
  transaction: string
}

const orderKey = 'kurio-orders'
const marketOverridesKey = 'kurio-live-nfts'
let settlementTimer: number | undefined

function storedOrders(): StoredOrder[] {
  return JSON.parse(localStorage.getItem(orderKey) ?? '[]')
}

function scheduleSettlement(orders: StoredOrder[]) {
  window.clearTimeout(settlementTimer)
  const readyAt = Math.min(...orders.filter(({ order }) => order.status === 'pending').map((entry) => entry.readyAt))
  if (Number.isFinite(readyAt)) {
    settlementTimer = window.setTimeout(() => {
      void withCartLock(() => scheduleSettlement(readOrders()))
    }, Math.max(1, readyAt - Date.now()))
  }
}

export function resumeMockOrders() {
  void withCartLock(() => scheduleSettlement(readOrders()))
}

export function readOrders(): StoredOrder[] {
  const orders = storedOrders()
  const now = Date.now()
  let settled = false
  for (const stored of orders) {
    if (stored.order.status !== 'pending' || now < stored.readyAt) continue
    stored.order = {
      ...stored.order,
      status: stored.outcome,
      transaction: stored.outcome === 'confirmed' ? stored.transaction : undefined,
    }
    settled = true
  }
  if (settled) saveOrders(orders)
  return orders
}

export function saveOrders(orders: StoredOrder[]) {
  const previous = new Map(storedOrders().map(({ order }) => [order.id, order.status]))
  localStorage.setItem(orderKey, JSON.stringify(orders))
  const affectedNfts = new Set<string>()
  for (const { order, userId } of orders) {
    const oldStatus = previous.get(order.id)
    if (oldStatus === order.status) continue
    publishMockEvent('order.updated', order.id, userId)
    if (!oldStatus || order.status === 'declined') {
      for (const { nftId } of order.quote.items) affectedNfts.add(nftId)
    }
  }
  for (const id of affectedNfts) publishMockEvent('nft.updated', id)
  scheduleSettlement(orders)
}

interface NftOverride {
  price?: string
  editions?: Record<string, number>
}

function readOverrides(): Record<string, NftOverride> {
  return JSON.parse(localStorage.getItem(marketOverridesKey) ?? '{}')
}

export function changeMockNft(id: string, price?: string, editionId?: string, stock?: number) {
  const overrides = readOverrides()
  const previous = overrides[id]
  overrides[id] = {
    price: price ?? previous?.price,
    editions: editionId && stock !== undefined ? { ...previous?.editions, [editionId]: stock } : previous?.editions,
  }
  localStorage.setItem(marketOverridesKey, JSON.stringify(overrides))
  return publishMockEvent('nft.updated', id)
}

export function currentCatalog(base: Nft[]) {
  const overrides = readOverrides()
  const reserved = readOrders().filter(({ order }) => order.status !== 'declined')
  const changed = JSON.parse(localStorage.getItem('kurio-price-override') ?? 'null') as { id: string; price?: string; editionId?: string; stock?: number } | null
  const quantities = new Map<string, number>()
  for (const order of reserved) {
    for (const item of order.order.quote.items) {
      const key = `${item.nftId}:${item.editionId}`
      quantities.set(key, (quantities.get(key) ?? 0) + item.quantity)
    }
  }
  return base.map((nft) => ({
    ...nft,
    price: overrides[nft.id]?.price ?? (changed?.id === nft.id ? changed.price ?? nft.price : nft.price),
    editions: nft.editions.map((edition) => ({
      ...edition,
      stock: Math.max(0, (overrides[nft.id]?.editions?.[edition.id] ?? (changed?.id === nft.id && changed.editionId === edition.id ? changed.stock ?? edition.stock : edition.stock)) - (quantities.get(`${nft.id}:${edition.id}`) ?? 0)),
    })),
  }))
}
