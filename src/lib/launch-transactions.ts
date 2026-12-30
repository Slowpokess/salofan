'use client'

import { getPdaLaunchpadConfigId, Raydium, TxVersion } from '@raydium-io/raydium-sdk-v2'
import { Keypair, PublicKey, Transaction, VersionedTransaction, type Connection, type Signer } from '@solana/web3.js'
import BN from 'bn.js'
import { cluster, parseUnits, protocol, slippageBps, solMint, type Launch } from './chain-config'
import { launchProgram, platform, quoteMint, readLaunch } from './launch-state'
import type { RaydiumPool } from './launch-state'
import { preparePumpLaunch, preparePumpTrade } from './pump-protocol'

type Side = 'buy' | 'sell'
type WalletTransaction = Transaction | VersionedTransaction
const dex = 'https://transaction-v1.raydium.io'

export async function jsonResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null)
  if (!response.ok || body === null) throw new Error(body?.error ?? 'Не вдалося отримати відповідь сервера')
  return body as T
}

function sdk(connection: Connection, owner: PublicKey) {
  return Raydium.load({
    connection, owner, cluster: cluster === 'devnet' ? 'devnet' : 'mainnet',
    disableLoadToken: true, disableFeatureCheck: true, blockhashCommitment: 'confirmed',
  })
}

export async function prepareLaunch(connection: Connection, owner: PublicKey, fields: Omit<Launch, 'mint' | 'creator'>) {
  if (protocol === 'pump') return preparePumpLaunch(connection, owner, fields)
  const key = Keypair.generate()
  const mint = key.publicKey.toBase58()
  const metadataOrigin = process.env.NEXT_PUBLIC_SALOFAN_ORIGIN || window.location.origin
  const uri = new URL('/api/launches/' + mint, metadataOrigin).href
  if (!uri.startsWith('https://') && cluster === 'mainnet-beta') throw new Error('Для mainnet потрібен публічний HTTPS URL метаданих')
  const client = await sdk(connection, owner)
  const configId = getPdaLaunchpadConfigId(launchProgram, quoteMint, 0, 0).publicKey
  const built = await client.launchpad.createLaunchpad({
    programId: launchProgram, platformId: platform, configId,
    mintA: key.publicKey, decimals: 6, name: fields.name, symbol: fields.symbol, uri,
    migrateType: 'cpmm', createOnly: true, buyAmount: new BN(0),
    // Phantom can reject v0 transactions with address lookup tables for some wallet accounts.
    // This launch transaction fits in the legacy format and still carries the mint signer.
    extraSigners: [key], txVersion: TxVersion.LEGACY,
  })
  await jsonResponse(await fetch('/api/launches', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...fields, mint, creator: owner.toBase58() }),
  }))
  return { mint, ...built }
}

interface DexQuote {
  success: boolean
  data: { inputMint: string; outputMint: string; inputAmount: string; outputAmount: string; otherAmountThreshold: string }
}

export async function prepareTrade(connection: Connection, owner: PublicKey, address: string, side: Side, input: string, requestedSlippageBps = slippageBps) {
  if (protocol === 'pump') return preparePumpTrade(connection, owner, new PublicKey(address), side, input, requestedSlippageBps)
  const mintA = new PublicKey(address)
  const { pool } = await readLaunch(connection, mintA)
  const amount = parseUnits(input, side === 'buy' ? 9 : pool.mintDecimalsA)
  const outputDecimals = side === 'buy' ? pool.mintDecimalsA : 9
  if (pool.status === 2) {
    if (cluster !== 'mainnet-beta') throw new Error('Маршрутизатор DEX у цій збірці доступний на Mainnet')
    const inputMint = side === 'buy' ? solMint : address
    const outputMint = side === 'buy' ? address : solMint
    const query = new URLSearchParams({
      inputMint, outputMint, amount, slippageBps: String(requestedSlippageBps), txVersion: 'V0',
    })
    const quote = await jsonResponse<DexQuote>(await fetch(dex + '/compute/swap-base-in?' + query))
    const data = quote.data
    if (!quote.success || data.inputMint !== inputMint || data.outputMint !== outputMint ||
        data.inputAmount !== amount || !/^[1-9]\d*$/.test(data.otherAmountThreshold)) {
      throw new Error('Для цієї суми ще немає маршруту DEX')
    }
    return {
      outputDecimals, minimum: data.otherAmountThreshold, venue: 'Raydium DEX',
      async build() {
        const result = await jsonResponse<{ success: boolean; data: { transaction: string }[] }>(
          await fetch(dex + '/transaction/swap-base-in', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              computeUnitPriceMicroLamports: '50000', swapResponse: quote, txVersion: 'V0',
              wallet: owner.toBase58(), wrapSol: side === 'buy', unwrapSol: side === 'sell',
            }),
          }),
        )
        if (!result.success || !result.data?.length) throw new Error('Не вдалося зібрати обмін DEX')
        const transactions = result.data.map(({ transaction }) =>
          VersionedTransaction.deserialize(Uint8Array.from(atob(transaction), (char) => char.charCodeAt(0))),
        )
        for (const transaction of transactions) {
          if (!transaction.message.staticAccountKeys[0]?.equals(owner) ||
              transaction.message.header.numRequiredSignatures !== 1) {
            throw new Error('Непідтримуваний підпис для транзакції DEX')
          }
        }
        return { transactions, signers: transactions.map(() => [] as Signer[]) }
      },
    }
  }
  if (pool.status !== 0) throw new Error('Триває міграція пулу')
  const client = await sdk(connection, owner)
  const params = {
    programId: launchProgram, mintA, mintB: quoteMint, poolInfo: pool as RaydiumPool,
    txVersion: TxVersion.LEGACY as const, slippage: new BN(requestedSlippageBps),
  }
  if (side === 'buy') {
    const built = await client.launchpad.buyToken({ ...params, buyAmount: new BN(amount) })
    return {
      outputDecimals, minimum: built.extInfo.minDecimalOutAmount.toFixed(0), venue: 'Bonding curve',
      build: async () => ({ transactions: [built.transaction], signers: [built.signers] }),
    }
  }
  const built = await client.launchpad.sellToken({ ...params, sellAmount: new BN(amount) })
  return {
    outputDecimals, minimum: built.extInfo.outAmount.toString(), venue: 'Bonding curve',
    build: async () => ({ transactions: [built.transaction], signers: [built.signers] }),
  }
}

function walletErrorDetails(error: unknown): string {
  const details = new Set<string>()
  const seen = new Set<object>()
  function collect(value: unknown, depth: number) {
    if (typeof value === 'string') { details.add(value.slice(0, 500)); return }
    if (!value || typeof value !== 'object' || depth > 4 || seen.has(value)) return
    seen.add(value)
    const item = value as Record<string, unknown>
    if (typeof item.message === 'string') details.add(item.message.slice(0, 500))
    if (typeof item.code === 'number' || typeof item.code === 'string') details.add('код ' + String(item.code).slice(0, 64))
    collect(item.error, depth + 1)
    collect(item.cause, depth + 1)
    if (typeof item.data === 'object') collect(item.data, depth + 1)
  }
  collect(error, 0)
  return [...details].join(' · ') || 'Гаманець не надав подробиць'
}

function isStaleBlockhashError(error: unknown) {
  const message = walletErrorDetails(error).toLowerCase()
  return message.includes('blockhash not found') ||
    message.includes('block height exceeded') ||
    message.includes('expired blockhash') ||
    message.includes('transactionexpiredblockheightexceeded')
}

export async function sendTransactions(
  connection: Connection,
  sign: (transaction: WalletTransaction) => Promise<WalletTransaction>,
  bundle: { transactions: WalletTransaction[]; signers: Signer[][] },
  onSent: (signature: string) => void,
) {
  for (const [index, transaction] of bundle.transactions.entries()) {
    const signers = bundle.signers[index]
    let sent = false
    for (let attempt = 0; attempt < 2 && !sent; attempt += 1) {
      const latest = await connection.getLatestBlockhash('confirmed')
      if (transaction instanceof VersionedTransaction) {
        transaction.message.recentBlockhash = latest.blockhash
      } else {
        transaction.recentBlockhash = latest.blockhash
      }
      if (signers.length) {
        if (transaction instanceof VersionedTransaction) transaction.sign(signers)
        else transaction.partialSign(...signers)
      }
      const signed = await sign(transaction).catch((err: unknown) => {
        throw new Error('Помилка під час підпису або надсилання через гаманець: ' + walletErrorDetails(err), { cause: err })
      })
      let signature: string
      try {
        signature = await connection.sendRawTransaction(signed.serialize(), { preflightCommitment: 'confirmed' })
      } catch (error) {
        if (attempt === 0 && isStaleBlockhashError(error)) continue
        throw new Error('Помилка RPC під час надсилання: ' + walletErrorDetails(error), { cause: error })
      }
      onSent(signature)
      const result = await connection.confirmTransaction({ ...latest, signature }, 'confirmed')
      if (result.value.err) throw new Error('Solana відхилила транзакцію')
      sent = true
    }
  }
}
