'use client'

import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { useWallet } from '@/lib/wallet'
import { TokenAvatar } from './token-avatar'
import { buy, sell } from '@/lib/curve'
import type { TokenView } from '@/lib/token-view'
import {
  formatSol,
  formatTokens,
  formatUsd,
  shortNick,
  timeAgo,
} from '@/lib/format'

interface PricePoint {
  t: string
  priceUsd: number
  mcapUsd: number
}

interface TradeRow {
  id: string
  type: string
  solAmount: number
  tokenAmount: number
  trader: string
  createdAt: string
}

interface TokenDetail {
  token: TokenView
  trades: TradeRow[]
  priceSeries: PricePoint[]
  holdings: number
  realizedSol: number
}

interface TokenDialogProps {
  tokenId: string | null
  onClose: () => void
}

export function TokenDialog({ tokenId, onClose }: TokenDialogProps) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const address = useWallet((s) => s.address)
  const connect = useWallet((s) => s.connect)

  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [solInput, setSolInput] = useState('0.5')
  const [tokenInput, setTokenInput] = useState('')
  const [busy, setBusy] = useState(false)

  const open = Boolean(tokenId)

  const { data, isLoading } = useQuery<TokenDetail>({
    queryKey: ['token', tokenId, address],
    queryFn: async () => {
      const url = `/api/tokens/${tokenId}${address ? `?trader=${encodeURIComponent(address)}` : ''}`
      const res = await fetch(url)
      if (!res.ok) throw new Error('failed')
      return res.json()
    },
    enabled: open && Boolean(tokenId),
    refetchInterval: 12000,
  })

  const token = data?.token

  // Оцінка результату угоди на поточному стані кривої (клієнтська математика)
  const estimate = useMemo(() => {
    if (!token) return null
    if (side === 'buy') {
      const solIn = Number(solInput.replace(',', '.'))
      if (!Number.isFinite(solIn) || solIn <= 0) return null
      const result = buy(
        {
          virtualSol: token.virtualSol,
          virtualTokens: token.virtualTokens,
          realSol: token.realSol,
        },
        solIn,
      )
      return { tokens: result.tokensOut, sol: solIn, price: result.price }
    }
    const tokensIn = Number(tokenInput.replace(',', '.'))
    if (!Number.isFinite(tokensIn) || tokensIn <= 0) return null
    const result = sell(
      {
        virtualSol: token.virtualSol,
        virtualTokens: token.virtualTokens,
        realSol: token.realSol,
      },
      tokensIn,
    )
    return { tokens: tokensIn, sol: result.solOut, price: result.price }
  }, [token, side, solInput, tokenInput])

  async function submitTrade() {
    if (!tokenId || !address || busy) return
    setBusy(true)
    try {
      const body =
        side === 'buy'
          ? { type: 'buy', solAmount: Number(solInput.replace(',', '.')), trader: address }
          : { type: 'sell', tokenAmount: Number(tokenInput.replace(',', '.')), trader: address }
      const res = await fetch(`/api/tokens/${tokenId}/trade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) {
        toast({
          title: 'Угода не пройшла',
          description: json.error ?? 'Спробуй ще раз',
          variant: 'destructive',
        })
        return
      }
      toast({
        title: side === 'buy' ? 'Куплено!' : 'Продано!',
        description:
          side === 'buy'
            ? `Отримано ${formatTokens(Number(body.solAmount) && estimate ? estimate.tokens : 0)} ${token?.symbol ?? ''}`
            : `Отримано ${formatSol(Number(body.tokenAmount) && estimate ? estimate.sol : 0)}`,
      })
      setTokenInput('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['token', tokenId] }),
        queryClient.invalidateQueries({ queryKey: ['tokens'] }),
        queryClient.invalidateQueries({ queryKey: ['stats'] }),
      ])
    } catch {
      toast({
        title: 'Помилка мережі',
        description: 'Перевір з’єднання і спробуй ще раз',
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto salo-scroll bg-popover border-border">
        <DialogHeader className="sr-only">
          <DialogTitle>Токен {token?.name ?? ''}</DialogTitle>
          <DialogDescription>Деталі й торгівля токеном</DialogDescription>
        </DialogHeader>

        {isLoading || !token ? (
          <div className="space-y-4 py-4">
            <Skeleton className="h-16 w-2/3 bg-muted" />
            <Skeleton className="h-64 w-full bg-muted" />
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
            {/* Ліва частина: графік + статистика */}
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <TokenAvatar
                  seed={token.avatarSeed}
                  symbol={token.symbol}
                  size={56}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-bold">
                      {token.name}
                    </h2>
                    <span className="font-mono text-sm font-semibold text-chart-2">
                      ${token.symbol}
                    </span>
                    {token.graduated && (
                      <span className="rounded-full bg-chart-3/15 px-2 py-0.5 text-[10px] font-bold text-chart-3">
                        НА DEX
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    @{token.creator} • створено {timeAgo(token.createdAt)}
                  </p>
                </div>
              </div>

              {token.description && (
                <p className="mt-3 rounded-lg border border-border bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                  {token.description}
                </p>
              )}

              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                <StatCell label="Капіталізація" value={formatUsd(token.marketCapUsd)} />
                <StatCell
                  label="Ціна"
                  value={
                    token.priceUsd < 0.01
                      ? token.priceUsd.toExponential(1)
                      : `$${token.priceUsd.toFixed(4)}`
                  }
                />
                <StatCell label="Холдери" value={String(token.holders)} />
                <StatCell label="Обіг" value={formatSol(token.totalVolume)} />
              </div>

              <div className="mt-4">
                <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                  <span>Прогрес кривої → градація на DEX при 85 SOL</span>
                  <span
                    className={token.graduated ? 'font-bold text-chart-3' : 'font-semibold'}
                  >
                    {token.graduated ? 'Завершено' : `${token.progress.toFixed(1)}%`}
                  </span>
                </div>
                <Progress
                  value={token.graduated ? 100 : token.progress}
                  className="h-2"
                />
              </div>

              <div className="mt-4 h-56 w-full rounded-xl border border-border bg-card p-2">
                <PriceChart series={data.priceSeries} />
              </div>

              <div className="mt-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Останні угоди
                </h3>
                <div className="salo-scroll max-h-44 overflow-y-auto rounded-xl border border-border">
                  <ul className="divide-y divide-border">
                    {data.trades.map((trade) => (
                      <li
                        key={trade.id}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs"
                      >
                        <span
                          className={`w-14 shrink-0 font-bold ${trade.type === 'buy' ? 'text-primary' : 'text-destructive'}`}
                        >
                          {trade.type === 'buy' ? 'КУПИВ' : 'ПРОДАВ'}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {shortNick(trade.trader)}
                        </span>
                        <span className="shrink-0 tabular-nums text-foreground/85">
                          {formatSol(trade.solAmount)}
                        </span>
                        <span className="shrink-0 text-muted-foreground">
                          {timeAgo(trade.createdAt)}
                        </span>
                      </li>
                    ))}
                    {data.trades.length === 0 && (
                      <li className="px-3 py-6 text-center text-xs text-muted-foreground">
                        Ще жодної угоди — будь першим
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </div>

            {/* Права частина: панель торгівлі */}
            <div className="lg:border-l lg:border-border lg:pl-5">
              {token.graduated ? (
                <div className="rounded-xl border border-chart-3/30 bg-chart-3/10 p-4 text-sm">
                  <p className="font-bold text-chart-3">Токен завершив криву</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Він набрав 85 SOL і мігрував на DEX. Торгівля йде в
                    пулі ліквідності.
                  </p>
                </div>
              ) : !address ? (
                <div className="rounded-xl border border-border bg-card p-4 text-center">
                  <p className="text-sm font-semibold">Підключи гаманець</p>
                  <p className="mt-1 mb-3 text-xs text-muted-foreground">
                    Для торгівлі потрібен демо-гаманець
                  </p>
                  <Button onClick={connect} className="w-full font-semibold">
                    Підключити
                  </Button>
                </div>
              ) : (
                <div>
                  <Tabs value={side} onValueChange={(v) => setSide(v as 'buy' | 'sell')}>
                    <TabsList className="grid w-full grid-cols-2 bg-muted">
                      <TabsTrigger
                        value="buy"
                        className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:font-bold"
                      >
                        Купити
                      </TabsTrigger>
                      <TabsTrigger
                        value="sell"
                        className="data-[state=active]:bg-destructive data-[state=active]:text-white data-[state=active]:font-bold"
                      >
                        Продати
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="buy" className="mt-3 space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {[0.1, 0.5, 1, 5].map((v) => (
                          <button
                            key={v}
                            onClick={() => setSolInput(String(v))}
                            className="rounded-lg border border-border bg-muted px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary/50 hover:text-primary"
                          >
                            {v} SOL
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <Input
                          value={solInput}
                          onChange={(e) => setSolInput(e.target.value)}
                          inputMode="decimal"
                          className="pr-12 bg-muted border-border"
                          aria-label="Сума у SOL"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                          SOL
                        </span>
                      </div>
                      {estimate && (
                        <p className="text-xs text-muted-foreground">
                          Отримаєш ≈{' '}
                          <span className="font-semibold text-primary">
                            {formatTokens(estimate.tokens)} {token.symbol}
                          </span>
                        </p>
                      )}
                      <Button
                        onClick={submitTrade}
                        disabled={busy || !estimate}
                        className="w-full h-11 font-bold text-base"
                      >
                        {busy ? 'Обробка…' : 'Купити'}
                      </Button>
                    </TabsContent>

                    <TabsContent value="sell" className="mt-3 space-y-3">
                      <div className="rounded-lg border border-border bg-muted px-3 py-2 text-xs">
                        Баланс:{' '}
                        <span className="font-semibold text-primary">
                          {formatTokens(data?.holdings ?? 0)} {token.symbol}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            onClick={() =>
                              setTokenInput(
                                String(
                                  ((data?.holdings ?? 0) * pct) / 100,
                                ),
                              )
                            }
                            className="rounded-lg border border-border bg-muted px-2.5 py-1 text-xs font-medium transition-colors hover:border-destructive/50 hover:text-destructive"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <Input
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        inputMode="decimal"
                        placeholder="Кількість токенів"
                        className="bg-muted border-border"
                        aria-label="Кількість токенів для продажу"
                      />
                      {estimate && (
                        <p className="text-xs text-muted-foreground">
                          Отримаєш ≈{' '}
                          <span className="font-semibold text-primary">
                            {formatSol(estimate.sol)}
                          </span>
                        </p>
                      )}
                      <Button
                        onClick={submitTrade}
                        disabled={busy || !estimate || (data?.holdings ?? 0) <= 0}
                        variant="destructive"
                        className="w-full h-11 font-bold text-base"
                      >
                        {busy ? 'Обробка…' : 'Продати'}
                      </Button>
                    </TabsContent>
                  </Tabs>
                  <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
                    Комісія платформи 1%. Демо-режим: SOL віртуальні,
                    реальних транзакцій немає.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card py-2">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value}</div>
    </div>
  )
}

function PriceChart({ series }: { series: PricePoint[] }) {
  const points = series.map((p) => ({
    t: new Date(p.t).getTime(),
    mcap: p.mcapUsd,
  }))
  if (points.length < 2) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Недостатньо даних для графіка — потрібні щонайменше 2 угоди
      </div>
    )
  }
  return <McapChart points={points} />
}

function McapChart({
  points,
}: {
  points: { t: number; mcap: number }[]
}) {
  const fmtTime = (t: number) =>
    new Date(t).toLocaleTimeString('uk-UA', {
      hour: '2-digit',
      minute: '2-digit',
    })
  const fmtUsd = (v: number) =>
    v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v.toFixed(0)}`

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <defs>
          <linearGradient id="mcapFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a3e635" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#a3e635" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={['dataMin', 'dataMax']}
          tickFormatter={fmtTime}
          tick={{ fill: '#96a381', fontSize: 10 }}
          tickLine={false}
          axisLine={{ stroke: '#252f1a' }}
          minTickGap={48}
        />
        <YAxis
          dataKey="mcap"
          tickFormatter={fmtUsd}
          tick={{ fill: '#96a381', fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          width={56}
        />
        <Tooltip
          contentStyle={{
            background: '#151b10',
            border: '1px solid #252f1a',
            borderRadius: 10,
            fontSize: 12,
          }}
          labelStyle={{ color: '#96a381' }}
          formatter={(value: number | string) => [
            formatUsd(Number(value)),
            'Капіталізація',
          ]}
          labelFormatter={(label) => fmtTime(Number(label))}
        />
        <Area
          type="monotone"
          dataKey="mcap"
          stroke="#a3e635"
          strokeWidth={2}
          fill="url(#mcapFill)"
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
