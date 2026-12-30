import DemoPage from './demo-page'
import { ChainApp } from '@/components/salo/chain-app'
import { chainEnabled } from '@/lib/chain-config'

export default async function Page({ searchParams }: { searchParams: Promise<{ mint?: string | string[] }> }) {
  if (!chainEnabled) return <DemoPage />
  const { mint } = await searchParams
  return <ChainApp initialMint={typeof mint === 'string' ? mint : ''} />
}
