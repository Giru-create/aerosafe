import type { LucideIcon } from 'lucide-react'
import { ArrowUpRight } from 'lucide-react'

type SectionCardProps = {
  id: string
  icon: LucideIcon
  label: string
  title: string
  description: string
  action: string
  href: string
  iconClassName: string
  badge?: string
}

export function SectionCard({
  id,
  icon: Icon,
  label,
  title,
  description,
  action,
  href,
  iconClassName,
  badge = 'Coming soon',
}: SectionCardProps) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex min-h-[242px] flex-col rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
      id={id}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`inline-flex h-11 w-11 items-center justify-center rounded-[14px] ${iconClassName}`}
        >
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
        <span className="rounded-full bg-canvas px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
          {badge}
        </span>
      </div>
      <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.13em] text-muted">
        {label}
      </p>
      <h3
        className="mt-1.5 font-display text-xl font-semibold tracking-[-0.035em] text-ink"
        id={`${id}-title`}
      >
        {title}
      </h3>
      <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
      <a
        className="focus-ring mt-auto inline-flex w-fit items-center gap-1.5 rounded pt-5 text-sm font-semibold text-forest hover:text-forest-deep"
        href={href}
      >
        {action}
        <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
      </a>
    </section>
  )
}
