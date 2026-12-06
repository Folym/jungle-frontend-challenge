import { http, HttpResponse } from 'msw'
import { walletNetworks, type Wallet, type Wallets } from '../account'
import type { Nft } from '../market'
import { mockUserId } from './session'
import { withCartLock } from './cart'

function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}

function failure(message: string, status: number) {
  return HttpResponse.json({ message }, { status })
}

const base58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function isSolanaAddress(address: string) {
  if (address.length < 32 || address.length > 44) return false

  let value = 0n
  for (const character of address) {
    const digit = base58.indexOf(character)
    if (digit < 0) return false
    value = value * 58n + BigInt(digit)
  }

  const leadingZeroBytes = address.match(/^1+/)?.[0].length ?? 0
  const valueBytes = value === 0n ? 0 : Math.ceil(value.toString(16).length / 2)
  return leadingZeroBytes + valueBytes === 32
}

export function readWallets(userId: string) {
  return load<Wallets>(`kurio-wallets:${userId}`, {})
}

export function accountHandlers(catalog: () => Nft[]) {
  function updateFavorites(request: Request, nftId?: string, remove = false) {
    const id = mockUserId(request)
    if (!id) return failure('Entre para acessar os favoritos.', 401)
    const key = `kurio-favorites:${id}`
    let ids = load<string[]>(key, [])
    if (nftId) {
      if (!catalog().some((nft) => nft.id === nftId)) return failure('NFT não encontrado.', 404)
      ids = remove ? ids.filter((item) => item !== nftId) : [...new Set([...ids, nftId])]
      localStorage.setItem(key, JSON.stringify(ids))
    }
    return HttpResponse.json(catalog().filter((nft) => ids.includes(nft.id)))
  }

  return [
    http.get('/api/favorites', ({ request }) => withCartLock(() => updateFavorites(request))),
    http.put('/api/favorites/:nftId', ({ request, params }) => withCartLock(() => updateFavorites(request, String(params.nftId)))),
    http.delete('/api/favorites/:nftId', ({ request, params }) => withCartLock(() => updateFavorites(request, String(params.nftId), true))),
    http.get('/api/wallets', ({ request }) => {
      const id = mockUserId(request)
      if (!id) return failure('Entre para acessar as carteiras.', 401)
      return HttpResponse.json(readWallets(id))
    }),
    http.put('/api/wallets/:slot', async ({ request, params }) => {
      const body = await request.json().catch(() => null) as Partial<Wallet> | null
      const id = mockUserId(request)
      if (!id) return failure('Entre para atualizar as carteiras.', 401)
      const { slot } = params
      if (slot !== 'primary' && slot !== 'secondary') return failure('Carteira não encontrada.', 404)
      const { network } = body ?? {}
      const nickname = typeof body?.nickname === 'string' ? body.nickname.trim() : ''
      const address = typeof body?.address === 'string' ? body.address.trim() : ''
      const validAddress = network === 'Solana' ? isSolanaAddress(address) : /^0x[0-9a-f]{40}$/i.test(address)
      if (!network || !walletNetworks.includes(network) || nickname.length < 2 || nickname.length > 48 || !validAddress) {
        return failure('Informe apelido, rede e um endereço válido para a rede.', 400)
      }
      const key = `kurio-wallets:${id}`
      const wallets = readWallets(id)
      const other = wallets[slot === 'primary' ? 'secondary' : 'primary']
      const normalize = (value: string) => network === 'Solana' ? value : value.toLowerCase()
      if (other?.network === network && normalize(other.address) === normalize(address)) {
        return failure('Este endereço já está cadastrado na outra carteira.', 409)
      }
      wallets[slot] = { nickname, network, address }
      localStorage.setItem(key, JSON.stringify(wallets))
      return HttpResponse.json(wallets)
    }),
  ]
}
