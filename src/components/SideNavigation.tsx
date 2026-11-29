import {
  ArrowUpRight,
  HeartPulse,
  House,
  Leaf,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useAccessibility } from '../contexts/AccessibilityContext'

const navigationItems = [
  { href: '#overview', label: 'Overview', icon: House },
  { href: '#family-profile', label: 'Family Profile', icon: HeartPulse },
  { href: '#daily-plan', label: 'Daily plan', icon: Sparkles },
  { href: '#indoor-air', label: 'Indoor Air Coach', icon: ShieldCheck },
  { href: '#alternatives', label: 'Sustainable Alternatives', icon: Leaf },
  { href: '#ask-aerosafe', label: 'Ask AeroSafe', icon: MessageCircle },
] as const

export function SideNavigation() {
  const { t } = useAccessibility()
  const activeHref = window.location.hash || '#overview'

  return (
    <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
      <nav
        aria-label={t('Main navigation')}
        className="flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-2 shadow-card lg:flex-col lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
      >
        {navigationItems.map(({ href, label, icon: Icon }) => (
          <a
            aria-current={href === activeHref ? 'page' : undefined}
            className={`focus-ring inline-flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${
              href === activeHref
                ? 'bg-forest text-white shadow-sm'
                : 'text-muted hover:bg-surface hover:text-ink'
            }`}
            href={href}
            key={href}
          >
            <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
            {t(label)}
          </a>
        ))}
      </nav>

      <div className="mt-6 hidden rounded-2xl border border-line bg-surface p-4 lg:block">
        <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-mint text-forest">
          <Leaf aria-hidden="true" className="h-[18px] w-[18px]" />
        </div>
        <p className="text-sm font-semibold text-ink">
          {t('Small steps add up.')}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted">
          {t('Cleaner choices can make a difference for your whole community.')}
        </p>
        <a
          className="focus-ring mt-3 inline-flex items-center gap-1 rounded text-xs font-semibold text-forest hover:text-forest-deep"
          href="#alternatives"
        >
          {t('Explore ideas')}
          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
        </a>
      </div>
    </aside>
  )
}
