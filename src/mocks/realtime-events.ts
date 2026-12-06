import { isRealtimeUpdate, type RealtimeEvents, type RealtimeUpdate } from '../realtime-contract'

interface MockEvent {
  name: keyof RealtimeEvents
  update: RealtimeUpdate
  userId?: string
}

const eventKey = 'kurio-realtime-event'
const versionKey = 'kurio-realtime-version'
const listeners = new Set<(event: MockEvent) => void>()

function dispatch(event: MockEvent) {
  for (const listener of listeners) listener(event)
}

window.addEventListener('storage', (event) => {
  if (event.key !== eventKey || !event.newValue) return
  try {
    const value = JSON.parse(event.newValue) as MockEvent
    if ((value.name === 'nft.updated' || value.name === 'order.updated') && isRealtimeUpdate(value.update)) dispatch(value)
  } catch {
    return
  }
})

export function subscribeMockEvents(listener: (event: MockEvent) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function publishMockEvent(name: keyof RealtimeEvents, resourceId: string, userId?: string) {
  const version = Number(localStorage.getItem(versionKey) ?? '0') + 1
  const update = { id: `${name}:${resourceId}:${version}`, resourceId, version }
  const event = { name, update, userId }
  localStorage.setItem(versionKey, String(version))
  localStorage.setItem(eventKey, JSON.stringify(event))
  dispatch(event)
  return update
}

export function replayNftUpdate(update: RealtimeUpdate) {
  dispatch({ name: 'nft.updated', update })
}
