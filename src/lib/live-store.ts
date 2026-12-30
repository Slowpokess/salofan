'use client'

import { create } from 'zustand'
import type { LiveTrade } from '@/lib/types'

interface LiveState {
  trades: LiveTrade[]
  online: number
  connected: boolean
  push: (trade: LiveTrade) => void
  seedTrades: (trades: LiveTrade[]) => void
  setOnline: (n: number) => void
  setConnected: (v: boolean) => void
}

const MAX_TRADES = 60

export const useLiveStore = create<LiveState>()((set) => ({
  trades: [],
  online: 0,
  connected: false,
  push: (trade) =>
    set((state) => ({
      trades: [trade, ...state.trades.filter((t) => t.id !== trade.id)].slice(0, MAX_TRADES),
    })),
  seedTrades: (trades) =>
    set((state) =>
      state.trades.length > 0
        ? state
        : { trades: trades.slice(0, MAX_TRADES) },
    ),
  setOnline: (n) => set({ online: n }),
  setConnected: (v) => set({ connected: v }),
}))
