'use client'

import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react'
import { ConnectionProvider, WalletProvider, useConnection, useWallet } from '@solana/wallet-adapter-react'
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PublicKey, type Transaction, type VersionedTransaction } from '@solana/web3.js'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Progress } from '@/components/ui/progress'
import { cluster, formatUnits, protocol, rpcUrl, type Launch } from '@/lib/chain-config'
import { readLaunch } from '@/lib/launch-state'
import { jsonResponse, prepareLaunch, prepareTrade, sendTransactions } from '@/lib/launch-transactions'
import { TokenAvatar } from './token-avatar'
import { useToast } from '@/hooks/use-toast'

const errorMessage = (err: unknown) => err instanceof Error ? err.message : 'Сталася помилка'
type WalletTransaction = Transaction | VersionedTransaction
type MarketCandle = {
  intervalStart: string
  open: number
  high: number
  low: number
  close: number
  volumeSol: number
  tradeCount: number
}
type MarketTrade = {
  signature: string
  type: 'buy' | 'sell'
  trader: string
  solAmount: number
  tokenAmount: number
  priceSol: number
  blockTime: string
}
type MarketStats = {
  lastPrice: number
  firstPrice24h: number
  volume24h: number
  buyVolume24h: number
  sellVolume24h: number
  trades24h: number
}
type PhantomProvider = {
  isPhantom?: boolean
  network?: string
  signTransaction<T extends WalletTransaction>(transaction: T): Promise<T>
}
declare global {
  interface Window {
    phantom?: { solana?: PhantomProvider }
  }
}
async function signWithPhantom(transaction: WalletTransaction, fallback: ((transaction: WalletTransaction) => Promise<WalletTransaction>) | undefined) {
  const phantom = window.phantom?.solana
  if (phantom?.isPhantom) return phantom.signTransaction(transaction)
  if (!fallback) throw new Error('Гаманець не підтримує підпис транзакцій')
  return fallback(transaction)
}
const explorer = (kind: 'tx' | 'address', id: string) =>
  'https://explorer.solana.com/' + kind + '/' + id + (cluster === 'devnet' ? '?cluster=devnet' : '')

export function ChainApp({ initialMint }: { initialMint: string }) {
  const wallets = useMemo(() => [], [])
  return (
    <ConnectionProvider endpoint={rpcUrl}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider><Launchpad initialMint={initialMint} /></WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  )
}

const subscribeToHydration = () => () => {}
function ConnectWallet() {
  const { wallets, connected } = useWallet()
  const mounted = useSyncExternalStore(subscribeToHydration, () => true, () => false)
  const [showHelp, setShowHelp] = useState(false)
  const [network, setNetwork] = useState<string | null>(null)
  useEffect(() => {
    if (!connected) return
    const update = () => setNetwork(window.phantom?.solana?.network ?? null)
    const initial = window.setTimeout(update, 0)
    const timer = window.setInterval(update, 2000)
    return () => { window.clearTimeout(initial); window.clearInterval(timer) }
  }, [connected])
  if (mounted && wallets.length) return <div className="flex flex-col items-end gap-1"><WalletMultiButton />{network && network !== cluster && <p className="max-w-52 text-right text-xs text-destructive">Phantom підключений до {network}. Перемкни гаманець на {cluster}.</p>}</div>
  return (
    <div className="max-w-sm space-y-2">
      <Button type="button" disabled={!mounted} onClick={() => setShowHelp(!showHelp)} aria-expanded={showHelp}>
        Підключити гаманець
      </Button>
      {showHelp && <p role="status" className="text-sm">
        Сторінка не бачить Solana-гаманця. Відкрий розширення у цьому профілі браузера,
        дозволь доступ до сайту й онови сторінку. Якщо гаманця ще немає,{' '}
        <a className="underline" href="https://phantom.com/download" target="_blank" rel="noreferrer">встанови Phantom</a>.
      </p>}
    </div>
  )
}

function Launchpad({ initialMint }: { initialMint: string }) {
  const [creating, setCreating] = useState(false)
  const [selectedMint, setSelectedMint] = useState(initialMint)
  const [lookupMint, setLookupMint] = useState(initialMint)
  const [pendingMint, setPendingMint] = useState('')
  const [error, setError] = useState('')
  const client = useQueryClient()
  const { data = [], isPending, isError, refetch: refetchLaunches } = useQuery({
    queryKey: ['launches'],
    queryFn: async () => jsonResponse<Launch[]>(await fetch('/api/launches')),
    refetchInterval: 15000,
  })
  function selectMint(mint: string) {
    const url = new URL(window.location.href)
    if (mint) url.searchParams.set('mint', mint)
    else url.searchParams.delete('mint')
    window.history.replaceState(null, '', url)
    setSelectedMint(mint)
  }

  const selectedLaunch = useQuery({
    queryKey: ['launches', selectedMint],
    enabled: !!selectedMint,
    initialData: data.find((launch) => launch.mint === selectedMint),
    queryFn: async () => jsonResponse<Launch>(await fetch('/api/launches?mint=' + encodeURIComponent(selectedMint))),
  })

  async function publish(mint: string) {
    await jsonResponse(await fetch('/api/launches/' + mint, { method: 'POST' }))
    setPendingMint('')
    await client.invalidateQueries({ queryKey: ['launches'] })
    selectMint(mint)
  }
  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <a href="/" className="flex items-center gap-2 font-display text-lg font-bold">
            <img src="/salo-logo.svg" alt="" className="h-8 w-8" /> САЛО.FUN
          </a>
          <ConnectWallet />
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{cluster === 'devnet' ? 'Solana Devnet · тестові SOL' : 'Solana Mainnet'}</p>
            <h1 className="font-display text-4xl font-bold">Токени Салофану</h1>
          </div>
          <Button onClick={() => setCreating(true)}>Створити токен</Button>
        </div>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
          event.preventDefault()
          setError('')
          void publish(pendingMint.trim()).catch((err) => setError(errorMessage(err)))
        }}>
          <Input aria-label="Адреса створеного токена" className="max-w-md" placeholder="Адреса токена для відновлення публікації" value={pendingMint} onChange={(event) => setPendingMint(event.target.value)} />
          <Button variant="outline" disabled={!pendingMint.trim()}>Відновити публікацію</Button>
        </form>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
          event.preventDefault()
          selectMint(lookupMint.trim())
        }}>
          <Input className="max-w-md" aria-label="Пошук за адресою токена" placeholder="Пошук за адресою токена" value={lookupMint} onChange={(event) => setLookupMint(event.target.value)} />
          <Button variant="outline" disabled={!lookupMint.trim()}>Відкрити токен</Button>
        </form>
        {selectedLaunch.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-destructive"><span>{errorMessage(selectedLaunch.error)}</span><Button type="button" size="sm" variant="outline" onClick={() => void selectedLaunch.refetch()}>Повторити</Button></div>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {isPending && <p>Завантажуємо каталог…</p>}
        {isError && <div role="alert" className="flex flex-wrap items-center gap-2"><span>Каталог тимчасово недоступний.</span><Button type="button" size="sm" variant="outline" onClick={() => void refetchLaunches()}>Повторити</Button></div>}
        {!isPending && !isError && data.length === 0 && <p>Поки що немає випущених токенів.</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((launch) => (
            <button type="button" key={launch.mint} onClick={() => selectMint(launch.mint)}
              className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-4 text-left hover:border-primary">
              <TokenImage launch={launch} />
              <span className="min-w-0"><strong className="block truncate">{launch.name}</strong><span className="text-muted-foreground">{launch.symbol} · Торгувати</span></span>
            </button>
          ))}
        </div>
      </main>
      {creating && <CreateLaunch onClose={() => setCreating(false)} onCreated={selectMint} publish={publish} remember={setPendingMint} />}
      {selectedLaunch.data && !creating && <TradeLaunch key={selectedLaunch.data.mint} launch={selectedLaunch.data} onClose={() => selectMint('')} />}
    </>
  )
}

function TokenImage({ launch }: { launch: Launch }) {
  const [failed, setFailed] = useState(false)
  return launch.image && !failed ?
    <img src={launch.image} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-lg object-cover" onError={() => setFailed(true)} /> :
    <TokenAvatar seed={launch.mint} symbol={launch.symbol} size={40} />
}

function CreateLaunch({ onClose, onCreated, publish, remember }: {
  onClose: () => void; onCreated: (mint: string) => void; publish: (mint: string) => Promise<void>; remember: (mint: string) => void
}) {
  const { connection } = useConnection()
  const wallet = useWallet()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [signature, setSignature] = useState('')
  const [error, setError] = useState('')
  const { toast } = useToast()
  async function launch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !wallet.publicKey) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setSignature('')
    try {
      setStatus('Готуємо випуск…')
      const prepared = await prepareLaunch(connection, wallet.publicKey, {
        name: String(form.get('name')).trim(), symbol: String(form.get('symbol')).trim().toUpperCase(),
        description: String(form.get('description')).trim(),
        image: String(form.get('image')).trim() || null,
      })
      remember(prepared.mint)
      setStatus('Підпиши випуск у гаманці')
      await sendTransactions(connection, (transaction) => signWithPhantom(transaction, wallet.signTransaction), prepared, (sig) => {
        setSignature(sig)
        setStatus('Очікуємо підтвердження Solana…')
      })
      await publish(prepared.mint)
      onCreated(prepared.mint)
      toast({ title: 'Токен створено', description: 'Публікацію підтверджено в каталозі.' })
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      toast({ title: 'Не вдалося створити токен', description: errorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
      setStatus('')
    }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!busy && !open) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Створити токен</DialogTitle>
          <DialogDescription>Випуск у Solana через {protocol === 'pump' ? 'Pump' : 'Raydium LaunchLab'}. Гаманець покаже транзакцію перед підписом.</DialogDescription></DialogHeader>
        <form className="space-y-3" onSubmit={launch}>
          <Label htmlFor="launch-name">Назва</Label><Input id="launch-name" name="name" required minLength={2} maxLength={32} />
          <Label htmlFor="launch-symbol">Тикер</Label><Input id="launch-symbol" name="symbol" required minLength={2} maxLength={10} pattern="[a-zA-Z0-9]{2,10}" />
          <Label htmlFor="launch-description">Опис</Label><Textarea id="launch-description" name="description" maxLength={500} />
          <Label htmlFor="launch-image">HTTPS-посилання на картинку</Label><Input id="launch-image" name="image" type="url" maxLength={500} />
          {wallet.connected ? <Button disabled={busy}>Підписати випуск</Button> : <ConnectWallet />}
        </form>
        <TransactionFeedback status={status} signature={signature} error={error} />
      </DialogContent>
    </Dialog>
  )
}

function TradeLaunch({ launch, onClose }: { launch: Launch; onClose: () => void }) {
  const { connection } = useConnection()
  const wallet = useWallet()
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [amount, setAmount] = useState('')
  const [quote, setQuote] = useState<(Awaited<ReturnType<typeof prepareTrade>> & { owner: string; expires: number }) | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [signature, setSignature] = useState('')
  const [error, setError] = useState('')
  const [interval, setInterval] = useState('5m')
  const [slippage, setSlippage] = useState(100)
  const { toast } = useToast()
  const mint = useMemo(() => new PublicKey(launch.mint), [launch.mint])
  const state = useQuery({
    queryKey: ['curve', launch.mint],
    queryFn: () => readLaunch(connection, mint),
    refetchInterval: 8000,
  })
  const balances = useQuery({
    queryKey: ['balance', launch.mint, wallet.publicKey?.toBase58()],
    enabled: !!wallet.publicKey,
    queryFn: async () => {
      const [sol, tokens] = await Promise.all([
        connection.getBalance(wallet.publicKey!, 'confirmed'),
        connection.getParsedTokenAccountsByOwner(wallet.publicKey!, { mint }, 'confirmed'),
      ])
      const token = tokens.value.reduce((total, account) =>
        total + BigInt(account.account.data.parsed.info.tokenAmount.amount), BigInt(0))
      return { sol: String(sol), token: token.toString() }
    },
    refetchInterval: 12000,
  })
  const market = useQuery({
    queryKey: ['market', launch.mint, interval],
    queryFn: async () => jsonResponse<{ pool: string | null; candles: MarketCandle[]; trades: MarketTrade[]; stats: MarketStats; stale?: boolean; warning?: string }>(await fetch('/api/chain/' + launch.mint + '/market?interval=' + interval)),
    refetchInterval: 15000,
  })
  const pool = state.data?.pool
  const owner = wallet.publicKey?.toBase58()
  const currentQuote = quote?.owner === owner ? quote : null
  const raisedSol = pool ? Number(pool.realB.toString()) / 1e9 : 0
  const targetSol = pool ? Number(pool.totalFundRaisingB.toString()) / 1e9 : 0
  const curveProgress = pool && 'curveProgress' in pool ? pool.curveProgress : targetSol > 0 ? Math.min(100, raisedSol / targetSol * 100) : 0
  const dexUnavailable = pool?.status === 2 && protocol === 'raydium' && cluster !== 'mainnet-beta'
  const priceSol = pool && Number(pool.virtualA.toString()) > 0
    ? Number(pool.virtualB.toString()) / 1e9 / (Number(pool.virtualA.toString()) / 10 ** pool.mintDecimalsA)
    : 0

  async function trade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !wallet.publicKey) return
    setBusy(true)
    setError('')
    setSignature('')
    try {
      if (!currentQuote || Date.now() >= currentQuote.expires) {
        setQuote(null)
        setStatus('Отримуємо котирування…')
        const prepared = await prepareTrade(connection, wallet.publicKey, launch.mint, side, amount, slippage)
        setQuote({ ...prepared, owner: wallet.publicKey.toBase58(), expires: Date.now() + 20000 })
        return
      }
      setQuote(null)
      setStatus('Підпиши угоду в гаманці')
      await sendTransactions(connection, (transaction) => signWithPhantom(transaction, wallet.signTransaction), await currentQuote.build(), (sig) => {
        setSignature(sig)
        setStatus('Очікуємо підтвердження Solana…')
      })
      setStatus('Угоду підтверджено')
      toast({ title: side === 'buy' ? 'Купівлю підтверджено' : 'Продаж підтверджено', description: 'Транзакція записана в Solana.' })
      void Promise.all([state.refetch(), balances.refetch(), market.refetch()])
    } catch (err) {
      setStatus('')
      setError(errorMessage(err))
      toast({ title: 'Угода не виконана', description: errorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!busy && !open) onClose() }}>
      <DialogContent className="w-[calc(100%-1rem)] max-h-[90vh] overflow-y-auto sm:w-full sm:max-w-2xl">
        <DialogHeader><DialogTitle>{launch.name} · {launch.symbol}</DialogTitle><DialogDescription>{launch.description || 'Торгівля за SOL'}</DialogDescription></DialogHeader>
        <a className="break-all text-xs text-primary" href={explorer('address', launch.mint)} target="_blank" rel="noreferrer">{launch.mint}</a>
        {state.isError && <p role="alert">Дані кривої тимчасово недоступні.</p>}
        {pool?.status === 1 && <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Пул переходить на {protocol === 'pump' ? 'PumpSwap' : 'Raydium'}. Торгівля тимчасово призупинена до завершення міграції.</p>}
        {dexUnavailable && <p role="status" className="rounded-lg border border-border/70 bg-muted/30 p-3 text-sm">Криву вже мігровано на Raydium. DEX-маршрутизатор для Devnet буде підключено окремим адаптером; bonding curve більше не приймає угоди.</p>}
        {pool && <section className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4" aria-label="Стан bonding curve">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">{pool.status === 0 ? 'Bonding curve' : pool.status === 2 ? (protocol === 'pump' ? 'PumpSwap' : 'Raydium DEX') : 'Міграція'}</span>
            <span className="text-muted-foreground">{pool.status === 0 ? curveProgress.toFixed(1) + '% до міграції' : 'статус пулу оновлюється'}</span>
          </div>
          <Progress value={pool.status === 0 ? curveProgress : 100} />
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><span className="block text-muted-foreground">Резерв</span><strong>{formatUnits(pool.realB.toString(), 9)} SOL</strong></div>
            <div><span className="block text-muted-foreground">Ціль</span><strong>{protocol === 'pump' ? 'auto graduation' : formatUnits(pool.totalFundRaisingB.toString(), 9) + ' SOL'}</strong></div>
            <div><span className="block text-muted-foreground">Ціна</span><strong>{priceSol.toFixed(10)} SOL</strong></div>
            <div><span className="block text-muted-foreground">Slippage</span><strong>1%</strong></div>
          </div>
        </section>}
        {balances.data && pool && <p className="text-sm text-muted-foreground">
          Баланс {formatUnits(balances.data.sol, 9)} SOL · {formatUnits(balances.data.token, pool.mintDecimalsA)} {launch.symbol}
        </p>}
        {market.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>Дані термінала тимчасово недоступні.</span><Button type="button" size="sm" variant="outline" onClick={() => void market.refetch()}>Повторити</Button></div>}
        {market.data?.warning && <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs">{market.data.warning}</p>}
        <MarketTerminal candles={market.data?.candles ?? []} trades={market.data?.trades ?? []} stats={market.data?.stats} symbol={launch.symbol} interval={interval} onIntervalChange={setInterval} loading={market.isPending || market.isFetching} />
        <form onSubmit={trade} className="space-y-3">
          <div className="flex gap-2">
            <Button type="button" disabled={busy} variant={side === 'buy' ? 'default' : 'outline'} onClick={() => { setSide('buy'); setAmount(''); setQuote(null) }}>Купити</Button>
            <Button type="button" disabled={busy} variant={side === 'sell' ? 'default' : 'outline'} onClick={() => { setSide('sell'); setAmount(''); setQuote(null) }}>Продати</Button>
          </div>
          <div className="flex items-center justify-between gap-2"><Label htmlFor="trade-amount">Сума в {side === 'buy' ? 'SOL' : launch.symbol}</Label>{balances.data && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setAmount(formatUnits(side === 'buy' ? Math.max(0, Number(balances.data!.sol) - 5000000).toString() : balances.data!.token, side === 'buy' ? 9 : pool?.mintDecimalsA ?? 6))}>MAX</Button>}</div>
          <Input id="trade-amount" inputMode="decimal" required disabled={busy} value={amount} onChange={(event) => { setAmount(event.target.value); setQuote(null) }} />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>Slippage</span>{[50, 100, 200].map((value) => <button key={value} type="button" className={`rounded border px-2 py-1 ${slippage === value ? 'border-primary text-primary' : 'border-border'}`} onClick={() => { setSlippage(value); setQuote(null) }}>{value / 100}%</button>)}<span>Комісія мережі сплачується окремо</span></div>
          {currentQuote && <p>Мінімум до отримання {formatUnits(currentQuote.minimum, currentQuote.outputDecimals)} {side === 'buy' ? launch.symbol : 'SOL'} · {currentQuote.venue} · slippage {slippage / 100}%</p>}
          {wallet.connected ? <Button disabled={busy || !pool || dexUnavailable || (pool.status !== 0 && pool.status !== 2)}>
            {currentQuote ? 'Підтвердити в гаманці' : 'Отримати котирування'}
          </Button> : <ConnectWallet />}
        </form>
        <TransactionFeedback status={currentQuote && !busy ? '' : status} signature={signature} error={error} />
      </DialogContent>
    </Dialog>
  )
}

function MarketTerminal({ candles, trades, stats, symbol, interval, onIntervalChange, loading }: { candles: MarketCandle[]; trades: MarketTrade[]; stats?: MarketStats; symbol: string; interval: string; onIntervalChange: (value: string) => void; loading: boolean }) {
  const visible = candles.slice(-48)
  const prices = visible.flatMap((candle) => [candle.low, candle.high]).filter((value) => value > 0)
  const min = prices.length ? Math.min(...prices) : 0
  const max = prices.length ? Math.max(...prices) : 1
  const range = max - min || max * 0.1 || 1
  const chartHeight = 190
  const maxVolume = Math.max(...visible.map((candle) => candle.volumeSol), 0)
  const candleWidth = visible.length ? 100 / visible.length : 100
  const y = (price: number) => chartHeight - ((price - min) / range) * (chartHeight - 16) - 8

  return (
    <section className="space-y-3 rounded-xl border border-border/70 bg-muted/10 p-4" aria-label="Торговий термінал">
          <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-medium">Торговий термінал</h3>
          <p className="text-xs text-muted-foreground">{symbol}/SOL · реальні угоди Devnet</p>
        </div>
        <div className="flex items-center gap-1">
          {['1m', '5m', '15m', '1h', '4h', '1d'].map((value) => <button key={value} type="button" aria-pressed={interval === value} className={`rounded px-2 py-1 text-xs ${interval === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`} onClick={() => onIntervalChange(value)}>{value}</button>)}
        </div>
      </div>
      {loading && <p className="text-xs text-muted-foreground">Оновлення даних…</p>}
      {stats && <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
        <div><span className="block text-muted-foreground">Ціна</span><strong>{stats.lastPrice ? stats.lastPrice.toExponential(4) : '—'} SOL</strong></div>
        <div><span className="block text-muted-foreground">Обʼєм 24г</span><strong>{stats.volume24h.toFixed(5)} SOL</strong></div>
        <div><span className="block text-muted-foreground">Купівлі</span><strong className="text-lime-400">{stats.buyVolume24h.toFixed(5)} SOL</strong></div>
        <div><span className="block text-muted-foreground">Продажі</span><strong className="text-rose-400">{stats.sellVolume24h.toFixed(5)} SOL</strong></div>
        <div><span className="block text-muted-foreground">Угоди 24г</span><strong>{stats.trades24h}</strong></div>
      </div>}
      {visible.length ? <>
        <div className="overflow-hidden rounded-lg border border-border/60 bg-background/40 p-2">
          <svg viewBox="0 0 100 240" className="h-60 w-full" role="img" aria-label="Графік ціни токена">
            <line x1="0" x2="100" y1={y(max)} y2={y(max)} stroke="currentColor" opacity=".12" />
            <line x1="0" x2="100" y1={y(min)} y2={y(min)} stroke="currentColor" opacity=".12" />
            <text x="99" y={y(max) + 4} textAnchor="end" fontSize="3" fill="currentColor" opacity=".6">{max.toExponential(2)}</text>
            <text x="99" y={y(min) - 2} textAnchor="end" fontSize="3" fill="currentColor" opacity=".6">{min.toExponential(2)}</text>
            {visible.map((candle, index) => {
              const center = index * candleWidth + candleWidth / 2
              const bodyTop = Math.min(y(candle.open), y(candle.close))
              const bodyHeight = Math.max(1.5, Math.abs(y(candle.open) - y(candle.close)))
              const bullish = candle.close >= candle.open
              const volumeHeight = maxVolume > 0 ? candle.volumeSol / maxVolume * 32 : 0
              return <g key={candle.intervalStart}>
                <title>{new Date(candle.intervalStart).toLocaleString()} · O {candle.open} · H {candle.high} · L {candle.low} · C {candle.close} · Обʼєм {candle.volumeSol} SOL</title>
                <line x1={center} x2={center} y1={y(candle.high)} y2={y(candle.low)} stroke={bullish ? '#a3e635' : '#fb7185'} strokeWidth="0.7" />
                <rect x={center - Math.max(0.7, candleWidth * .28)} y={bodyTop} width={Math.max(1.4, candleWidth * .56)} height={bodyHeight} rx="0.5" fill={bullish ? '#a3e635' : '#fb7185'} />
                <rect x={center - Math.max(0.7, candleWidth * .28)} y={195 - volumeHeight} width={Math.max(1.4, candleWidth * .56)} height={volumeHeight} rx="0.3" fill={bullish ? '#a3e635' : '#fb7185'} opacity=".35" />
              </g>
            })}
          </svg>
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>{new Date(visible[0].intervalStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>{max.toExponential(3)} SOL</span>
            <span>{new Date(visible[visible.length - 1].intervalStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>
        <div className="max-h-32 overflow-auto rounded-lg border border-border/60 text-xs">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 border-b border-border/60 px-3 py-2 text-muted-foreground"><span>Час</span><span>Тип</span><span>SOL</span><span>{symbol}</span></div>
          {trades.slice(0, 8).map((trade) => <div key={trade.signature} className="grid grid-cols-[1fr_auto_auto_auto] gap-3 px-3 py-2">
            <span>{new Date(trade.blockTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            <span className={trade.type === 'buy' ? 'text-lime-400' : 'text-rose-400'}>{trade.type === 'buy' ? 'Купівля' : 'Продаж'}</span>
            <span>{trade.solAmount.toFixed(6)}</span>
            <span>{trade.tokenAmount.toFixed(2)}</span>
          </div>)}
        </div>
      </> : <div className="rounded-lg border border-dashed border-border/70 px-4 py-8 text-center text-sm text-muted-foreground">Чекаємо перші підтверджені угоди для побудови графіка.</div>}
    </section>
  )
}

function TransactionFeedback({ status, signature, error }: { status: string; signature: string; error: string }) {
  return (
    <div className="space-y-1 text-sm">
      {status && <p role="status">{status}</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {signature && <a className="text-primary underline" href={explorer('tx', signature)} target="_blank" rel="noreferrer">Транзакція в Solana Explorer</a>}
    </div>
  )
}
