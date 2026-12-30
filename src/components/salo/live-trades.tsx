'use client'

import { useLiveStore } from '@/lib/live-store'
import { TokenAvatar } from './token-avatar'
import { formatSol, shortNick } from '@/lib/format'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface LiveTradesProps {
  onOpenToken: (id: string) => void
}

export function LiveTrades({ onOpenToken }: LiveTradesProps) {
  const trades = useLiveStore((s) => s.trades)
  const connected = useLiveStore((s) => s.connected)

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="flex items-center justify-between text-sm">
          <span>Live-угоди</span>
          <span className="flex items-center gap-1.5 text-[11px] font-normal text-muted-foreground">
            <span
              className={`salo-pulse h-2 w-2 rounded-full ${connected ? 'bg-primary' : 'bg-destructive'}`}
            />
            {connected ? 'підключено' : 'перепідключення…'}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-2 pb-2">
        {trades.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
            Стрічка порожня — зачекай кілька секунд
          </p>
        ) : (
          <div className="salo-scroll max-h-96 overflow-y-auto pr-1">
            <ul className="space-y-0.5">
              {trades.map((trade) => (
                <li key={trade.id}>
                  <button
                    onClick={() => onOpenToken(trade.tokenId)}
                    className="salo-flash flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent"
                    title={`Відкрити ${trade.tokenSymbol}`}
                  >
                    <TokenAvatar
                      seed={trade.avatarSeed}
                      symbol={trade.tokenSymbol}
                      size={26}
                      className="shrink-0"
                    />
                    <span className="min-w-0 flex-1 truncate text-xs">
                      <span className="text-muted-foreground">
                        {shortNick(trade.trader)}
                      </span>
                      <span
                        className={`mx-1 font-bold ${trade.type === 'buy' ? 'text-primary' : 'text-destructive'}`}
                      >
                        {trade.type === 'buy' ? 'купив' : 'продав'}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-foreground/85">
                      {formatSol(trade.solAmount)}
                    </span>
                    <span className="shrink-0 font-mono text-xs font-semibold text-chart-2">
                      {trade.tokenSymbol}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
