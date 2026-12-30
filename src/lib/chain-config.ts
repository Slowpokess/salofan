export const cluster = process.env.NEXT_PUBLIC_SALOFAN_CLUSTER
export const protocol = process.env.NEXT_PUBLIC_SALOFAN_PROTOCOL ?? 'raydium'
export const chainEnabled = cluster === 'devnet' || cluster === 'mainnet-beta'
export const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ??
  (cluster === 'mainnet-beta' ? 'https://api.mainnet-beta.solana.com' : 'https://api.devnet.solana.com')
export const platformAddress = process.env.NEXT_PUBLIC_SALOFAN_PLATFORM
export const solMint = 'So11111111111111111111111111111111111111112'
export const slippageBps = 100

export interface Launch {
  mint: string
  creator: string
  name: string
  symbol: string
  description: string
  image: string | null
}

export function parseUnits(input: string, decimals: number): string {
  const match = /^(\d{1,20})(?:\.(\d+))?$/.exec(input.trim())
  if (!match || (match[2]?.length ?? 0) > decimals) throw new Error('Некоректна сума')
  const amount = BigInt(match[1] + (match[2] ?? '').padEnd(decimals, '0'))
  if (amount <= BigInt(0) || amount > BigInt("18446744073709551615")) throw new Error('Сума поза допустимим діапазоном')
  return amount.toString()
}

export function formatUnits(value: string, decimals: number): string {
  const digits = value.padStart(decimals + 1, '0')
  if (!decimals) return digits
  const fraction = digits.slice(-decimals).replace(/0+$/, '')
  return digits.slice(0, -decimals) + (fraction ? '.' + fraction : '')
}
