export const realtimePath = '/kurio-realtime'

export interface RealtimeUpdate {
  id: string
  resourceId: string
  version: number
}

export interface RealtimeEvents {
  'nft.updated': (update: RealtimeUpdate) => void
  'order.updated': (update: RealtimeUpdate) => void
}

export function isRealtimeUpdate(value: unknown): value is RealtimeUpdate {
  if (!value || typeof value !== 'object') return false
  const update = value as Partial<RealtimeUpdate>
  return typeof update.resourceId === 'string' && typeof update.id === 'string' &&
    typeof update.version === 'number' && Number.isSafeInteger(update.version) && update.version > 0
}
