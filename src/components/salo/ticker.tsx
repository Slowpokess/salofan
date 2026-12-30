'use client'

import { useQuery } from '@tanstack/react-query'
import { useLiveStore } from '@/lib/live-store'
import type { LiveTrade } from '@/lib/types'
import { formatSol } from '@/lib/format'

/** Біжучий рядок останніх угод (initial data + WebSocket) */
export function Ticker() {
  const liveTrades = useLiveStore((s) => s.trades)

  const { data } = useQuery<{ trades: LiveTrade[] }>({
    queryKey: ['trades', 'recent'],
    queryFn: async () => {
      const res = await fetch('/api/trades/recent')
      if (!res.ok) throw new Error('failed')
      return res.json()
    },
    staleTime: 10000,
  })

  const source = liveTrades.length > 0 ? liveTrades : (data?.trades ?? [])
  const items = source.slice(0, 18)

  if (items.length === 0) {
    return (
      <div className="border-b border-border bg-card/50 py-2 text-center text-xs text-muted-foreground">
        Очікуємо перші угоди…
      </div>
    )
  }

  const doubled = [...items, ...items]

  return (
    <div className="overflow-hidden border-b border-border bg-card/50 py-2">
      <div className="salo-marquee flex w-max items-center gap-6 px-4">
        {doubled.map((trade, i) => (
          <span
            key={`${trade.id}-${i}`}
            className="flex items-center gap-1.5 whitespace-nowrap text-xs"
          >
            <span
              className={`font-semibold ${trade.type === 'buy' ? 'text-primary' : 'text-destructive'}`}
            >
              {trade.type === 'buy' ? 'КУПИВ' : 'ПРОДАВ'}
            </span>
            <span className="text-muted-foreground">{trade.trader}</span>
            <span className="text-foreground/80">{formatSol(trade.solAmount)}</span>
            <span className="font-mono font-semibold text-chart-2">
              {trade.tokenSymbol}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}
