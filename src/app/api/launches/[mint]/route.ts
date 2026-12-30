import { Connection, PublicKey } from '@solana/web3.js'
import { chainEnabled, cluster, rpcUrl } from '@/lib/chain-config'
import { readLaunch } from '@/lib/launch-state'
import { db } from '@/lib/db'
import { clientKey, rateLimit, tooManyRequests } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
type Context = { params: Promise<{ mint: string }> }

export async function GET(_req: Request, { params }: Context) {
  if (!chainEnabled) return new Response(null, { status: 404 })
  const launch = await db.chainLaunch.findFirst({ where: { mint: (await params).mint, cluster } })
  if (!launch) return new Response(null, { status: 404 })
  return Response.json({
    name: launch.name, symbol: launch.symbol, description: launch.description,
    image: launch.image ?? undefined,
  })
}

export async function POST(_req: Request, { params }: Context) {
  if (!chainEnabled) return new Response(null, { status: 404 })
  const limiter = rateLimit('launch:publish:' + clientKey(_req), 20, 60 * 60 * 1000)
  if (!limiter.allowed) return tooManyRequests(limiter.retryAfter)
  const launch = await db.chainLaunch.findFirst({ where: { mint: (await params).mint, cluster } })
  if (!launch) return new Response(null, { status: 404 })
  if (!launch.published) {
    try {
      const { pool } = await readLaunch(new Connection(rpcUrl), new PublicKey(launch.mint))
      const creator = 'bondingCurve' in pool ? pool.bondingCurve.creator : pool.creator
      if (creator.toBase58() !== launch.creator) return new Response(null, { status: 403 })
      await db.chainLaunch.update({ where: { mint: launch.mint }, data: { published: true } })
    } catch {
      return Response.json({ error: 'Пул ще не доступний через RPC. Спробуй оновити каталог.' }, { status: 409 })
    }
  }
  return Response.json({ mint: launch.mint })
}
