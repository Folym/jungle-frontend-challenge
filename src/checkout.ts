import type { Wallet, WalletSlot } from './account'
import type { CartLine } from './market'

export const networkFees = { Ethereum: '0.012', Polygon: '0.002', Solana: '0.001' } as const
export type Network = keyof typeof networkFees

export interface QuoteItem extends CartLine {
  name: string
  image: string
  edition: string
  price: string
}

export interface QuoteRequest {
  coupon: string
  network: Network
  walletSlot?: WalletSlot
}

export interface Quote {
  id: string
  request: QuoteRequest
  items: QuoteItem[]
  subtotal: string
  discount: string
  fee: string
  total: string
  wallet?: Wallet
}

export interface Collector {
  displayName: string
  email: string
  notes: string
  profileName: string
  referralCode: string
  ens: string
}

export interface CheckoutFailure {
  message: string
  code?: 'WALLET_DISCONNECTED'
  orderId?: string
}

export interface OrderRequest {
  quoteId: string
  quoteRequest: QuoteRequest
  collector: Collector
}

export interface Order {
  id: string
  status: 'pending' | 'confirmed' | 'declined'
  quote: Quote
  collector: Collector
  transaction?: string
}

export function parseCollector(value: unknown): Collector | undefined {
  if (!value || typeof value !== 'object') return
  const { displayName, email, notes, profileName, referralCode, ens } = value as Partial<Collector>
  if (typeof displayName !== 'string' || displayName.trim().length < 2 || displayName.length > 80 ||
    typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof notes !== 'string' || notes.length > 500 ||
    typeof profileName !== 'string' || profileName.length > 80 ||
    typeof referralCode !== 'string' || referralCode.length > 32 ||
    typeof ens !== 'string' || ens.length > 80 || (ens.trim() && !/^(?:[\p{L}\p{N}-]+\.)+eth$/iu.test(ens.trim()))) return
  return {
    displayName: displayName.trim(), email: email.trim(), notes: notes.trim(),
    profileName: profileName.trim(), referralCode: referralCode.trim(), ens: ens.trim(),
  }
}
