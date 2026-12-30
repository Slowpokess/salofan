import { db } from '@/lib/db'
import { enrichTokens, enrichToken } from '@/lib/token-view'
import { broadcast } from '@/lib/relay'
import { INITIAL_VIRTUAL_SOL, INITIAL_VIRTUAL_TOKENS } from '@/lib/curve'
import type { TokenView } from '@/lib/token-view'

export const dynamic = 'force-dynamic'

type SortMode = 'new' | 'hot' | 'top' | 'grad'

function sortViews(views: TokenView[], sort: SortMode): TokenView[] {
  const arr = [...views]
  switch (sort) {
    case 'new':
      return arr.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    case 'hot':
      return arr.sort(
        (a, b) => b.trades24h - a.trades24h || b.volume24h - a.volume24h,
      )
    case 'top':
      return arr.sort((a, b) => b.marketCapUsd - a.marketCapUsd)
    case 'grad':
      return arr
        .filter((t) => !t.graduated)
        .sort((a, b) => b.progress - a.progress)
    default:
      return arr
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const sort = (searchParams.get('sort') ?? 'hot') as SortMode
    const q = (searchParams.get('q') ?? '').trim().toLowerCase()
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') ?? 60)))

    const tokens = await db.token.findMany()
    const views = await enrichTokens(tokens)

    let filtered = views
    if (q) {
      filtered = filtered.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.symbol.toLowerCase().includes(q),
      )
    }
    if (sort === 'grad') {
      filtered = filtered.filter((t) => !t.graduated)
    }

    return Response.json({ tokens: sortViews(filtered, sort).slice(0, limit) })
  } catch (err) {
    console.error('GET /api/tokens failed:', err)
    return Response.json({ error: 'Помилка сервера' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string
      symbol?: string
      description?: string
      creator?: string
    }

    const name = (body.name ?? '').trim()
    const symbol = (body.symbol ?? '').trim().toUpperCase()
    const description = (body.description ?? '').trim().slice(0, 240)
    const creator = (body.creator ?? '').trim() || 'anon_degen'

    if (name.length < 2 || name.length > 32) {
      return Response.json(
        { error: 'Назва має бути від 2 до 32 символів' },
        { status: 400 },
      )
    }
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) {
      return Response.json(
        { error: 'Тікер: 2-10 латинських літер або цифр (напр. SALO)' },
        { status: 400 },
      )
    }

    const existing = await db.token.findUnique({ where: { symbol } })
    if (existing) {
      return Response.json(
        { error: `Тікер ${symbol} вже зайнятий — вигадай інший` },
        { status: 409 },
      )
    }

    const token = await db.token.create({
      data: {
        name,
        symbol,
        description: description || null,
        creator,
        avatarSeed: symbol + name,
        virtualSol: INITIAL_VIRTUAL_SOL,
        virtualTokens: INITIAL_VIRTUAL_TOKENS,
        realSol: 0,
        totalVolume: 0,
        graduated: false,
      },
    })

    const view = await enrichToken(token)
    broadcast('new-token', view)

    return Response.json({ token: view }, { status: 201 })
  } catch (err) {
    console.error('POST /api/tokens failed:', err)
    return Response.json({ error: 'Помилка сервера' }, { status: 500 })
  }
}
