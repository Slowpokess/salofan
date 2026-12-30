'use client'

import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import type { PlatformStats } from '@/lib/types'
import { formatSol } from '@/lib/format'

interface HeroProps {
  onCreate: () => void
  onFaq: () => void
}

export function Hero({ onCreate, onFaq }: HeroProps) {
  const { data: stats } = useQuery<PlatformStats>({
    queryKey: ['stats'],
    queryFn: async () => {
      const res = await fetch('/api/stats')
      if (!res.ok) throw new Error('failed')
      return res.json()
    },
    refetchInterval: 15000,
  })

  const items = [
    { label: 'Токенів на платформі', value: String(stats?.totalTokens ?? '—') },
    { label: 'Обіг за 24 години', value: stats ? formatSol(stats.volume24h) : '—' },
    { label: 'Угод за 24 години', value: stats ? String(stats.trades24h) : '—' },
    { label: 'Пройшли градацію', value: stats ? String(stats.graduated) : '—' },
  ]

  return (
    <section className="salo-glow border-b border-border">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14 text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          <span className="h-1.5 w-1.5 rounded-full bg-primary salo-pulse" />
          Зроблено українськими розробниками — для наших людей
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-bold leading-tight tracking-tight">
          КАЧАЙ УКРАЇНСЬКІ
          <br />
          <span className="text-primary">МЕМКОЇНИ</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base text-muted-foreground">
          Створюй свій токен за 30 секунд. Крива ціни, чесна ліквідність,
          нуль коду. Салo, борщ і тризуб — тепер у блокчейні.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={onCreate} className="font-bold text-base h-12 px-6">
            Створити токен
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={onFaq}
            className="h-12 px-6 border-border"
          >
            Як це працює
          </Button>
        </div>

        <div className="mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
          {items.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-border bg-card/80 px-3 py-3"
            >
              <div className="font-display text-lg sm:text-xl font-bold text-primary">
                {item.value}
              </div>
              <div className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
