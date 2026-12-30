/** Форматування чисел і часу (українською) */

export function formatUsd(n: number): string {
  if (!Number.isFinite(n)) return '$0'
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`
  return `$${n.toFixed(2)}`
}

export function formatPriceUsd(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return '$0'
  if (p >= 1) return `$${p.toFixed(2)}`
  if (p >= 0.01) return `$${p.toFixed(4)}`
  const s = p.toFixed(10).replace(/0+$/, '')
  return `$${s}`
}

export function formatSol(n: number): string {
  if (!Number.isFinite(n)) return '0 SOL'
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k SOL`
  return `${n.toFixed(n >= 10 ? 1 : 3)} SOL`
}

export function formatTokens(n: number): string {
  if (!Number.isFinite(n)) return '0'
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return n.toFixed(0)
}

export function timeAgo(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const sec = Math.floor((Date.now() - d.getTime()) / 1000)
  if (sec < 60) return 'щойно'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} хв тому`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} год тому`
  const days = Math.floor(hr / 24)
  return `${days} дн тому`
}

export function shortAddr(addr: string): string {
  if (addr.length <= 10) return addr
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`
}

export function shortNick(nick: string): string {
  return nick.length > 14 ? `${nick.slice(0, 13)}…` : nick
}
