'use client'

import { useQuery } from '@tanstack/react-query'
import { TokenAvatar } from './token-avatar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { TokenView } from '@/lib/token-view'
import { formatUsd } from '@/lib/format'

interface TopMoversProps {
  onOpenToken: (id: string) => void
}

/** Лідери зростання і падіння за 24 години */
export function TopMovers({ onOpenToken }: TopMoversProps) {
  const { data } = useQuery<{ tokens: TokenView[] }>({
    queryKey: ['tokens', 'hot', ''],
    queryFn: async () => {
      const res = await fetch('/api/tokens?sort=hot')
      if (!res.ok) throw new Error('failed')
      return res.json()
    },
    refetchInterval: 15000,
  })

  const tokens = data?.tokens ?? []
  const sorted = [...tokens].sort((a, b) => b.change24h - a.change24h)
  const top = sorted.slice(0, 3)
  const bottom = sorted.slice(-3).reverse()

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm">Лідери 24 годин</CardTitle>
      </CardHeader>
      <CardContent className="px-2 pb-3 space-y-3">
        <MoverGroup title="Зростають" tokens={top} onOpenToken={onOpenToken} />
        <MoverGroup title="Падають" tokens={bottom} onOpenToken={onOpenToken} invert />
      </CardContent>
    </Card>
  )
}

function MoverGroup({
  title,
  tokens,
  onOpenToken,
  invert = false,
}: {
  title: string
  tokens: TokenView[]
  onOpenToken: (id: string) => void
  invert?: boolean
}) {
  if (tokens.length === 0) return null
  return (
    <div>
      <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      <ul className="space-y-0.5">
        {tokens.map((token) => (
          <li key={token.id}>
            <button
              onClick={() => onOpenToken(token.id)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent"
              title={`Відкрити ${token.symbol}`}
            >
              <TokenAvatar
                seed={token.avatarSeed}
                symbol={token.symbol}
                size={26}
                className="shrink-0"
              />
              <span className="min-w-0 flex-1 truncate text-xs font-medium">
                {token.symbol}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {formatUsd(token.marketCapUsd)}
              </span>
              <span
                className={`w-14 shrink-0 text-right text-xs font-semibold tabular-nums ${invert ? 'text-destructive' : 'text-chart-3'}`}
              >
                {token.change24h >= 0 ? '+' : ''}
                {token.change24h.toFixed(1)}%
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
