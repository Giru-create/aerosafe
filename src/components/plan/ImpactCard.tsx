import { BadgeCheck, CalendarDays, Info, UserRound } from 'lucide-react'
import type { ImpactConfidence } from '../../services/impact/impactModel'

type Props = {
  recommendedChange: string
  why: string
  estimatedBenefit: string
  limitation: string
  confidence: ImpactConfidence
  language?: 'English' | 'Hindi'
}

const confidenceIcons = {
  live: BadgeCheck,
  forecast: CalendarDays,
  profile: UserRound,
  general: Info,
}

const labels = {
  English: {
    recommendedChange: 'Recommended change',
    why: 'Why',
    benefit: 'Estimated benefit',
    limitation: 'Limitation',
    confidence: {
      live: 'Live data',
      forecast: 'Forecast data',
      profile: 'User-provided details',
      general: 'General estimate',
    },
  },
  Hindi: {
    recommendedChange: 'सुझाया गया बदलाव',
    why: 'क्यों',
    benefit: 'अनुमानित लाभ',
    limitation: 'सीमा',
    confidence: {
      live: 'लाइव डेटा',
      forecast: 'पूर्वानुमान डेटा',
      profile: 'उपयोगकर्ता द्वारा दी गई जानकारी',
      general: 'सामान्य अनुमान',
    },
  },
} as const

export function ImpactCard({
  recommendedChange,
  why,
  estimatedBenefit,
  limitation,
  confidence,
  language = 'English',
}: Props) {
  const copy = labels[language]
  const ConfidenceIcon = confidenceIcons[confidence]
  const badgeLabel = copy.confidence[confidence]

  return (
    <article
      aria-label={copy.recommendedChange}
      className="mt-3 rounded-xl border border-line bg-surface p-4 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-ink">{copy.recommendedChange}</h4>
        <span
          aria-label={badgeLabel}
          className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 text-xs font-medium text-ink"
        >
          <ConfidenceIcon aria-hidden="true" className="h-4 w-4" />
          {badgeLabel}
        </span>
      </div>
      <p className="mt-2 leading-6 text-ink">{recommendedChange}</p>
      <details className="mt-3">
        <summary className="focus-ring cursor-pointer font-semibold text-forest">
          {copy.why}
        </summary>
        <div className="mt-2 space-y-3">
          <p className="leading-6 text-ink">{why}</p>
          <div>
            <h5 className="font-semibold text-ink">{copy.benefit}</h5>
            <p className="mt-1 leading-6 text-muted">{estimatedBenefit}</p>
          </div>
          <div>
            <h5 className="font-semibold text-ink">{copy.limitation}</h5>
            <p className="mt-1 leading-6 text-muted">{limitation}</p>
          </div>
        </div>
      </details>
    </article>
  )
}
