import { delay, http, HttpResponse } from 'msw'
import { networkFees, parseCollector, type CheckoutFailure, type OrderRequest, type Quote, type QuoteRequest } from '../checkout'
import { cartSubtotal, ethUnits, formatEth } from '../market'
import { readWallets } from './account'
import { withCartLock, type createCartStore } from './cart'
import { readOrders, saveOrders, type StoredOrder } from './orders-store'
import { mockUserId } from './session'
import { publishMockEvent } from './realtime-events'

const quoteLifetime = 5 * 60 * 1000

class CheckoutError extends Error {
  constructor(message: string, readonly status: number, readonly code?: CheckoutFailure['code']) {
    super(message)
  }
}

function parseQuoteRequest(body: unknown): QuoteRequest {
  const { coupon, network, walletSlot } = (body ?? {}) as Partial<QuoteRequest>
  if (typeof coupon !== 'string' || coupon.length > 24 || !network || !Object.hasOwn(networkFees, network) ||
    (walletSlot !== undefined && walletSlot !== 'primary' && walletSlot !== 'secondary')) {
    throw new CheckoutError('Confira o cupom, a rede e a carteira.', 400)
  }
  return { coupon: coupon.trim().toUpperCase(), network, walletSlot }
}

function quoteKey(userId: string) {
  return `kurio-quotes:${userId}`
}

function readQuotes(userId: string): { quote: Quote; expiresAt: number }[] {
  return JSON.parse(localStorage.getItem(quoteKey(userId)) ?? '[]')
}

function connectionKey(userId: string) {
  return `kurio-wallet-connection:${userId}`
}

export function initializeCheckoutScenario() {
  const mode = new URLSearchParams(location.search).get('cenario')
  if (mode === 'normal') sessionStorage.removeItem('kurio-checkout-scenario')
  else if (mode && ['connection-refused', 'declined', 'timeout', 'pending', 'price-change', 'stock-change'].includes(mode)) {
    sessionStorage.setItem('kurio-checkout-scenario', mode)
  }
}

function connectionSession(request: Request) {
  return request.headers.get('Authorization') ?? request.headers.get('X-Kurio-OAuth-User')
}

function scenario() {
  return sessionStorage.getItem('kurio-checkout-scenario')
}

function errorResponse(error: unknown): Response {
  if (!(error instanceof CheckoutError)) throw error
  return HttpResponse.json<CheckoutFailure>({ message: error.message, code: error.code }, { status: error.status })
}

function requireUser(request: Request) {
  const userId = mockUserId(request)
  if (!userId) throw new CheckoutError('Entre para continuar a compra.', 401)
  return userId
}

export function checkoutHandlers(cart: ReturnType<typeof createCartStore>) {
  function calculateQuote(userId: string | undefined, request: QuoteRequest, id: string): Quote {
    const { lines } = cart.readCart(userId)
    const items = cart.itemsFor(lines)
    if (!items.length) throw new CheckoutError('Seu carrinho está vazio.', 409)
    if (items.length !== lines.length || items.some(({ quantity, edition }) => quantity > edition.stock)) {
      throw new CheckoutError('O estoque mudou. Ajuste os itens do carrinho antes de continuar.', 409)
    }

    const { coupon, network, walletSlot } = request
    if (coupon === 'EXPIRADO') throw new CheckoutError('Este cupom expirou.', 422)
    if (coupon && coupon !== 'KURIO10') throw new CheckoutError('Cupom inválido.', 422)
    const wallet = walletSlot && userId ? readWallets(userId)[walletSlot] : undefined
    if (walletSlot && (!wallet || wallet.network !== network)) {
      throw new CheckoutError('Selecione uma carteira cadastrada na rede escolhida.', 422)
    }
    const subtotal = cartSubtotal(items)
    const discount = coupon ? ethUnits(subtotal) / 10n : 0n
    const fee = networkFees[network]
    return {
      id, request, wallet,
      items: items.map(({ lineId, nftId, editionId, quantity, nft, edition }) => ({
        lineId, nftId, editionId, quantity, name: nft.name, image: nft.image, price: nft.price, edition: edition.label,
      })),
      subtotal, discount: formatEth(discount), fee, total: formatEth(ethUnits(subtotal) - discount + ethUnits(fee)),
    }
  }

  function sameQuote(first: Quote, second: Quote) {
    return JSON.stringify(first) === JSON.stringify(second)
  }

  return [
    http.post('/api/quote', async ({ request }) => {
      const body = await request.json().catch(() => null)
      return withCartLock(() => {
        try {
          const userId = mockUserId(request)
          if (!userId && (request.headers.has('Authorization') || request.headers.has('X-Kurio-OAuth-User'))) {
            throw new CheckoutError('Sessão expirada ou inválida.', 401)
          }
          const quote = calculateQuote(userId, parseQuoteRequest(body), crypto.randomUUID())
          if (userId && quote.wallet) {
            const quotes = readQuotes(userId).filter(({ expiresAt }) => expiresAt > Date.now()).slice(-15)
            quotes.push({ quote, expiresAt: Date.now() + quoteLifetime })
            localStorage.setItem(quoteKey(userId), JSON.stringify(quotes))
          }
          return HttpResponse.json(quote)
        } catch (error) {
          return errorResponse(error)
        }
      })
    }),
    http.post('/api/checkout/connection', async ({ request }) => {
      const body = await request.json().catch(() => null)
      return withCartLock(() => {
        try {
          const userId = requireUser(request)
          const { network, walletSlot } = parseQuoteRequest(body)
          const wallet = walletSlot && readWallets(userId)[walletSlot]
          if (!wallet || wallet.network !== network) throw new CheckoutError('Selecione uma carteira da rede escolhida.', 422)
          if (scenario() === 'connection-refused') throw new CheckoutError('A conexão da carteira foi recusada.', 409)
          localStorage.setItem(connectionKey(userId), JSON.stringify({ walletSlot, wallet, session: connectionSession(request) }))
          return HttpResponse.json(wallet)
        } catch (error) {
          return errorResponse(error)
        }
      })
    }),
    http.delete('/api/checkout/connection', ({ request }) => withCartLock(() => {
      try {
        localStorage.removeItem(connectionKey(requireUser(request)))
        return new HttpResponse(null, { status: 204 })
      } catch (error) {
        return errorResponse(error)
      }
    })),
    http.post('/api/orders', async ({ request }) => {
      const body = await request.json().catch(() => null) as Partial<OrderRequest> | null
      const result = await withCartLock(() => {
        try {
          const userId = requireUser(request)
          const key = request.headers.get('Idempotency-Key')
          const collector = parseCollector(body?.collector)
          if (!key || !/^[\w-]{8,80}$/.test(key) || typeof body?.quoteId !== 'string' || !collector) {
            throw new CheckoutError('Informe a cotação, os dados do colecionador e uma chave válida.', 400)
          }
          const quoteRequest = parseQuoteRequest(body.quoteRequest)
          const submitted = { quoteId: body.quoteId, quoteRequest, collector }
          const orders = readOrders()
          const found = orders.find((entry) => entry.userId === userId && entry.key === key)
          if (found) {
            if (JSON.stringify(found.request) !== JSON.stringify(submitted)) {
              throw new CheckoutError('A chave já foi usada com outro conteúdo.', 409)
            }
            return { response: HttpResponse.json(found.order), timeout: false }
          }
          const pending = orders.find((entry) => entry.userId === userId && entry.order.status === 'pending')
          if (pending) {
            return { response: HttpResponse.json({ message: 'Já há um pedido pendente.', orderId: pending.order.id }, { status: 409 }), timeout: false }
          }
          const record = readQuotes(userId).find(({ quote, expiresAt }) => quote.id === body.quoteId && expiresAt > Date.now())
          if (!record) throw new CheckoutError('A cotação expirou. Revise o pedido novamente.', 409)
          const mode = scenario()
          if ((mode === 'price-change' || mode === 'stock-change') && !localStorage.getItem('kurio-price-override')) {
            const item = record.quote.items[0]
            localStorage.setItem('kurio-price-override', JSON.stringify({
              id: item.nftId,
              ...(mode === 'price-change' ? { price: formatEth(ethUnits(item.price) + ethUnits('0.1')) } : { editionId: item.editionId, stock: 0 }),
            }))
            publishMockEvent('nft.updated', item.nftId)
          }
          const quote = calculateQuote(userId, quoteRequest, body.quoteId)
          if (!sameQuote(record.quote, quote)) throw new CheckoutError('A cotação mudou. Revise os valores e confirme novamente.', 409)
          const connection = JSON.stringify({ walletSlot: quoteRequest.walletSlot, wallet: quote.wallet, session: connectionSession(request) })
          if (!quote.wallet || localStorage.getItem(connectionKey(userId)) !== connection) {
            throw new CheckoutError('Conecte a carteira antes de confirmar a compra.', 422, 'WALLET_DISCONNECTED')
          }
          const id = crypto.randomUUID()
          const stored: StoredOrder = {
            userId, key, request: submitted,
            order: { id, status: 'pending', quote, collector },
            readyAt: Date.now() + (mode === 'pending' ? 8000 : 700),
            outcome: mode === 'declined' ? 'declined' : 'confirmed',
            transaction: `sim-${id}`,
          }
          saveOrders([...readOrders(), stored])
          return { response: HttpResponse.json(stored.order, { status: 201 }), timeout: mode === 'timeout' }
        } catch (error) {
          return { response: errorResponse(error), timeout: false }
        }
      })
      if (result.timeout) await delay(3500)
      return result.response
    }),
    http.get('/api/orders/pending', ({ request }) => withCartLock(() => {
      try {
        const id = requireUser(request)
        const entry = readOrders().find((order) => order.userId === id && order.order.status === 'pending')
        return HttpResponse.json(entry?.order ?? null)
      } catch (error) {
        return errorResponse(error)
      }
    })),
    ...(['id', 'key'] as const).map((field) =>
      http.get(field === 'id' ? '/api/orders/:value' : '/api/orders/attempts/:value', ({ request, params }) => withCartLock(() => {
        try {
          const id = requireUser(request)
          const entry = readOrders().find((order) => order.userId === id &&
            (field === 'id' ? order.order.id : order.key) === params.value)
          if (!entry) throw new CheckoutError('Pedido não encontrado.', 404)
          return HttpResponse.json(entry.order)
        } catch (error) {
          return errorResponse(error)
        }
      }))),
  ]
}
