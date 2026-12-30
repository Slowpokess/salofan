'use client'

import { useWallet } from '@/lib/wallet'
import { useLiveStore } from '@/lib/live-store'
import { shortAddr } from '@/lib/format'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface HeaderProps {
  onLeaderboard: () => void
  onFaq: () => void
}

export function Header({ onLeaderboard, onFaq }: HeaderProps) {
  const address = useWallet((s) => s.address)
  const connect = useWallet((s) => s.connect)
  const disconnect = useWallet((s) => s.disconnect)
  const online = useLiveStore((s) => s.online)
  const connected = useLiveStore((s) => s.connected)

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <a href="/" className="flex items-center gap-2 shrink-0">
          <img src="/salo-logo.svg" alt="Логотип Сало.fun" className="h-8 w-8" />
          <span className="font-display text-lg font-bold tracking-tight">
            САЛО
            <span className="text-primary">.FUN</span>
          </span>
        </a>

        <span
          className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs text-muted-foreground"
          title={connected ? 'Live-з’єднання активне' : 'Live-з’єднання відсутнє'}
        >
          <span
            className={`salo-pulse h-2 w-2 rounded-full ${connected ? 'bg-primary' : 'bg-destructive'}`}
          />
          {online > 0 ? `${online} онлайн` : 'online'}
        </span>

        <nav className="ml-auto flex items-center gap-1 sm:gap-2" aria-label="Головна навігація">
          <Button
            variant="ghost"
            size="sm"
            className="hidden md:inline-flex text-muted-foreground hover:text-foreground"
            onClick={onLeaderboard}
          >
            Рейтинг
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="hidden md:inline-flex text-muted-foreground hover:text-foreground"
            onClick={onFaq}
          >
            FAQ
          </Button>

          {address ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="font-mono text-xs border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
                >
                  {shortAddr(address)}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                  Демо-гаманець підключено
                </div>
                <DropdownMenuItem onClick={disconnect} className="text-destructive">
                  Відключити
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" onClick={connect} className="font-semibold">
              Підключити гаманець
            </Button>
          )}
        </nav>
      </div>
    </header>
  )
}
