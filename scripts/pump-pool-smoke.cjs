/* eslint-disable @typescript-eslint/no-require-imports */
const { Connection, PublicKey } = require('@solana/web3.js')
const {
  OnlinePumpSdk,
  bondingCurvePda,
  isBondingCurveMigrated,
} = require('@pump-fun/pump-sdk')
const {
  canonicalPumpPoolPda,
  OnlinePumpAmmSdk,
  supportsTradeV2,
} = require('@pump-fun/pump-sdk/swap')

const [mintArg] = process.argv.slice(2)
if (!mintArg) {
  console.error('Usage: npm run pump:pool-smoke -- <mint>')
  process.exit(2)
}

async function main() {
  const rpc = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.devnet.solana.com'
  const connection = new Connection(rpc, 'confirmed')
  const mint = new PublicKey(mintArg)
  const pump = new OnlinePumpSdk(connection)
  const bondingCurve = await pump.fetchBondingCurve(mint)
  const migrated = isBondingCurveMigrated(bondingCurve)
  const result = {
    rpc,
    mint: mint.toBase58(),
    bondingCurve: bondingCurvePda(mint).toBase58(),
    migrated,
    tokenTotalSupply: bondingCurve.tokenTotalSupply.toString(),
    realTokenReserves: bondingCurve.realTokenReserves.toString(),
    realQuoteReserves: bondingCurve.realQuoteReserves.toString(),
  }

  if (migrated) {
    const pool = canonicalPumpPoolPda(mint)
    const amm = new OnlinePumpAmmSdk(connection)
    const state = await amm.swapSolanaState(pool, PublicKey.default)
    if (!state.pool.baseMint.equals(mint)) throw new Error('Canonical pool base mint does not match input mint')
    const [base, quote] = await Promise.all([
      connection.getTokenAccountBalance(state.pool.poolBaseTokenAccount, 'confirmed'),
      connection.getTokenAccountBalance(state.pool.poolQuoteTokenAccount, 'confirmed'),
    ])
    result.pool = {
      address: pool.toBase58(),
      baseVault: state.pool.poolBaseTokenAccount.toBase58(),
      quoteVault: state.pool.poolQuoteTokenAccount.toBase58(),
      baseReserve: base.value.amount,
      quoteReserve: quote.value.amount,
      protocolFees: state.pool.protocolFees.toString(),
      creatorFees: state.pool.creatorFees.toString(),
      tradeV2: supportsTradeV2(state.pool),
    }
  }

  console.log(JSON.stringify(result, null, 2))
}

main().catch((error) => {
  console.error(error?.message || error)
  process.exitCode = 1
})
