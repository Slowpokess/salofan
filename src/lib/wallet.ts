'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function genAddress(): string {
  let addr = ''
  for (let i = 0; i < 44; i++) {
    addr += BASE58[Math.floor(Math.random() * BASE58.length)]
  }
  return addr
}

interface WalletState {
  address: string | null
  nickname: string | null
  connect: () => void
  disconnect: () => void
}

/** Демо-гаманець: емуляція підключення Solana-гаманця */
export const useWallet = create<WalletState>()(
  persist(
    (set) => ({
      address: null,
      nickname: null,
      connect: () =>
        set({
          address: genAddress(),
          nickname: `degen_${Math.random().toString(36).slice(2, 6)}`,
        }),
      disconnect: () => set({ address: null, nickname: null }),
    }),
    { name: 'salo-wallet' },
  ),
)
