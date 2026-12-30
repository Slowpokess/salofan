/* eslint-disable @typescript-eslint/no-require-imports */
const { Connection } = require('@solana/web3.js')
const { OnlinePumpSdk, PUMP_AMM_PROGRAM_ID, PUMP_PROGRAM_ID } = require('@pump-fun/pump-sdk')

const rpc = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.devnet.solana.com'
const connection = new Connection(rpc, 'confirmed')
const sdk = new OnlinePumpSdk(connection)
Promise.all([sdk.fetchGlobal(), sdk.fetchFeeConfig()]).then(([global, feeConfig]) => {
  console.log(JSON.stringify({
    rpc,
    pumpProgram: PUMP_PROGRAM_ID.toBase58(),
    pumpSwapProgram: PUMP_AMM_PROGRAM_ID.toBase58(),
    tokenTotalSupply: global.tokenTotalSupply.toString(),
    feeConfigLoaded: Boolean(feeConfig),
  }))
}).catch((error) => {
  console.error(error)
  process.exitCode = 1
})
