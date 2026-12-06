import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { io, Socket } from 'socket.io-client'
import { useSession } from './account-api'
import type { Cart } from './market'
import { isRealtimeUpdate, realtimePath, type RealtimeEvents, type RealtimeUpdate } from './realtime-contract'
import { readMockSession, readOAuthUser } from './session'

interface RealtimeState {
  connected: boolean
  reconnections: number
  cartUpdate?: RealtimeUpdate
  nftUpdate?: RealtimeUpdate
}

const RealtimeContext = createContext<RealtimeState>({ connected: false, reconnections: 0 })

export function useRealtime() {
  return useContext(RealtimeContext)
}

export function RealtimeProvider({ children, createSocket }: { children: ReactNode; createSocket?: typeof io }) {
  const client = useQueryClient()
  const userId = useSession()?.id
  const oauthId = readOAuthUser()?.id
  const token = oauthId ? undefined : readMockSession()?.token
  const [state, setState] = useState<RealtimeState>({ connected: false, reconnections: 0 })

  useEffect(() => {
    if (!createSocket) return
    const socket: Socket<RealtimeEvents> = createSocket(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      path: realtimePath,
      transports: ['websocket'],
      autoConnect: false,
      auth: { token, oauthId },
      timeout: 1000,
      reconnectionDelay: 250,
      reconnectionDelayMax: 1200,
      randomizationFactor: 0,
    })
    const versions = new Map<string, number>()
    let opened = false
    const owner = userId ?? null
    const sessionMatches = () => (readOAuthUser()?.id ?? undefined) === oauthId &&
      (oauthId ? undefined : readMockSession()?.token) === token

    const invalidate = (queryKey: readonly unknown[]) => {
      void client.invalidateQueries({ queryKey })
    }

    function accept(name: keyof RealtimeEvents, update: RealtimeUpdate) {
      if (!sessionMatches() || !isRealtimeUpdate(update)) return false
      const key = `${name}:${update.resourceId}`
      if ((versions.get(key) ?? 0) >= update.version) return false
      versions.set(key, update.version)
      return true
    }

    socket.on('connect', () => {
      if (!sessionMatches()) return
      const reconnected = opened
      opened = true
      setState((previous) => ({ ...previous, connected: true, reconnections: previous.reconnections + Number(reconnected) }))
      invalidate(['catalog'])
      invalidate(['nft'])
      invalidate(['cart', owner])
      if (userId) {
        invalidate(['quote', userId])
        invalidate(['order', userId])
        invalidate(['order-recovery', userId])
      }
    })
    const disconnected = () => setState((previous) => ({ ...previous, connected: false }))
    socket.on('disconnect', disconnected)
    socket.on('connect_error', disconnected)

    socket.on('nft.updated', (update) => {
      if (!accept('nft.updated', update)) return
      const cart = client.getQueryData<Cart>(['cart', owner])
      const inCart = cart?.items.some((item) => item.nftId === update.resourceId)
      setState((previous) => ({ ...previous, nftUpdate: update, cartUpdate: inCart ? update : previous.cartUpdate }))
      invalidate(['catalog'])
      invalidate(['nft', update.resourceId])
      invalidate(['cart', owner])
      invalidate(['quote', userId])
    })

    socket.on('order.updated', (update) => {
      if (!userId || !accept('order.updated', update)) return
      invalidate(['order', userId, update.resourceId])
      invalidate(['order-recovery', userId])
      invalidate(['cart', userId])
    })

    // oxlint-disable-next-line react/set-state-in-effect -- Limpa o estado do socket anterior ao iniciar a conexão da nova sessão.
    setState({ connected: false, reconnections: 0 })
    socket.connect()
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [client, createSocket, oauthId, token, userId])

  return <RealtimeContext.Provider value={state}>{children}</RealtimeContext.Provider>
}
