import { DEVNET_PROGRAM_ID, LAUNCHPAD_PLATFORM, LAUNCHPAD_PROGRAM, LaunchpadPool, getPdaLaunchpadPoolId } from '@raydium-io/raydium-sdk-v2'
import { OnlinePumpSdk, bondingCurvePda, isBondingCurveMigrated, type BondingCurve } from '@pump-fun/pump-sdk'
import { canonicalPumpPoolPda, OnlinePumpAmmSdk } from '@pump-fun/pump-sdk/swap'
import { PublicKey, type Connection } from '@solana/web3.js'
import BN from 'bn.js'
import { cluster, platformAddress, protocol, solMint } from './chain-config'

export const quoteMint = new PublicKey(solMint)
export const launchProgram = cluster === 'devnet' ? DEVNET_PROGRAM_ID.LAUNCHPAD_PROGRAM : LAUNCHPAD_PROGRAM
export const platform = platformAddress ? new PublicKey(platformAddress) :
  cluster === 'devnet' ? DEVNET_PROGRAM_ID.LAUNCHPAD_PLATFORM : LAUNCHPAD_PLATFORM

export type RaydiumPool = ReturnType<typeof LaunchpadPool.decode>

type PumpPoolView = {
  pump: true
  status: number
  realB: BN
  totalFundRaisingB: BN
  virtualA: BN
  virtualB: BN
  mintDecimalsA: number
  curveProgress: number
  bondingCurve: BondingCurve
}

export type LaunchPoolView = RaydiumPool | PumpPoolView

export async function readLaunch(connection: Connection, mint: PublicKey): Promise<{ poolId: PublicKey; pool: LaunchPoolView }> {
  if (protocol === 'pump') {
    const sdk = new OnlinePumpSdk(connection)
    const bondingCurve = await sdk.fetchBondingCurve(mint)
    const migrated = isBondingCurveMigrated(bondingCurve)
    if (migrated) {
      const amm = new OnlinePumpAmmSdk(connection)
      const poolKey = canonicalPumpPoolPda(mint)
      const pool = await amm.fetchPool(poolKey)
      if (!pool.baseMint.equals(mint)) throw new Error('Некоректний canonical PumpSwap pool')
      const [baseBalance, quoteBalance] = await Promise.all([
        connection.getTokenAccountBalance(pool.poolBaseTokenAccount, 'confirmed'),
        connection.getTokenAccountBalance(pool.poolQuoteTokenAccount, 'confirmed'),
      ])
      const baseReserve = new BN(baseBalance.value.amount)
      const quoteReserve = new BN(quoteBalance.value.amount)
      return {
        poolId: poolKey,
        pool: {
          pump: true,
          status: 2,
          realB: quoteReserve.sub(pool.protocolFees).sub(pool.creatorFees).max(new BN(0)),
          totalFundRaisingB: pool.virtualQuoteReserves,
          virtualA: baseReserve,
          virtualB: quoteReserve,
          mintDecimalsA: Number(baseBalance.value.decimals),
          curveProgress: 100,
          bondingCurve,
        },
      }
    }
    const initialRealTokens = bondingCurve.tokenTotalSupply.sub(bondingCurve.virtualTokenReserves)
    const sold = initialRealTokens.gt(new BN(0)) ? initialRealTokens.sub(bondingCurve.realTokenReserves) : new BN(0)
    const curveProgress = initialRealTokens.gt(new BN(0)) ? Math.max(0, Math.min(100, sold.mul(new BN(10000)).div(initialRealTokens).toNumber() / 100)) : 0
    return {
      poolId: bondingCurvePda(mint),
      pool: {
        pump: true,
        status: migrated ? 2 : 0,
        realB: bondingCurve.realQuoteReserves,
        totalFundRaisingB: bondingCurve.virtualQuoteReserves,
        virtualA: bondingCurve.virtualTokenReserves,
        virtualB: bondingCurve.virtualQuoteReserves,
        mintDecimalsA: 6,
        curveProgress,
        bondingCurve,
      },
    }
  }
  const poolId = getPdaLaunchpadPoolId(launchProgram, mint, quoteMint).publicKey
  const account = await connection.getAccountInfo(poolId, 'confirmed')
  if (!account || !account.owner.equals(launchProgram)) throw new Error('Крива ще не підтверджена')
  const pool = LaunchpadPool.decode(account.data)
  if (!pool.mintA.equals(mint) || !pool.mintB.equals(quoteMint) || !pool.platformId.equals(platform)) {
    throw new Error('Невідповідний пул LaunchLab')
  }
  return { poolId, pool }
}
