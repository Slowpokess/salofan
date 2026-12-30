import type { Token } from '@prisma/client'
import { db } from '@/lib/db'
import { marketCapUsd, priceOf, progressPct, SOL_USD } from '@/lib/curve'

export interface TokenView {
  id: string
  name: string
  symbol: string
  description: string | null
  creator: string
  avatarSeed: string
  createdAt: string
  virtualSol: number
  virtualTokens: number
  realSol: number
  totalVolume: number
  graduated: boolean
  priceSol: number
  priceUsd: number
  marketCapUsd: number
  progress: number
  holders: number
  change24h: number
  trades24h: number
  volume24h: number
}

/**
 * Обчислює похідні поля для списку токенів батч-запитами
 * (холдери, зміна за 24г, активність за 24г).
 */
export async function enrichTokens(tokens: Token[]): Promise<TokenView[]> {
  if (tokens.length === 0) return []
  const ids = tokens.map((t) => t.id)
  const since = new Date(Date.now() - 24 * 3600 * 1000)

  const [holderRows, recentTrades] = await Promise.all([
    db.trade.findMany({
      where: { tokenId: { in: ids } },
      select: { tokenId: true, trader: true },
      distinct: ['tokenId', 'trader'],
    }),
    db.trade.findMany({
      where: { tokenId: { in: ids }, createdAt: { gte: since } },
      orderBy: { createdAt: 'asc' },
      select: { tokenId: true, priceSol: true, solAmount: true },
    }),
  ])

  const holders = new Map<string, number>()
  for (const row of holderRows) {
    holders.set(row.tokenId, (holders.get(row.tokenId) ?? 0) + 1)
  }

  const perToken = new Map<string, { prices: number[]; volume: number }>()
  for (const tr of recentTrades) {
    const bucket = perToken.get(tr.tokenId) ?? { prices: [], volume: 0 }
    bucket.prices.push(tr.priceSol)
    bucket.volume += tr.solAmount
    perToken.set(tr.tokenId, bucket)
  }

  return tokens.map((t) => {
    const price = priceOf(t)
    const bucket = perToken.get(t.id)
    let change24h = 0
    if (bucket && bucket.prices.length >= 2) {
      const first = bucket.prices[0]
      if (first > 0) change24h = ((price - first) / first) * 100
    }
    return {
      id: t.id,
      name: t.name,
      symbol: t.symbol,
      description: t.description,
      creator: t.creator,
      avatarSeed: t.avatarSeed,
      createdAt: t.createdAt.toISOString(),
      virtualSol: t.virtualSol,
      virtualTokens: t.virtualTokens,
      realSol: t.realSol,
      totalVolume: t.totalVolume,
      graduated: t.graduated,
      priceSol: price,
      priceUsd: price * SOL_USD,
      marketCapUsd: marketCapUsd(price),
      progress: progressPct(t.realSol),
      holders: holders.get(t.id) ?? 0,
      change24h,
      trades24h: bucket?.prices.length ?? 0,
      volume24h: bucket?.volume ?? 0,
    }
  })
}

export async function enrichToken(token: Token): Promise<TokenView> {
  const [view] = await enrichTokens([token])
  return view
}
