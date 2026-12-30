import type { TokenView } from '@/lib/token-view'

/** Подія угоди, що транслюється через WebSocket */
export interface LiveTrade {
  id: string
  tokenId: string
  tokenName: string
  tokenSymbol: string
  avatarSeed: string
  type: 'buy' | 'sell'
  solAmount: number
  tokenAmount: number
  priceSol: number
  trader: string
  isBot: boolean
  createdAt: string
  token?: TokenView
}

export interface PlatformStats {
  totalTokens: number
  graduated: number
  volume24h: number
  trades24h: number
}
