import { http, HttpResponse } from 'msw'
import { setupWorker } from 'msw/browser'
import { ethUnits, parseCatalogSearch, type CatalogResult, type Nft } from '../market'
import { createCartStore, withCartLock } from './cart'
import { checkoutHandlers, initializeCheckoutScenario } from './checkout'
import { currentCatalog, resumeMockOrders } from './orders-store'
import { googleOnlyAuth } from '../session'
import { realPasswordAuth } from '../social-auth'
import { authHandlers, profileHandlers } from './auth'
import { accountHandlers } from './account'
import { realtimeHandlers } from './realtime'
import { catalogNetworkFailure, delayMockRead, initializeNetworkScenario, networkHandler } from './network'

const entries = [
  { id: 'jade', name: 'Emerald Ape #042', collection: 'Arte digital', price: '1.19', image: '/nfts/emerald.jpg' },
  { id: 'lua', name: 'Sage Nomad #009', collection: 'Colecionáveis', price: '1.69', image: '/nfts/sage.jpg' },
  { id: 'neon', name: 'Neon Vessel #552', collection: 'Arte 3D', price: '1.99', image: '/nfts/neon.jpg' },
  { id: 'cosmic', name: 'Cosmic Bloom #118', collection: 'Colecionáveis', price: '1.29', image: '/nfts/sage.jpg' },
  { id: 'violet', name: 'Violet Nomad #314', collection: 'Colecionáveis', price: '1.39', image: '/nfts/sage.jpg' },
  { id: 'ivory', name: 'Ivory Baron #088', collection: 'Arte 3D', price: '1.79', image: '/nfts/neon.jpg' },
  { id: 'solar', name: 'Golden Beat #207', collection: 'Música', price: '0.99', image: '/nfts/golden.jpg' },
  { id: 'golden-signal', name: 'Golden Signal #160', collection: 'Música', price: '0.39', image: '/nfts/golden.jpg' },
]

const baseCatalog: Nft[] = entries.map((entry) => ({
  ...entry,
  editions: [
    { id: '1', label: '1/50', stock: entry.id === 'violet' ? 0 : 10 },
    { id: '2', label: '2/50', stock: entry.id === 'jade' ? 0 : entry.id === 'violet' ? 0 : 3 },
  ],
}))
const catalog = () => currentCatalog(baseCatalog)
const cart = createCartStore(catalog)

initializeCheckoutScenario()
initializeNetworkScenario()
resumeMockOrders()

export const worker = setupWorker(
  ...cart.handlers,
  ...realtimeHandlers(catalog),
  networkHandler,
  ...checkoutHandlers(cart),
  ...accountHandlers(catalog),
  ...profileHandlers,
  ...(realPasswordAuth || googleOnlyAuth ? [] : authHandlers),
  http.get('/api/nfts', async ({ request }) => {
    const params = parseCatalogSearch(Object.fromEntries(new URL(request.url).searchParams))
    const search = params.search?.trim().toLocaleLowerCase('pt-BR') ?? ''
    const failure = await catalogNetworkFailure(search)
    if (failure) return failure
    const items = (await withCartLock(catalog)).filter((nft) =>
      (!params.collection || nft.collection === params.collection) &&
      (!params.available || nft.editions.some(({ stock }) => stock > 0)) &&
      `${nft.name} ${nft.collection}`.toLocaleLowerCase('pt-BR').includes(search))
    const sort = params.sort
    if (sort) {
      items.sort((a, b) => {
        const difference = ethUnits(a.price) - ethUnits(b.price)
        if (difference === 0n) return 0
        return (difference < 0n ? -1 : 1) * (sort === 'price-asc' ? 1 : -1)
      })
    }
    const pageSize = 6
    const pages = Math.max(1, Math.ceil(items.length / pageSize))
    const page = Math.min(params.page ?? 1, pages)
    return HttpResponse.json<CatalogResult>({ items: items.slice((page - 1) * pageSize, page * pageSize), page, pages })
  }),
  http.get('/api/nfts/:id', async ({ params }) => {
    await delayMockRead()
    const nft = (await withCartLock(catalog)).find((entry) => entry.id === params.id)
    return nft ? HttpResponse.json(nft) : new HttpResponse(null, { status: 404 })
  }),
)
