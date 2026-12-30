'use client'

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-card/40">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center sm:flex-row sm:justify-between sm:text-left">
        <div className="flex items-center gap-2">
          <img src="/salo-logo.svg" alt="Логотип Сало.fun" className="h-6 w-6" />
          <span className="font-display text-sm font-bold">
            САЛО<span className="text-primary">.FUN</span>
          </span>
          <span className="text-xs text-muted-foreground">© 2026</span>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Зроблено українськими розробниками • Демо-проєкт, не є фінансовою
          порадою
        </p>
      </div>
    </footer>
  )
}
