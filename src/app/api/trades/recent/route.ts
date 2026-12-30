import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/** Останні угоди для початкового наповнення live-стрічки */
export async function GET() {
  try {
    const trades = await db.trade.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        token: { select: { name: true, symbol: true, avatarSeed: true } },
      },
    })
    return Response.json({
      trades: trades.map((t) => ({
        id: t.id,
        tokenId: t.tokenId,
        tokenName: t.token.name,
        tokenSymbol: t.token.symbol,
        avatarSeed: t.token.avatarSeed,
        type: t.type as 'buy' | 'sell',
        solAmount: t.solAmount,
        tokenAmount: t.tokenAmount,
        priceSol: t.priceSol,
        trader: t.trader,
        isBot: t.isBot,
        createdAt: t.createdAt.toISOString(),
      })),
    })
  } catch (err) {
    console.error('GET /api/trades/recent failed:', err)
    return Response.json({ trades: [] }, { status: 500 })
  }
}
