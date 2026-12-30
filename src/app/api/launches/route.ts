import { PublicKey } from '@solana/web3.js'
import { z } from 'zod'
import { chainEnabled, cluster, protocol } from '@/lib/chain-config'
import { db } from '@/lib/db'
import { clientKey, rateLimit, tooManyRequests } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
const publicFields = { mint: true, creator: true, name: true, symbol: true, description: true, image: true } as const
const address = z.string().max(44).refine((value) => {
  try { return new PublicKey(value).toBase58() === value } catch { return false }
})
const input = z.object({
  mint: address,
  creator: address,
  name: z.string().trim().min(2).refine((value) => Buffer.byteLength(value) <= 32),
  symbol: z.string().regex(/^[A-Z0-9]{2,10}$/),
  description: z.string().trim().max(500),
  image: z.string().url().max(500).refine((value) => value.startsWith('https://')).nullable(),
})

export async function GET(req: Request) {
  if (!chainEnabled) return new Response(null, { status: 404 })
  const mint = new URL(req.url).searchParams.get('mint')
  if (mint) {
    if (!address.safeParse(mint).success) return new Response(null, { status: 400 })
    const launch = await db.chainLaunch.findFirst({ where: { mint, cluster, published: true }, select: publicFields })
    return launch ? Response.json(launch) : Response.json({ error: 'Токен відсутній у каталозі' }, { status: 404 })
  }
  return Response.json(await db.chainLaunch.findMany({
    where: { cluster, published: true }, select: publicFields, orderBy: { createdAt: 'desc' }, take: 100,
  }))
}

export async function POST(req: Request) {
  if (!chainEnabled) return new Response(null, { status: 404 })
  const limiter = rateLimit('launch:create:' + clientKey(req), 10, 60 * 60 * 1000)
  if (!limiter.allowed) return tooManyRequests(limiter.retryAfter)
  const body = await req.text()
  if (body.length > 4096) return new Response(null, { status: 413 })
  const result = input.safeParse(await Promise.resolve().then(() => JSON.parse(body)).catch(() => null))
  if (!result.success) return Response.json({ error: 'Перевір поля токена' }, { status: 400 })
  const existing = await db.chainLaunch.upsert({
    where: { mint: result.data.mint },
    update: {},
    create: { ...result.data, cluster: cluster!, protocol, metadataVersion: 'v1', migrationStatus: 'bonding_curve' },
  })
  if (existing.cluster !== cluster || Object.entries(result.data).some(([key, value]) => existing[key as keyof typeof existing] !== value)) {
    return Response.json({ error: 'Адресу вже зарезервовано' }, { status: 409 })
  }
  return Response.json({ mint: existing.mint })
}
