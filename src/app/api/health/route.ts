import { Connection } from '@solana/web3.js'
import { chainEnabled, cluster, rpcUrl } from '@/lib/chain-config'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const startedAt = Date.now()
  const checks: { database: 'ok' | 'error'; rpc: 'ok' | 'error'; rpcLatencyMs?: number; slot?: number; error?: string } = {
    database: 'error',
    rpc: 'error',
  }

  try {
    await db.$queryRaw`SELECT 1`
    checks.database = 'ok'
  } catch {
    checks.error = 'database unavailable'
  }

  try {
    const rpcStartedAt = Date.now()
    const epoch = await new Connection(rpcUrl, 'confirmed').getEpochInfo()
    checks.rpc = 'ok'
    checks.rpcLatencyMs = Date.now() - rpcStartedAt
    checks.slot = epoch.absoluteSlot
  } catch {
    checks.error = checks.error ? checks.error + '; rpc unavailable' : 'rpc unavailable'
  }

  const healthy = chainEnabled && checks.database === 'ok' && checks.rpc === 'ok'
  return Response.json({
    status: healthy ? 'ok' : 'degraded',
    cluster,
    uptimeMs: Date.now() - startedAt,
    checks,
    timestamp: new Date().toISOString(),
  }, { status: healthy ? 200 : 503 })
}
