'use client'

import { Progress } from '@/components/ui/progress'
import { TokenAvatar } from './token-avatar'
import type { TokenView } from '@/lib/token-view'
import { formatUsd, timeAgo } from '@/lib/format'

interface TokenCardProps {
  token: TokenView
  onOpen: () => void
}

export function TokenCard({ token, onOpen }: TokenCardProps) {
  const up = token.change24h >= 0

  return (
    <article
      className="group flex cursor-pointer flex-col rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/40 hover:bg-card/80 hover:shadow-[0_0_24px_rgba(163,230,53,0.08)]"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      aria-label={`Токен ${token.name} (${token.symbol})`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
      }}
    >
      <div className="flex items-start gap-3">
        <TokenAvatar seed={token.avatarSeed} symbol={token.symbol} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-semibold leading-tight">{token.name}</h3>
            {token.graduated && (
              <span className="shrink-0 rounded-full bg-chart-3/15 px-2 py-0.5 text-[10px] font-bold text-chart-3">
                НА DEX
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            <span className="font-mono text-chart-2">${token.symbol}</span>
            <span className="mx-1">•</span>
            {timeAgo(token.createdAt)}
            <span className="mx-1">•</span>
            @{token.creator}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div
            className={`text-sm font-semibold tabular-nums ${up ? 'text-chart-3' : 'text-destructive'}`}
          >
            {up ? '+' : ''}
            {token.change24h.toFixed(1)}%
          </div>
          <div className="text-[10px] text-muted-foreground">24 год</div>
        </div>
      </div>

      {token.description && (
        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {token.description}
        </p>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-[10px] text-muted-foreground">Капітал.</div>
          <div className="font-semibold tabular-nums">
            {formatUsd(token.marketCapUsd)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-muted-foreground">Ціна</div>
          <div className="font-semibold tabular-nums">
            ${token.priceUsd < 0.01 ? token.priceUsd.toExponential(1) : token.priceUsd.toFixed(4)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-muted-foreground">Холдери</div>
          <div className="font-semibold tabular-nums">{token.holders}</div>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Крива → градація на DEX</span>
          <span className={token.graduated ? 'text-chart-3 font-bold' : ''}>
            {token.graduated ? 'Завершено' : `${token.progress.toFixed(0)}%`}
          </span>
        </div>
        <Progress
          value={token.graduated ? 100 : token.progress}
          className="h-1.5"
          aria-label={`Прогрес кривої ${token.progress.toFixed(0)}%`}
        />
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">
          Обіг: {token.totalVolume.toFixed(1)} SOL
        </span>
        <span
          className="rounded-lg bg-primary/15 px-3 py-1 text-xs font-bold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
          aria-hidden="true"
        >
          Торгувати
        </span>
      </div>
    </article>
  )
}
