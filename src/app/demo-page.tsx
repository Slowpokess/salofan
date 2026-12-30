'use client'

import { useState } from 'react'
import { useLiveFeed } from '@/hooks/use-live-feed'
import { Header } from '@/components/salo/header'
import { Hero } from '@/components/salo/hero'
import { Ticker } from '@/components/salo/ticker'
import { TokenGrid } from '@/components/salo/token-grid'
import { LiveTrades } from '@/components/salo/live-trades'
import { TopMovers } from '@/components/salo/top-movers'
import { TokenDialog } from '@/components/salo/token-dialog'
import { CreateDialog } from '@/components/salo/create-dialog'
import { LeaderboardDialog } from '@/components/salo/leaderboard-dialog'
import { FaqSection } from '@/components/salo/faq'
import { Footer } from '@/components/salo/footer'

export default function HomePage() {
  useLiveFeed()

  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [leaderboardOpen, setLeaderboardOpen] = useState(false)

  const scrollToApi = () => {
    document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header
        onLeaderboard={() => setLeaderboardOpen(true)}
        onFaq={scrollToApi}
      />

      <main className="flex-1">
        <Hero onCreate={() => setCreateOpen(true)} onFaq={scrollToApi} />
        <Ticker />

        <div className="mx-auto max-w-6xl px-4 py-8">
          <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
            <TokenGrid onOpen={(id) => setSelectedTokenId(id)} />
            <aside className="space-y-5">
              <TopMovers onOpenToken={(id) => setSelectedTokenId(id)} />
              <LiveTrades onOpenToken={(id) => setSelectedTokenId(id)} />
            </aside>
          </div>
        </div>

        <FaqSection />
      </main>

      <Footer />

      <TokenDialog
        tokenId={selectedTokenId}
        onClose={() => setSelectedTokenId(null)}
      />
      <CreateDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <LeaderboardDialog
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
      />
    </div>
  )
}
