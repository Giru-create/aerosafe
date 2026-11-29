import type { ReactNode } from 'react'

export function DailyPlanEmptyState({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <main data-page-route="daily-plan" id="main-content" tabIndex={-1}>
      <h1 className="font-display text-3xl font-semibold text-ink">{title}</h1>
      {children}
    </main>
  )
}

export function DailyPlanLoading({ label }: { label: string }) {
  return (
    <main aria-busy="true" aria-label={label} className="animate-pulse rounded-2xl border border-line bg-surface p-6" data-page-route="daily-plan" id="main-content" role="status" tabIndex={-1}>
      <div className="h-6 w-2/3 rounded bg-line" />
      <div className="mt-4 h-28 rounded-xl bg-canvas" />
      <span className="sr-only">{label}</span>
    </main>
  )
}
