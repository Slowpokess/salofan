import { chainEnabled } from '@/lib/chain-config'

export async function register() {
  if (!chainEnabled && process.env.NEXT_RUNTIME === 'nodejs') {
    const { startSimulator } = await import('./lib/simulator')
    startSimulator()
  }
}
