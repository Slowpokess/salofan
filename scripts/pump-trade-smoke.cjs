/* eslint-disable @typescript-eslint/no-require-imports */
const { Connection, PublicKey, Transaction } = require('@solana/web3.js')
const { TOKEN_2022_PROGRAM_ID } = require('@solana/spl-token')
const {
  OnlinePumpSdk,
  PUMP_SDK,
  getBuyV3TokenAmountFromQuoteAmount,
  getSellSolAmountFromTokenAmount,
  isBondingCurveMigrated,
} = require('@pump-fun/pump-sdk')
const {
  canonicalPumpPoolPda,
  OnlinePumpAmmSdk,
  PumpAmmSdk,
  buyQuoteInput,
  sellBaseInput,
  supportsTradeV2,
} = require('@pump-fun/pump-sdk/swap')
const BN = require('bn.js')

const [mintArg, ownerArg, side = 'buy', input = '0.01'] = process.argv.slice(2)
if (!mintArg || !ownerArg || !['buy', 'sell'].includes(side)) {
  console.error('Usage: npm run pump:trade-smoke -- <mint> <owner> [buy|sell] [amount]')
  process.exit(2)
}

function units(value, decimals) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value)
  if (!match || (match[2] || '').length > decimals) throw new Error('Invalid amount')
  return new BN(match[1] + (match[2] || '').padEnd(decimals, '0'))
}

async function main() {
  const rpc = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.devnet.solana.com'
  const connection = new Connection(rpc, 'confirmed')
  const mint = new PublicKey(mintArg)
  const owner = new PublicKey(ownerArg)
  const sdk = new OnlinePumpSdk(connection)
  const [global, feeConfig] = await Promise.all([sdk.fetchGlobal(), sdk.fetchFeeConfig()])
  const state = side === 'buy'
    ? await sdk.fetchBuyState(mint, owner, TOKEN_2022_PROGRAM_ID)
    : await sdk.fetchSellState(mint, owner, TOKEN_2022_PROGRAM_ID)
  if (isBondingCurveMigrated(state.bondingCurve)) {
    const amm = new OnlinePumpAmmSdk(connection)
    const builder = new PumpAmmSdk()
    const poolAddress = canonicalPumpPoolPda(mint)
    const swapState = await amm.swapSolanaState(poolAddress, owner)
    if (!swapState.pool.baseMint.equals(mint)) throw new Error('Canonical pool base mint does not match input mint')
    if (!supportsTradeV2(swapState.pool)) throw new Error('PumpSwap pool does not support trade v2')
    const amount = units(input, side === 'buy' ? 9 : 6)
    const quote = side === 'buy'
      ? buyQuoteInput({
        quote: amount, slippage: 0,
        baseReserve: swapState.poolBaseAmount, quoteReserve: swapState.poolQuoteAmount,
        virtualQuoteReserves: swapState.pool.virtualQuoteReserves,
        globalConfig: swapState.globalConfig, baseMintAccount: swapState.baseMintAccount,
        baseMint: swapState.baseMint, coinCreator: swapState.pool.coinCreator,
        creator: swapState.pool.creator, feeConfig: swapState.feeConfig,
        quoteMint: swapState.pool.quoteMint, isMayhemMode: swapState.pool.isMayhemMode,
        creatorFeeBps: swapState.pool.creatorFeeBps, quoteTransferFee: swapState.quoteTransferFee,
        tradeV2: true,
      })
      : sellBaseInput({
        base: amount, slippage: 0,
        baseReserve: swapState.poolBaseAmount, quoteReserve: swapState.poolQuoteAmount,
        virtualQuoteReserves: swapState.pool.virtualQuoteReserves,
        feeBucketsTotal: swapState.pool.protocolFees.add(swapState.pool.creatorFees),
        globalConfig: swapState.globalConfig, baseMintAccount: swapState.baseMintAccount,
        baseMint: swapState.baseMint, coinCreator: swapState.pool.coinCreator,
        creator: swapState.pool.creator, feeConfig: swapState.feeConfig,
        quoteMint: swapState.pool.quoteMint, isMayhemMode: swapState.pool.isMayhemMode,
        creatorFeeBps: swapState.pool.creatorFeeBps, quoteTransferFee: swapState.quoteTransferFee,
      })
    const instructions = side === 'buy'
      ? await builder.buyInstructions(swapState, quote.base, quote.maxQuote)
      : await builder.sellInstructions(swapState, amount, quote.minQuote)
    const transaction = new Transaction({ feePayer: owner }).add(...instructions)
    transaction.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash
    console.log(JSON.stringify({
      rpc, mint: mint.toBase58(), owner: owner.toBase58(), side, input,
      venue: 'PumpSwap', pool: poolAddress.toBase58(), quote: (side === 'buy' ? quote.base : quote.minQuote).toString(),
      instructionCount: transaction.instructions.length,
      serializedBytes: transaction.serialize({ requireAllSignatures: false, verifySignatures: false }).length,
      sent: false,
    }, null, 2))
    return
  }

  const amount = units(input, side === 'buy' ? 9 : 6)
  const quote = side === 'buy'
    ? getBuyV3TokenAmountFromQuoteAmount({
      global, feeConfig, mintSupply: global.tokenTotalSupply,
      bondingCurve: state.bondingCurve, amount,
      curveBaseTokenBalance: 'curveBaseTokenBalance' in state ? state.curveBaseTokenBalance : new BN(0),
      quoteTransferFee: state.quoteTransferFee,
    })
    : getSellSolAmountFromTokenAmount({
      global, feeConfig, mintSupply: global.tokenTotalSupply,
      bondingCurve: state.bondingCurve, amount,
      quoteTransferFee: state.quoteTransferFee,
    })
  const instructions = side === 'buy'
    ? await PUMP_SDK.buyExactQuoteInV3Instructions({
      bondingCurve: state.bondingCurve,
      associatedUserAccountInfo: state.associatedUserAccountInfo,
      mint, user: owner, amount: quote, quoteAmount: amount,
      slippage: 1, tokenProgram: TOKEN_2022_PROGRAM_ID,
      quoteTokenProgram: state.quoteTokenProgram,
    })
    : await PUMP_SDK.sellV3Instructions({
      bondingCurve: state.bondingCurve, mint, user: owner, amount,
      quoteAmount: quote, slippage: 1, tokenProgram: TOKEN_2022_PROGRAM_ID,
      quoteTokenProgram: state.quoteTokenProgram,
    })
  const transaction = new Transaction({ feePayer: owner }).add(...instructions)
  transaction.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash
  console.log(JSON.stringify({
    rpc, mint: mint.toBase58(), owner: owner.toBase58(), side, input,
    quote: quote.toString(), instructionCount: transaction.instructions.length,
    serializedBytes: transaction.serialize({ requireAllSignatures: false, verifySignatures: false }).length,
    sent: false,
  }, null, 2))
}

main().catch((error) => {
  console.error(error?.message || error)
  process.exitCode = 1
})
