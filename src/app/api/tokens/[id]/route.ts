import { db } from '@/lib/db'
import { enrichToken } from '@/lib/token-view'
import { marketCapUsd, SOL_USD } from '@/lib/curve'

export const dynamic = 'force-dynamic'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const token = await db.token.findUnique({
      where: { id },
      include: {
        trades: {
          orderBy: { createdAt: 'desc' },
          take: 40,
        },
      },
    })
    if (!token) {
      return Response.json({ error: 'Токен не знайдено' }, { status: 404 })
    }

    const view = await enrichToken(token)

    const series = await db.trade.findMany({
      where: { tokenId: id },
      orderBy: { createdAt: 'asc' },
      select: { priceSol: true, createdAt: true },
    })
    const priceSeries = series.map((p) => ({
      t: p.createdAt.toISOString(),
      priceUsd: p.priceSol * SOL_USD,
      mcapUsd: marketCapUsd(p.priceSol),
    }))

    // Позиція поточного трейдера (якщо передано адресу)
    const trader = new URL(req.url).searchParams.get('trader')
    let holdings = 0
    let realizedSol = 0
    if (trader) {
      const agg = await db.trade.groupBy({
        by: ['type'],
        where: { tokenId: id, trader },
        _sum: { tokenAmount: true, solAmount: true },
      })
      const buyRow = agg.find((r) => r.type === 'buy')
      const sellRow = agg.find((r) => r.type === 'sell')
      holdings =
        (buyRow?._sum.tokenAmount ?? 0) - (sellRow?._sum.tokenAmount ?? 0)
      realizedSol =
        (sellRow?._sum.solAmount ?? 0) - (buyRow?._sum.solAmount ?? 0)
    }

    return Response.json({
      token: view,
      trades: token.trades.map((t) => ({
        id: t.id,
        type: t.type,
        solAmount: t.solAmount,
        tokenAmount: t.tokenAmount,
        priceSol: t.priceSol,
        trader: t.trader,
        createdAt: t.createdAt.toISOString(),
      })),
      priceSeries,
      holdings,
      realizedSol,
    })
  } catch (err) {
    console.error('GET /api/tokens/[id] failed:', err)
    return Response.json({ error: 'Помилка сервера' }, { status: 500 })
  }
}
