import { db } from '@/lib/db'
import { enrichToken } from '@/lib/token-view'
import { broadcast } from '@/lib/relay'
import { buy, sell, REAL_SOL_THRESHOLD } from '@/lib/curve'

export const dynamic = 'force-dynamic'

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const body = (await req.json()) as {
      type?: string
      solAmount?: number
      tokenAmount?: number
      trader?: string
    }

    const trader = (body.trader ?? '').trim()
    if (!trader) {
      return Response.json(
        { error: 'Спершу підключи гаманець' },
        { status: 400 },
      )
    }

    const token = await db.token.findUnique({ where: { id } })
    if (!token) {
      return Response.json({ error: 'Токен не знайдено' }, { status: 404 })
    }
    if (token.graduated) {
      return Response.json(
        { error: 'Токен вже завершив криву і мігрував на DEX' },
        { status: 400 },
      )
    }

    const curve = {
      virtualSol: token.virtualSol,
      virtualTokens: token.virtualTokens,
      realSol: token.realSol,
    }

    if (body.type === 'buy') {
      const solIn = Number(body.solAmount)
      if (!Number.isFinite(solIn) || solIn < 0.01 || solIn > 100) {
        return Response.json(
          { error: 'Сума має бути від 0.01 до 100 SOL' },
          { status: 400 },
        )
      }
      const result = buy(curve, solIn)
      if (result.tokensOut <= 0) {
        return Response.json({ error: 'Занадто мала сума' }, { status: 400 })
      }
      const solAmount = solIn
      const tokenAmount = result.tokensOut

      const nextGraduated = result.state.realSol >= REAL_SOL_THRESHOLD
      const updated = await db.token.update({
        where: { id },
        data: {
          virtualSol: result.state.virtualSol,
          virtualTokens: result.state.virtualTokens,
          realSol: result.state.realSol,
          totalVolume: { increment: solIn },
          graduated: nextGraduated,
        },
      })
      const trade = await db.trade.create({
        data: {
          tokenId: id,
          type: 'buy',
          solAmount,
          tokenAmount,
          priceSol: result.price,
          trader,
          isBot: false,
        },
      })
      const view = await enrichToken(updated)
      const payload = {
        id: trade.id,
        tokenId: id,
        tokenName: updated.name,
        tokenSymbol: updated.symbol,
        avatarSeed: updated.avatarSeed,
        type: 'buy' as const,
        solAmount,
        tokenAmount,
        priceSol: result.price,
        trader,
        isBot: false,
        createdAt: trade.createdAt.toISOString(),
        token: view,
      }
      broadcast('trade', payload)
      if (nextGraduated && !token.graduated) {
        broadcast('graduated', {
          tokenId: id,
          name: updated.name,
          symbol: updated.symbol,
        })
      }
      return Response.json({ trade: payload, token: view }, { status: 201 })
    }

    if (body.type === 'sell') {
      const tokensIn = Number(body.tokenAmount)
      if (!Number.isFinite(tokensIn) || tokensIn <= 0) {
        return Response.json(
          { error: 'Некоректна кількість токенів' },
          { status: 400 },
        )
      }

      // Розрахунок позиції трейдера
      const agg = await db.trade.groupBy({
        by: ['type'],
        where: { tokenId: id, trader },
        _sum: { tokenAmount: true },
      })
      const buyRow = agg.find((r) => r.type === 'buy')
      const sellRow = agg.find((r) => r.type === 'sell')
      const holdings =
        (buyRow?._sum.tokenAmount ?? 0) - (sellRow?._sum.tokenAmount ?? 0)
      if (tokensIn > holdings * 1.000001) {
        return Response.json(
          { error: 'Недостатньо токенів на балансі для продажу' },
          { status: 400 },
        )
      }

      const result = sell(curve, tokensIn)
      const received = result.solOut
      if (received <= 0) {
        return Response.json(
          { error: 'Занадто мала кількість токенів' },
          { status: 400 },
        )
      }
      const solAmount = received
      const tokenAmount = tokensIn

      const updated = await db.token.update({
        where: { id },
        data: {
          virtualSol: result.state.virtualSol,
          virtualTokens: result.state.virtualTokens,
          realSol: Math.max(0, result.state.realSol),
          totalVolume: { increment: received },
        },
      })
      const trade = await db.trade.create({
        data: {
          tokenId: id,
          type: 'sell',
          solAmount,
          tokenAmount,
          priceSol: result.price,
          trader,
          isBot: false,
        },
      })
      const view = await enrichToken(updated)
      const payload = {
        id: trade.id,
        tokenId: id,
        tokenName: updated.name,
        tokenSymbol: updated.symbol,
        avatarSeed: updated.avatarSeed,
        type: 'sell' as const,
        solAmount,
        tokenAmount,
        priceSol: result.price,
        trader,
        isBot: false,
        createdAt: trade.createdAt.toISOString(),
        token: view,
      }
      broadcast('trade', payload)
      return Response.json({ trade: payload, token: view }, { status: 201 })
    }

    return Response.json({ error: 'Невідомий тип угоди' }, { status: 400 })
  } catch (err) {
    console.error('POST /api/tokens/[id]/trade failed:', err)
    return Response.json({ error: 'Помилка сервера' }, { status: 500 })
  }
}
