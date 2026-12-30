import { db } from '@/lib/db'
import type { PlatformStats } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const since = new Date(Date.now() - 24 * 3600 * 1000)
    const [totalTokens, graduated, volumeAgg, trades24h] = await Promise.all([
      db.token.count(),
      db.token.count({ where: { graduated: true } }),
      db.trade.aggregate({
        where: { createdAt: { gte: since } },
        _sum: { solAmount: true },
      }),
      db.trade.count({ where: { createdAt: { gte: since } } }),
    ])
    const stats: PlatformStats = {
      totalTokens,
      graduated,
      volume24h: volumeAgg._sum.solAmount ?? 0,
      trades24h,
    }
    return Response.json(stats)
  } catch (err) {
    console.error('GET /api/stats failed:', err)
    return Response.json(
      { totalTokens: 0, graduated: 0, volume24h: 0, trades24h: 0 },
      { status: 500 },
    )
  }
}
