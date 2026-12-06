export const passwordMinLength = 8
export const passwordMaxLength = 128

export function validNewPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= passwordMinLength && value.length <= passwordMaxLength
}

export interface Profile {
  username: string
  displayName: string
  email: string
  ens: string
  avatar: string | null
  canChangePassword: boolean
  canChangeEmail: boolean
}

export const profileTextFields = ['username', 'displayName', 'email', 'ens'] as const
export type ProfileUpdate = Partial<Pick<Profile, typeof profileTextFields[number] | 'avatar'>>
export const avatarLimit = 256 * 1024
export const avatarTypes = ['image/png', 'image/jpeg', 'image/webp']

export const walletNetworks = ['Ethereum', 'Polygon', 'Solana'] as const
export type WalletSlot = 'primary' | 'secondary'

export interface Wallet {
  nickname: string
  network: typeof walletNetworks[number]
  address: string
}

export type Wallets = Partial<Record<WalletSlot, Wallet>>
