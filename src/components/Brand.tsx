import { Wind } from 'lucide-react'
import { useAccessibility } from '../contexts/AccessibilityContext'

export function Brand() {
  const { t } = useAccessibility()
  return (
    <a
      aria-label={t('AeroSafe home')}
      className="focus-ring inline-flex shrink-0 items-center gap-2.5 rounded-lg"
      href="#overview"
    >
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-[14px] bg-forest text-white shadow-sm">
        <Wind aria-hidden="true" className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="font-display text-[1.4rem] font-semibold tracking-[-0.045em] text-ink">
        Aero<span className="text-forest">Safe</span>
      </span>
    </a>
  )
}
