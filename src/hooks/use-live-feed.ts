'use client'

import { useEffect } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useQueryClient } from '@tanstack/react-query'
import { useLiveStore } from '@/lib/live-store'
import type { LiveTrade } from '@/lib/types'
import type { TokenView } from '@/lib/token-view'

let socket: Socket | null = null
let initialized = false

function ensureSocket(): Socket {
  if (!socket) {
    socket = io('/?XTransformPort=3003', {
      transports: ['websocket', 'polling'],
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 1500,
      timeout: 10000,
    })
  }
  return socket
}

/**
 * Єдине WebSocket-підключення на всю сторінку.
 * Викликати один раз (у корені). Оновлює live-store і кеш токенів.
 */
export function useLiveFeed() {
  const queryClient = useQueryClient()

  useEffect(() => {
    const s = ensureSocket()
    if (initialized) return
    initialized = true

    s.on('connect', () => useLiveStore.getState().setConnected(true))
    s.on('disconnect', () => useLiveStore.getState().setConnected(false))
    s.on('connect_error', () => useLiveStore.getState().setConnected(false))
    s.on('online', (data: { count: number }) =>
      useLiveStore.getState().setOnline(data.count),
    )
    s.on('trade', (trade: LiveTrade) => {
      useLiveStore.getState().push(trade)
      if (trade.token) {
        const view = trade.token
        queryClient.setQueriesData<{ tokens: TokenView[] }>(
          { queryKey: ['tokens'] },
          (old) =>
            old
              ? {
                  ...old,
                  tokens: old.tokens.map((t) =>
                    t.id === view.id ? { ...t, ...view } : t,
                  ),
                }
              : old,
        )
      }
    })
    s.on('new-token', () => {
      queryClient.invalidateQueries({ queryKey: ['tokens'] })
    })
    s.on('graduated', (data: { tokenId: string }) => {
      queryClient.invalidateQueries({ queryKey: ['tokens'] })
      queryClient.invalidateQueries({ queryKey: ['token', data.tokenId] })
    })
  }, [queryClient])
}
