import { Connection, PublicKey, type ParsedTransactionWithMeta } from '@solana/web3.js'
import { Prisma } from '@prisma/client'
import { LaunchpadPool } from '@raydium-io/raydium-sdk-v2'
import { PUMP_SDK, bondingCurvePda } from '@pump-fun/pump-sdk'
import { canonicalPumpPoolPda } from '@pump-fun/pump-sdk/swap'
import { chainEnabled, cluster, protocol, rpcUrl, solMint } from '@/lib/chain-config'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

const LAMPORTS_PER_SOL = 1_000_000_000
const CANDLE_MS = 5 * 60 * 1000
const INTERVALS: Record<string, number> = {
  '1m': 60 * 1000,
  '5m': CANDLE_MS,
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '4h': 4 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
}
const syncCache = new Map<string, { at: number; result: { pool: string | null; created: number } }>()
const syncInFlight = new Map<string, Promise<{ pool: string | null; created: number }>>()

async function getParsedTransactions(connection: Connection, signatures: string[]) {
  const transactions: Array<ParsedTransactionWithMeta | null> = []
  for (const signature of signatures) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const transaction = await connection.getParsedTransaction(signature, {
          commitment: 'confirmed',
          maxSupportedTransactionVersion: 0,
        })
        transactions.push(transaction)
        break
      } catch (error) {
        const isRateLimited = error instanceof Error && (error.message.includes('429') || error.message.includes('Too many requests'))
        if (!isRateLimited || attempt === 2) throw error
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  return transactions
}

function numberAmount(value: string, decimals: number) {
  return Number(value) / 10 ** decimals
}

function decodePumpTrade(logs: string[] | null | undefined, mint: PublicKey, pool: PublicKey | null) {
  if (!logs) return null
  for (const line of logs) {
    if (!line.startsWith('Program data: ')) continue
    const data = Buffer.from(line.slice('Program data: '.length), 'base64')
    if (data.length < 8) continue
    const payload = data.subarray(8)
    try {
      const event = PUMP_SDK.decodeTradeEventBc(payload)
      if (event.mint.equals(mint)) {
        return {
          type: event.isBuy ? 'buy' : 'sell',
          solRaw: event.solAmount,
          tokenRaw: event.tokenAmount,
          pool: pool?.toBase58() ?? '',
        }
      }
    } catch {
      // The event may belong to PumpSwap or another instruction.
    }
    if (!pool) continue
    try {
      const event = PUMP_SDK.decodeBuyEventAmm(payload)
      if (event.pool.equals(pool)) {
        return { type: 'buy', solRaw: event.userQuoteAmountIn, tokenRaw: event.baseAmountOut, pool: pool.toBase58() }
      }
    } catch {
      // Try the sell layout below.
    }
    try {
      const event = PUMP_SDK.decodeSellEventAmm(payload)
      if (event.pool.equals(pool)) {
        return { type: 'sell', solRaw: event.userQuoteAmountOut, tokenRaw: event.baseAmountIn, pool: pool.toBase58() }
      }
    } catch {
      continue
    }
  }
  return null
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

async function syncTradesNow(mint: string) {
  const mintKey = new PublicKey(mint)
  const quoteMint = new PublicKey(solMint)
  const connection = new Connection(rpcUrl, 'confirmed')
  const launch = await db.chainLaunch.findFirst({ where: { mint, cluster } })
  const marketState = await db.chainMarketState.findUnique({ where: { mint } })
  const creatorSignatures = launch
    ? await connection.getSignaturesForAddress(new PublicKey(launch.creator), { limit: 12 }, 'confirmed')
    : []
  const mintSignatures = await connection.getSignaturesForAddress(mintKey, { limit: 12 }, 'confirmed')
  const protocolSignatures = protocol === 'pump'
    ? await connection.getSignaturesForAddress(bondingCurvePda(mintKey), { limit: 25 }, 'confirmed')
    : []
  const sourceSignatures = [...new Map([...creatorSignatures, ...mintSignatures, ...protocolSignatures].map((item) => [item.signature, item])).values()]
  const mintTransactions = await getParsedTransactions(connection, sourceSignatures.map(({ signature }) => signature))
  const candidateKeys = new Set<string>()
  for (const transaction of mintTransactions) {
    for (const account of transaction?.transaction.message.accountKeys ?? []) candidateKeys.add(account.pubkey.toBase58())
  }
  const candidateAddresses = [...candidateKeys].map((address) => new PublicKey(address))
  const candidateAccounts = await connection.getMultipleAccountsInfo(candidateAddresses, 'confirmed')
  let pool: PublicKey | null = marketState?.pool ? new PublicKey(marketState.pool) : null
  if (!pool && protocol === 'pump') {
    const canonicalPool = canonicalPumpPoolPda(mintKey)
    if (await connection.getAccountInfo(canonicalPool, 'confirmed')) pool = canonicalPool
  }
  if (!pool) {
    for (const [index, account] of candidateAccounts.entries()) {
      if (!account) continue
      try {
        const decoded = LaunchpadPool.decode(account.data)
        if (decoded.mintA.equals(mintKey) && decoded.mintB.equals(quoteMint)) {
          pool = candidateAddresses[index]
          break
        }
      } catch {
        continue
      }
    }
  }
  const poolSignatures = pool ? await connection.getSignaturesForAddress(pool, { limit: 12 }, 'confirmed') : []
  const historySignatures = pool && !marketState?.historyComplete
    ? await connection.getSignaturesForAddress(pool, { limit: 25, before: marketState?.beforeSignature ?? undefined }, 'confirmed')
    : []
  const signatures = [...new Map([...sourceSignatures, ...poolSignatures, ...historySignatures].map((item) => [item.signature, item])).values()]
  const transactions = await getParsedTransactions(connection, signatures.map(({ signature }) => signature))
  const created: Array<{ signature: string; mint: string; pool: string; type: string; trader: string; solAmount: number; tokenAmount: number; priceSol: number; slot: number; blockTime: Date }> = []
  const poolState = pool ? await connection.getAccountInfo(pool, 'confirmed') : null
  const decoded = protocol === 'raydium' && poolState ? LaunchpadPool.decode(poolState.data) : null
  const decimals = decoded?.mintDecimalsA ?? 6

  for (const [index, transaction] of transactions.entries()) {
    const signature = signatures[index]?.signature
    const meta = transaction?.meta
    const blockTime = transaction?.blockTime
    if (!transaction || !meta || !signature || meta.err || blockTime === null || blockTime === undefined) continue
    const decodedPumpTrade = protocol === 'pump' ? decodePumpTrade(meta.logMessages, mintKey, pool) : null
    if (decodedPumpTrade) {
      const solAmount = numberAmount(decodedPumpTrade.solRaw.toString(), 9)
      const tokenAmount = numberAmount(decodedPumpTrade.tokenRaw.toString(), decimals)
      if (solAmount > 0 && tokenAmount > 0) {
        const trader = transaction.transaction.message.accountKeys.find((account) => account.signer)?.pubkey.toBase58()
        if (trader) {
          created.push({ signature, mint, pool: decodedPumpTrade.pool, type: decodedPumpTrade.type, trader, solAmount, tokenAmount, priceSol: solAmount / tokenAmount, slot: transaction.slot, blockTime: new Date(blockTime * 1000) })
          continue
        }
      }
    }
    const pre = meta.preTokenBalances ?? []
    const post = meta.postTokenBalances ?? []
    const accounts = new Map<number, { before: bigint; after: bigint }>()
    for (const balance of pre.filter((item) => item.mint === mint)) accounts.set(balance.accountIndex, { before: BigInt(balance.uiTokenAmount.amount), after: BigInt(0) })
    for (const balance of post.filter((item) => item.mint === mint)) {
      const current = accounts.get(balance.accountIndex) ?? { before: BigInt(0), after: BigInt(0) }
      current.after = BigInt(balance.uiTokenAmount.amount)
      accounts.set(balance.accountIndex, current)
    }
    const deltas = [...accounts.values()].map(({ before, after }) => after - before).filter((value) => value !== BigInt(0))
    const positive = deltas.find((value) => value > BigInt(0))
    const negative = deltas.find((value) => value < BigInt(0))
    if (positive === undefined || negative === undefined) continue
    const type = positive > BigInt(0) ? 'buy' : 'sell'
    const tokenRaw = type === 'buy' ? positive : -negative
    const fee = meta.fee ?? 0
    const feePayerIndex = transaction.transaction.message.accountKeys.findIndex((account) => account.signer)
    if (feePayerIndex < 0) continue
    const solDelta = (meta.postBalances[feePayerIndex] ?? 0) - (meta.preBalances[feePayerIndex] ?? 0)
    const solRaw = type === 'buy' ? -(solDelta + fee) : solDelta + fee
    const solAmount = solRaw / LAMPORTS_PER_SOL
    const tokenAmount = numberAmount(tokenRaw.toString(), decimals)
    if (!(solAmount > 0) || !(tokenAmount > 0)) continue
    const trader = transaction.transaction.message.accountKeys[feePayerIndex].pubkey.toBase58()
    created.push({ signature, mint, pool: pool?.toBase58() ?? '', type, trader, solAmount, tokenAmount, priceSol: solAmount / tokenAmount, slot: transaction.slot, blockTime: new Date(blockTime * 1000) })
  }

  for (const trade of created) {
    try {
      await db.chainTrade.create({ data: { ...trade, protocol, cluster } })
    } catch (error) {
      if (isUniqueViolation(error)) continue
      throw error
    }
    const bucket = new Date(Math.floor(trade.blockTime.getTime() / CANDLE_MS) * CANDLE_MS)
    const candle = await db.chainCandle.findUnique({ where: { mint_intervalStart: { mint, intervalStart: bucket } } })
    if (!candle) {
      try {
        await db.chainCandle.create({ data: { mint, intervalStart: bucket, open: trade.priceSol, high: trade.priceSol, low: trade.priceSol, close: trade.priceSol, volumeSol: trade.solAmount, volumeTokens: trade.tokenAmount, tradeCount: 1 } })
      } catch (error) {
        if (!isUniqueViolation(error)) throw error
        await db.chainCandle.updateMany({ where: { mint, intervalStart: bucket }, data: { high: trade.priceSol, low: trade.priceSol, close: trade.priceSol, volumeSol: { increment: trade.solAmount }, volumeTokens: { increment: trade.tokenAmount }, tradeCount: { increment: 1 } } })
      }
    } else {
      await db.chainCandle.update({ where: { id: candle.id }, data: { high: Math.max(candle.high, trade.priceSol), low: Math.min(candle.low, trade.priceSol), close: trade.priceSol, volumeSol: { increment: trade.solAmount }, volumeTokens: { increment: trade.tokenAmount }, tradeCount: { increment: 1 } } })
    }
  }
  if (pool) {
    const oldest = historySignatures.at(-1)?.signature ?? marketState?.beforeSignature ?? null
    await db.chainMarketState.upsert({
      where: { mint },
      create: { mint, pool: pool.toBase58(), protocol, migrationStatus: pool && protocol === 'pump' ? 'graduated' : 'bonding_curve', beforeSignature: oldest, historyComplete: historySignatures.length < 25 },
      update: { pool: pool.toBase58(), protocol, migrationStatus: pool && protocol === 'pump' ? 'graduated' : 'bonding_curve', beforeSignature: oldest, historyComplete: historySignatures.length < 25 },
    })
  }
  return { pool: pool?.toBase58() ?? null, created: created.length }
}

async function syncTrades(mint: string) {
  const cached = syncCache.get(mint)
  if (cached && Date.now() - cached.at < 12_000) return cached.result
  const running = syncInFlight.get(mint)
  if (running) return running
  const request = syncTradesNow(mint).then((result) => {
    syncCache.set(mint, { at: Date.now(), result })
    return result
  }).finally(() => syncInFlight.delete(mint))
  syncInFlight.set(mint, request)
  return request
}

function aggregateCandles(trades: Array<{ blockTime: Date; priceSol: number; solAmount: number; tokenAmount: number; }>, intervalMs: number) {
  const buckets = new Map<number, { intervalStart: Date; open: number; high: number; low: number; close: number; volumeSol: number; volumeTokens: number; tradeCount: number }>()
  for (const trade of [...trades].sort((a, b) => a.blockTime.getTime() - b.blockTime.getTime())) {
    const start = Math.floor(trade.blockTime.getTime() / intervalMs) * intervalMs
    const current = buckets.get(start)
    if (!current) {
      buckets.set(start, { intervalStart: new Date(start), open: trade.priceSol, high: trade.priceSol, low: trade.priceSol, close: trade.priceSol, volumeSol: trade.solAmount, volumeTokens: trade.tokenAmount, tradeCount: 1 })
      continue
    }
    current.high = Math.max(current.high, trade.priceSol)
    current.low = Math.min(current.low, trade.priceSol)
    current.close = trade.priceSol
    current.volumeSol += trade.solAmount
    current.volumeTokens += trade.tokenAmount
    current.tradeCount += 1
  }
  return [...buckets.values()]
}

function marketStats(trades: Array<{ blockTime: Date; type: string; priceSol: number; solAmount: number }>) {
  const since = Date.now() - 24 * 60 * 60 * 1000
  const recent = trades.filter((trade) => trade.blockTime.getTime() >= since)
  const ordered = [...recent].sort((a, b) => a.blockTime.getTime() - b.blockTime.getTime())
  return {
    lastPrice: ordered.at(-1)?.priceSol ?? 0,
    firstPrice24h: ordered[0]?.priceSol ?? 0,
    volume24h: recent.reduce((sum, trade) => sum + trade.solAmount, 0),
    buyVolume24h: recent.filter((trade) => trade.type === 'buy').reduce((sum, trade) => sum + trade.solAmount, 0),
    sellVolume24h: recent.filter((trade) => trade.type === 'sell').reduce((sum, trade) => sum + trade.solAmount, 0),
    trades24h: recent.length,
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ mint: string }> }) {
  if (!chainEnabled) return new Response(null, { status: 404 })
  const mint = (await params).mint
  const requestedInterval = new URL(req.url).searchParams.get('interval') ?? '5m'
  const interval = INTERVALS[requestedInterval] ? requestedInterval : '5m'
  try {
    new PublicKey(mint)
    const sync = await syncTrades(mint)
    const [trades, allTrades] = await Promise.all([
      db.chainTrade.findMany({ where: { mint }, orderBy: { blockTime: 'desc' }, take: 100 }),
      db.chainTrade.findMany({ where: { mint }, orderBy: { blockTime: 'asc' }, take: 2000 }),
    ])
    return Response.json({ ...sync, interval, stats: marketStats(allTrades), trades, candles: aggregateCandles(allTrades, INTERVALS[interval]) })
  } catch (error) {
    console.error('GET /api/chain/[mint]/market failed:', error)
    const [trades, allTrades] = await Promise.all([
      db.chainTrade.findMany({ where: { mint }, orderBy: { blockTime: 'desc' }, take: 100 }),
      db.chainTrade.findMany({ where: { mint }, orderBy: { blockTime: 'asc' }, take: 2000 }),
    ])
    return Response.json({ pool: null, created: 0, interval, stale: true, warning: 'RPC тимчасово обмежив запит; показано останні збережені дані', stats: marketStats(allTrades), trades, candles: aggregateCandles(allTrades, INTERVALS[interval]) })
  }
}
