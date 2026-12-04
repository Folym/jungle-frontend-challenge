import { delay, http, HttpResponse } from 'msw'
import { setupWorker } from 'msw/browser'
import type { Nft } from '../catalog'
import { realPasswordAuth } from '../social-auth'
import { authHandlers } from './auth'

const catalog: Nft[] = [
  { id: 'jade', name: 'Emerald Ape #042', collection: 'Arte digital', price: '1.19', image: '/nfts/emerald.jpg' },
  { id: 'lua', name: 'Sage Nomad #009', collection: 'Colecionáveis', price: '1.69', image: '/nfts/sage.jpg' },
  { id: 'neon', name: 'Neon Vessel #552', collection: 'Arte 3D', price: '1.99', image: '/nfts/neon.jpg' },
  { id: 'cosmic', name: 'Cosmic Bloom #118', collection: 'Colecionáveis', price: '1.29', image: '/nfts/sage.jpg' },
  { id: 'violet', name: 'Violet Nomad #314', collection: 'Colecionáveis', price: '1.39', image: '/nfts/sage.jpg' },
  { id: 'ivory', name: 'Ivory Baron #088', collection: 'Arte 3D', price: '1.79', image: '/nfts/neon.jpg' },
  { id: 'solar', name: 'Golden Beat #207', collection: 'Música', price: '0.99', image: '/nfts/golden.jpg' },
  { id: 'golden-signal', name: 'Golden Signal #160', collection: 'Música', price: '0.39', image: '/nfts/golden.jpg' },
]

export const worker = setupWorker(
  ...(realPasswordAuth ? [] : authHandlers),
  http.get('/api/nfts', async ({ request }) => {
    const search = new URL(request.url).searchParams.get('search')?.trim().toLowerCase() ?? ''
    await delay(200)
    return HttpResponse.json(
      catalog.filter(({ name, collection }) => `${name} ${collection}`.toLowerCase().includes(search)),
    )
  }),
  http.get('/api/nfts/:id', ({ params }) => {
    const nft = catalog.find((entry) => entry.id === params.id)
    return nft ? HttpResponse.json(nft) : new HttpResponse(null, { status: 404 })
  }),
)
