export interface NftEdition {
  id: string
  label: string
  stock: number
}

export interface Nft {
  id: string
  name: string
  collection: string
  price: string
  image: string
  editions: NftEdition[]
}

export interface CatalogSearch {
  search?: string
  collection?: string
  available?: boolean
  sort?: 'price-asc' | 'price-desc'
  page?: number
}

export interface CatalogResult {
  items: Nft[]
  page: number
  pages: number
}

export function parseCatalogSearch(params: Record<string, unknown>): CatalogSearch {
  const page = typeof params.page === 'number' || typeof params.page === 'string' ? Number(params.page) : 1
  return {
    search: typeof params.search === 'string' && params.search ? params.search : undefined,
    collection: typeof params.collection === 'string' && params.collection ? params.collection : undefined,
    available: params.available === true || params.available === 'true' ? true : undefined,
    sort: params.sort === 'price-asc' || params.sort === 'price-desc' ? params.sort : undefined,
    page: Number.isSafeInteger(page) && page > 1 ? page : undefined,
  }
}

export interface CartLine {
  lineId?: string
  nftId: string
  editionId: string
  quantity: number
}

export interface CartItem extends CartLine {
  nft: Nft
  edition: NftEdition
}

export interface Cart {
  items: CartItem[]
  subtotal: string
  adjusted?: boolean
}

export function ethUnits(price: string) {
  const [whole, fraction = ''] = price.split('.')
  return BigInt(whole) * 10n ** 18n + BigInt(fraction.padEnd(18, '0'))
}

export function formatEth(sum: bigint) {
  const scale = 10n ** 18n
  const fraction = (sum % scale).toString().padStart(18, '0').replace(/0+$/, '')
  return fraction ? `${sum / scale}.${fraction}` : String(sum / scale)
}

export function cartSubtotal(items: CartItem[]) {
  return formatEth(items.reduce((total, { nft, quantity }) => total + ethUnits(nft.price) * BigInt(quantity), 0n))
}