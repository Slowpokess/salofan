'use client'

import { useQuery } from '@tanstack/react-query'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { TokenAvatar } from './token-avatar'
import type { TokenView } from '@/lib/token-view'
import { formatSol, formatUsd } from '@/lib/format'

interface LeaderboardDialogProps {
  open: boolean
  onClose: () => void
}

const MEDAL_CLASSES = [
  'bg-amber-400/20 text-amber-300',
  'bg-zinc-400/20 text-zinc-300',
  'bg-orange-700/30 text-orange-300',
]

export function LeaderboardDialog({ open, onClose }: LeaderboardDialogProps) {
  const { data, isLoading } = useQuery<{ tokens: TokenView[] }>({
    queryKey: ['tokens', 'top', ''],
    queryFn: async () => {
      const res = await fetch('/api/tokens?sort=top&limit=12')
      if (!res.ok) throw new Error('failed')
      return res.json()
    },
    enabled: open,
  })

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl bg-popover border-border">
        <DialogHeader>
          <DialogTitle className="font-display">Рейтинг токенів</DialogTitle>
          <DialogDescription>
            Топ за ринковою капіталізацією — хто сьогодні на троні
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 bg-muted" />
            ))}
          </div>
        ) : (
          <div className="salo-scroll max-h-[60vh] overflow-y-auto pr-1">
            <ul className="space-y-1">
              {(data?.tokens ?? []).map((token, idx) => (
                <li
                  key={token.id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${idx < 3 ? MEDAL_CLASSES[idx] : 'text-muted-foreground'}`}
                  >
                    {idx + 1}
                  </span>
                  <TokenAvatar
                    seed={token.avatarSeed}
                    symbol={token.symbol}
                    size={36}
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">
                      {token.name}
                      <span className="ml-1.5 font-mono text-xs text-chart-2">
                        ${token.symbol}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Обіг: {formatSol(token.totalVolume)} • Холдери:{' '}
                      {token.holders}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-semibold tabular-nums text-primary">
                      {formatUsd(token.marketCapUsd)}
                    </div>
                    <div
                      className={`text-[11px] tabular-nums ${token.change24h >= 0 ? 'text-chart-3' : 'text-destructive'}`}
                    >
                      {token.change24h >= 0 ? '+' : ''}
                      {token.change24h.toFixed(1)}%
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
