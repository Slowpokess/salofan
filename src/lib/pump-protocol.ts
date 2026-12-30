'use client'

import { getAssociatedTokenAddressSync, TOKEN_2022_PROGRAM_ID } from '@solana/spl-token'
import {
  getBuyV3TokenAmountFromQuoteAmount,
  getSellSolAmountFromTokenAmount,
  isBondingCurveMigrated,
  OnlinePumpSdk,
  PUMP_SDK,
} from '@pump-fun/pump-sdk'
import {
  canonicalPumpPoolPda,
  OnlinePumpAmmSdk,
  PumpAmmSdk,
  supportsTradeV2,
} from '@pump-fun/pump-sdk/swap'
import { Keypair, PublicKey, Transaction, type Connection, type Signer, type TransactionInstruction } from '@solana/web3.js'
import BN from 'bn.js'
import { parseUnits, slippageBps, solMint, type Launch } from './chain-config'

export type PumpTransactionBundle = { transactions: Transaction[]; signers: Signer[][] }
export type PumpSide = 'buy' | 'sell'

const quoteMint = new PublicKey(solMint)
const tokenDecimals = 6
const tradeFeeReserveLamports = 5_000_000

function validatePumpLaunchFields(fields: Omit<Launch, 'mint' | 'creator'>) {
  const name = fields.name.trim()
  const symbol = fields.symbol.trim().toUpperCase()
  if (name.length < 2 || name.length > 32) throw new Error('Назва токена має містити від 2 до 32 символів')
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) throw new Error('Тікер має містити від 2 до 10 латинських літер або цифр')
  if (fields.description.length > 500) throw new Error('Опис токена не може перевищувати 500 символів')
  if (fields.image && (!fields.image.startsWith('https://') || fields.image.length > 500)) {
    throw new Error('Зображення має бути HTTPS-посиланням до 500 символів')
  }
}

function validateSlippage(value: number) {
  if (!Number.isInteger(value) || value < 0 || value > 5_000) throw new Error('Slippage має бути від 0 до 50%')
}

function transaction(owner: PublicKey, instructions: TransactionInstruction[]) {
  return new Transaction({ feePayer: owner }).add(...instructions)
}

export async function preparePumpLaunch(connection: Connection, owner: PublicKey, fields: Omit<Launch, 'mint' | 'creator'>) {
  validatePumpLaunchFields(fields)
  const mintKeypair = Keypair.generate()
  const metadataOrigin = process.env.NEXT_PUBLIC_SALOFAN_ORIGIN || window.location.origin
  const uri = new URL('/api/launches/' + mintKeypair.publicKey.toBase58(), metadataOrigin).href
  if (!uri.startsWith('https://') && process.env.NEXT_PUBLIC_SALOFAN_CLUSTER === 'mainnet-beta') {
    throw new Error('Для mainnet потрібен публічний HTTPS URL метаданих')
  }
  const instruction = await PUMP_SDK.createV2Instruction({
    mint: mintKeypair.publicKey,
    name: fields.name,
    symbol: fields.symbol,
    uri,
    creator: owner,
    user: owner,
    mayhemMode: false,
    holderReward: false,
    quoteMint,
  })
  const response = await fetch('/api/launches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...fields, mint: mintKeypair.publicKey.toBase58(), creator: owner.toBase58() }),
  })
  if (!response.ok) throw new Error('Не вдалося зберегти Pump-токен у каталозі')
  return {
    mint: mintKeypair.publicKey.toBase58(),
    transactions: [transaction(owner, [instruction])],
    signers: [[mintKeypair]],
  } satisfies PumpTransactionBundle & { mint: string }
}

export async function readPumpCurve(connection: Connection, mint: PublicKey) {
  const sdk = new OnlinePumpSdk(connection)
  const bondingCurve = await sdk.fetchBondingCurve(mint)
  return {
    bondingCurve,
    migrated: isBondingCurveMigrated(bondingCurve),
    tokenDecimals,
  }
}

export async function preparePumpTrade(connection: Connection, owner: PublicKey, mint: PublicKey, side: PumpSide, input: string, requestedSlippageBps = slippageBps) {
  validateSlippage(requestedSlippageBps)
  const inputAmount = new BN(parseUnits(input, side === 'buy' ? 9 : tokenDecimals))
  if (side === 'buy') {
    const balance = await connection.getBalance(owner, 'confirmed')
    const required = inputAmount.add(new BN(tradeFeeReserveLamports))
    if (new BN(balance).lt(required)) {
      throw new Error(`Недостатньо SOL: потрібно щонайменше ${required.toString()} lamports з урахуванням комісії та rent`)
    }
  } else {
    const tokenAccount = getAssociatedTokenAddressSync(mint, owner, false, TOKEN_2022_PROGRAM_ID)
    const account = await connection.getTokenAccountBalance(tokenAccount, 'confirmed').catch(() => null)
    if (!account || new BN(account.value.amount).lt(inputAmount)) {
      throw new Error('На цьому гаманці недостатньо токенів для продажу або ще не створено token account')
    }
  }
  const sdk = new OnlinePumpSdk(connection)
  const global = await sdk.fetchGlobal()
  const feeConfig = await sdk.fetchFeeConfig()
  const slippage = requestedSlippageBps / 100
  const tokenAmount = side === 'buy' ? null : inputAmount
  const state = side === 'buy'
    ? await sdk.fetchBuyState(mint, owner, TOKEN_2022_PROGRAM_ID)
    : await sdk.fetchSellState(mint, owner, TOKEN_2022_PROGRAM_ID)
  if (isBondingCurveMigrated(state.bondingCurve)) {
    return preparePumpSwapTrade(connection, owner, mint, side, input, requestedSlippageBps)
  }

  const amount = side === 'buy' ? inputAmount : tokenAmount!
  const associatedUserAccountInfo = side === 'buy'
    ? (state as Awaited<ReturnType<OnlinePumpSdk['fetchBuyState']>>).associatedUserAccountInfo
    : null
  const quoteAmount = side === 'buy'
    ? getBuyV3TokenAmountFromQuoteAmount({
      global,
      feeConfig,
      mintSupply: global.tokenTotalSupply,
      bondingCurve: state.bondingCurve,
      amount,
      curveBaseTokenBalance: 'curveBaseTokenBalance' in state ? state.curveBaseTokenBalance : new BN(0),
      quoteTransferFee: state.quoteTransferFee,
    })
    : getSellSolAmountFromTokenAmount({
      global,
      feeConfig,
      mintSupply: global.tokenTotalSupply,
      bondingCurve: state.bondingCurve,
      amount,
      quoteTransferFee: state.quoteTransferFee,
    })
  const instructions = side === 'buy'
    ? await PUMP_SDK.buyExactQuoteInV3Instructions({
      bondingCurve: state.bondingCurve,
      associatedUserAccountInfo,
      mint,
      user: owner,
      amount: quoteAmount,
      quoteAmount: amount,
      slippage,
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      quoteTokenProgram: state.quoteTokenProgram,
    })
    : await PUMP_SDK.sellV3Instructions({
      bondingCurve: state.bondingCurve,
      mint,
      user: owner,
      amount,
      quoteAmount,
      slippage,
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      quoteTokenProgram: state.quoteTokenProgram,
    })
  const minimumOut = quoteAmount.mul(new BN(10_000 - requestedSlippageBps)).div(new BN(10_000))
  return {
    outputDecimals: side === 'buy' ? tokenDecimals : 9,
    minimum: minimumOut.toString(),
    venue: 'Pump bonding curve',
    build: async (): Promise<PumpTransactionBundle> => ({ transactions: [transaction(owner, instructions)], signers: [[]] }),
  }
}

async function preparePumpSwapTrade(connection: Connection, owner: PublicKey, mint: PublicKey, side: PumpSide, input: string, requestedSlippageBps: number) {
  const amm = new OnlinePumpAmmSdk(connection)
  const ammBuilder = new PumpAmmSdk()
  const pool = canonicalPumpPoolPda(mint)
  const state = await amm.swapSolanaState(pool, owner)
  if (!state.pool.baseMint.equals(mint)) throw new Error('Некоректний canonical PumpSwap pool')
  if (!supportsTradeV2(state.pool)) throw new Error('Цей PumpSwap pool не підтримує актуальний trade v2')

  const amount = new BN(parseUnits(input, side === 'buy' ? 9 : tokenDecimals))
  const slippage = requestedSlippageBps / 100
  if (side === 'buy') {
    const quote = await import('@pump-fun/pump-sdk/swap').then(({ buyQuoteInput }) => buyQuoteInput({
      quote: amount,
      slippage: 0,
      baseReserve: state.poolBaseAmount,
      quoteReserve: state.poolQuoteAmount,
      virtualQuoteReserves: state.pool.virtualQuoteReserves,
      globalConfig: state.globalConfig,
      baseMintAccount: state.baseMintAccount,
      baseMint: state.baseMint,
      coinCreator: state.pool.coinCreator,
      creator: state.pool.creator,
      feeConfig: state.feeConfig,
      quoteMint: state.pool.quoteMint,
      isMayhemMode: state.pool.isMayhemMode,
      creatorFeeBps: state.pool.creatorFeeBps,
      quoteTransferFee: state.quoteTransferFee,
      tradeV2: true,
    }))
    const minimum = quote.base.mul(new BN(10_000 - requestedSlippageBps)).div(new BN(10_000))
    const instructions = await ammBuilder.buyInstructions(state, quote.base, quote.maxQuote)
    return {
      outputDecimals: tokenDecimals,
      minimum: minimum.toString(),
      venue: 'PumpSwap',
      build: async (): Promise<PumpTransactionBundle> => ({ transactions: [transaction(owner, instructions)], signers: [[]] }),
    }
  }

  const { sellBaseInput } = await import('@pump-fun/pump-sdk/swap')
  const quote = sellBaseInput({
    base: amount,
    slippage,
    baseReserve: state.poolBaseAmount,
    quoteReserve: state.poolQuoteAmount,
    virtualQuoteReserves: state.pool.virtualQuoteReserves,
    feeBucketsTotal: state.pool.protocolFees.add(state.pool.creatorFees),
    globalConfig: state.globalConfig,
    baseMintAccount: state.baseMintAccount,
    baseMint: state.baseMint,
    coinCreator: state.pool.coinCreator,
    creator: state.pool.creator,
    feeConfig: state.feeConfig,
    quoteMint: state.pool.quoteMint,
    isMayhemMode: state.pool.isMayhemMode,
    creatorFeeBps: state.pool.creatorFeeBps,
    quoteTransferFee: state.quoteTransferFee,
  })
  const instructions = await ammBuilder.sellInstructions(state, amount, quote.minQuote)
  return {
    outputDecimals: 9,
    minimum: quote.minQuote.toString(),
    venue: 'PumpSwap',
    build: async (): Promise<PumpTransactionBundle> => ({ transactions: [transaction(owner, instructions)], signers: [[]] }),
  }
}
