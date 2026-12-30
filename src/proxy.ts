import { NextResponse } from 'next/server'
import { chainEnabled } from '@/lib/chain-config'

export function proxy() {
  return chainEnabled ? new NextResponse(null, { status: 404 }) : NextResponse.next()
}

export const config = {
  matcher: ['/api/tokens/:path*', '/api/stats', '/api/trades/:path*'],
}
