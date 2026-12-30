'use client'

interface TokenAvatarProps {
  seed: string
  symbol: string
  size?: number
  className?: string
}

function hashSeed(seed: string): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0
  }
  return h
}

/** Детермінований градієнтний аватар токена */
export function TokenAvatar({ seed, symbol, size = 48, className }: TokenAvatarProps) {
  const h = hashSeed(seed || 'salo')
  const hue1 = h % 360
  const hue2 = (hue1 + 40 + ((h >> 9) % 90)) % 360
  const c1 = `hsl(${hue1} 72% 46%)`
  const c2 = `hsl(${hue2} 82% 28%)`
  const letters = (symbol || '??').slice(0, 2).toUpperCase()

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label={`Аватар ${symbol}`}
    >
      <defs>
        <linearGradient id={`av-${h}-${hue1}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c1} />
          <stop offset="1" stopColor={c2} />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="16"
        fill={`url(#av-${h}-${hue1})`}
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1.5"
      />
      <circle cx="48" cy="14" r="14" fill="rgba(255,255,255,0.12)" />
      <text
        x="32"
        y="42"
        textAnchor="middle"
        fontFamily="Inter, sans-serif"
        fontWeight="700"
        fontSize="24"
        fill="#ffffff"
      >
        {letters}
      </text>
    </svg>
  )
}
