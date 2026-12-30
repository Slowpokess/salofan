import { db } from '@/lib/db'
import { enrichToken } from '@/lib/token-view'
import { broadcast } from '@/lib/relay'
import { buy, sell, REAL_SOL_THRESHOLD } from '@/lib/curve'
import type { LiveTrade } from '@/lib/types'
import type { Token } from '@prisma/client'

/**
 * Ринковий симулятор: боти здійснюють угоди кожні 2-5 секунд,
 * щоб майданчик жив і графіки рухались у реальному часі.
 */

const BOT_TRADERS = [
  'bot_kozak', 'salo_whale', 'borsch_bot', 'vyshyvanka_dao', 'gamma_pamp',
  'liquid_hohol', 'stepova_fox', 'trembita_call', 'hetman_capital', 'dunai_flow',
  'pampushka_etf', 'khorobryi_vovk',
]

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

interface SimulatorState {
  running: boolean
}

declare global {
  var __saloSimulator: SimulatorState | undefined
}

async function simulateTick(): Promise<void> {
  const tokens = await db.token.findMany({ where: { graduated: false } })
  if (tokens.length === 0) return

  // Вибір токена з вагою за обігом
  const weights = tokens.map((t) => Math.sqrt(t.totalVolume + 1))
  const total = weights.reduce((a, b) => a + b, 0)
  let r = Math.random() * total
  let token: Token = tokens[0]
  for (let i = 0; i < tokens.length; i++) {
    r -= weights[i]
    if (r <= 0) {
      token = tokens[i]
      break
    }
  }

  const curve = {
    virtualSol: token.virtualSol,
    virtualTokens: token.virtualTokens,
    realSol: token.realSol,
  }

  let type: 'buy' | 'sell'
  let solAmount = 0
  let tokenAmount = 0
  let price: number

  // Продажі дозволені лише коли резерви достатні
  const canSell = curve.virtualSol > 40
  if (canSell && Math.random() < 0.35) {
    // Бот продає частину позиції реального покупця
    const recentBuys = await db.trade.findMany({
      where: { tokenId: token.id, type: 'buy', createdAt: { gte: new Date(Date.now() - 48 * 3600 * 1000) } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    })
    if (recentBuys.length === 0) return
    const pick1 = pick(recentBuys)
    const fraction = randBetween(0.15, 0.6)
    const tokensIn = pick1.tokenAmount * fraction
    if (tokensIn <= 0) return
    const result = sell(curve, tokensIn)
    if (result.solOut <= 0) return
    type = 'sell'
    solAmount = result.solOut
    tokenAmount = tokensIn
    price = result.price

    await db.token.update({
      where: { id: token.id },
      data: {
        virtualSol: result.state.virtualSol,
        virtualTokens: result.state.virtualTokens,
        realSol: Math.max(0, result.state.realSol),
        totalVolume: { increment: solAmount },
      },
    })
    await db.trade.create({
      data: {
        tokenId: token.id,
        type: 'sell',
        solAmount,
        tokenAmount,
        priceSol: price,
        trader: pick1.trader,
        isBot: true,
      },
    })
  } else {
    // Купівля: дрібні угоди частіше, кит-пампи рідше
    const whale = Math.random() < 0.08
    const solIn = whale ? randBetween(2, 9) : randBetween(0.05, 1.2)
    const result = buy(curve, solIn)
    if (result.tokensOut <= 0) return
    type = 'buy'
    solAmount = solIn
    tokenAmount = result.tokensOut
    price = result.price

    const nextGraduated = result.state.realSol >= REAL_SOL_THRESHOLD
    await db.token.update({
      where: { id: token.id },
      data: {
        virtualSol: result.state.virtualSol,
        virtualTokens: result.state.virtualTokens,
        realSol: result.state.realSol,
        totalVolume: { increment: solIn },
        graduated: nextGraduated,
      },
    })
    const trader = whale ? pick(BOT_TRADERS.slice(0, 4)) : pick(BOT_TRADERS)
    const trade = await db.trade.create({
      data: {
        tokenId: token.id,
        type: 'buy',
        solAmount,
        tokenAmount,
        priceSol: price,
        trader,
        isBot: true,
      },
    })

    if (nextGraduated) {
      broadcast('graduated', {
        tokenId: token.id,
        name: token.name,
        symbol: token.symbol,
      })
    }
  }

  const updated = await db.token.findUnique({ where: { id: token.id } })
  if (!updated) return
  const view = await enrichToken(updated)
  const payload: LiveTrade = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tokenId: updated.id,
    tokenName: updated.name,
    tokenSymbol: updated.symbol,
    avatarSeed: updated.avatarSeed,
    type,
    solAmount,
    tokenAmount,
    priceSol: price,
    trader: type === 'sell' ? 'холдер' : pick(BOT_TRADERS),
    isBot: true,
    createdAt: new Date().toISOString(),
    token: view,
  }
  broadcast('trade', payload)
}

export function startSimulator(): void {
  if (globalThis.__saloSimulator?.running) return
  globalThis.__saloSimulator = { running: true }

  const tick = async () => {
    try {
      await simulateTick()
    } catch (err) {
      console.error('[simulator] tick failed:', err)
    } finally {
      const delay = 2200 + Math.random() * 2800
      setTimeout(tick, delay)
    }
  }
  setTimeout(tick, 4000)
  console.log('[simulator] Ринковий симулятор запущено')
}
