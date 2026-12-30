'use client'

import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { TokenCard } from './token-card'
import type { TokenView } from '@/lib/token-view'

type SortMode = 'new' | 'hot' | 'top' | 'grad'

const TAB_LABELS: Record<SortMode, string> = {
  new: 'Нові',
  hot: 'Гарячі',
  top: 'Топ',
  grad: 'До градації',
}

interface TokenGridProps {
  onOpen: (id: string) => void
}

export function TokenGrid({ onOpen }: TokenGridProps) {
  const [sort, setSort] = useState<SortMode>('hot')
  const [search, setSearch] = useState('')

  const debounced = useDebounced(search, 350)

  const { data, isLoading } = useQuery<{ tokens: TokenView[] }>({
    queryKey: ['tokens', sort, debounced],
    queryFn: async () => {
      const res = await fetch(
        `/api/tokens?sort=${sort}&q=${encodeURIComponent(debounced)}`,
      )
      if (!res.ok) throw new Error('failed')
      return res.json()
    },
    refetchInterval: 15000,
  })

  const tokens = data?.tokens ?? []

  return (
    <section aria-label="Лента токенів">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={sort} onValueChange={(v) => setSort(v as SortMode)}>
          <TabsList className="bg-muted h-9">
            {(Object.keys(TAB_LABELS) as SortMode[]).map((key) => (
              <TabsTrigger
                key={key}
                value={key}
                className="text-xs px-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:font-semibold"
              >
                {TAB_LABELS[key]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative sm:w-64">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Пошук токена або тікера…"
            className="pl-9 h-9 text-sm bg-muted border-border"
            aria-label="Пошук токенів"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 rounded-xl bg-muted" />
          ))}
        </div>
      ) : tokens.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-16 text-center">
          <p className="font-semibold">Нічого не знайшли</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Спробуй інший запит або створи свій токен
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tokens.map((token) => (
            <TokenCard key={token.id} token={token} onOpen={() => onOpen(token.id)} />
          ))}
        </div>
      )}
    </section>
  )
}

function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
