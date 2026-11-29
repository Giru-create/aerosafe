import {
  ArrowUpRight,
  HeartPulse,
  Leaf,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { SectionCard } from './SectionCard'
import { AirQualityOverview } from './dashboard/AirQualityOverview'
import type { AirQualitySnapshot, GeoLocation } from '../types/airQuality'
import type { RiskAssessment } from '../types/profile'
import { useAccessibility } from '../contexts/AccessibilityContext'

type DashboardProps = {
  location: GeoLocation | null
  profileExists: boolean
  assessment: RiskAssessment | null
  snapshot: AirQualitySnapshot | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
}

export function Dashboard({
  location,
  profileExists,
  assessment,
  snapshot,
  isLoading,
  error,
  onRetry,
}: DashboardProps) {
  const { t } = useAccessibility()
  return (
    <main
      className="min-w-0"
      data-page-route="overview"
      id="main-content"
      tabIndex={-1}
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div id="overview">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
            {t('Your personal air companion')}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.055em] text-ink sm:text-[2.4rem]">
            {t('Make room to breathe.')}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted sm:text-base">
            {t(
              'A calmer way to navigate the air around you, one thoughtful day at a time.',
            )}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-amber-500"
          />
          {t('Preview workspace')}
        </div>
      </div>

      <AirQualityOverview
        error={error}
        hasLocation={location !== null}
        isLoading={isLoading}
        onRetry={onRetry}
        snapshot={snapshot}
      />

      <section
        aria-labelledby="profile-title"
        className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
        id="family-profile"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-mint text-forest">
              <HeartPulse aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-muted">
                {t('Make it personal')}
              </p>
              <h2
                className="mt-1 font-display text-xl font-semibold tracking-[-0.035em] text-ink"
                id="profile-title"
              >
                {t('Your family profile')}
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                {profileExists && assessment
                  ? `${t('Family profile active — risk level:')} ${t(assessment.level)}.`
                  : t(
                      'Create your family profile to get personalized protection.',
                    )}
              </p>
            </div>
          </div>
          <a
            className="focus-ring inline-flex items-center gap-1.5 rounded text-sm font-semibold text-forest hover:text-forest-deep"
            href="#family-profile"
          >
            {profileExists ? t('View risk summary') : t('Create profile')}
            <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
          </a>
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          {[
            [t('Location'), t('Not set')],
            [t('Household'), t('Not set')],
            [t('Health needs'), t('Not set')],
          ].map(([label, value]) => (
            <div
              className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3"
              key={label}
            >
              <span className="text-xs font-medium text-muted">{label}</span>
              <span className="text-xs font-semibold text-ink">{value}</span>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-label={t('Daily plan overview')}
        className="mt-5 flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
            {t('Personalized planning')}
          </p>
          <h2
            className="mt-1 font-display text-xl font-semibold text-ink"
            id="daily-plan-title"
          >
            {t('Daily Smog Plan')}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {profileExists
              ? t('Your family profile is ready for a safer 24-hour routine.')
              : t('Create a family profile to personalize the 24-hour plan.')}
          </p>
        </div>
        <a
          className="focus-ring inline-flex items-center justify-center rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white"
          href="#daily-plan"
        >
          {profileExists ? t('Open daily plan') : t('Create profile then plan')}
        </a>
      </section>

      <section aria-labelledby="toolkit-title" className="mt-9">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest">
              {t('Built around your day')}
            </p>
            <h2
              className="mt-1 font-display text-2xl font-semibold tracking-[-0.045em] text-ink"
              id="toolkit-title"
            >
              {t('Your cleaner-air toolkit')}
            </h2>
          </div>
          <span className="hidden text-xs text-muted sm:block">
            {t('Your guidance, all in one place')}
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SectionCard
            action={t('Build your routine')}
            badge={t('Available now')}
            description={t(
              'A practical daily routine shaped by your location, commute, and household needs.',
            )}
            href="#family-profile"
            icon={Sparkles}
            iconClassName="bg-[#f1eafa] text-[#65459a] dark:bg-[#382d48] dark:text-[#d9c6f4]"
            id="daily-plan"
            label={t('Plan with confidence')}
            title={t('AI Daily Plan')}
          />
          <SectionCard
            action={t('Open Indoor Air Coach')}
            badge={t('Available now')}
            description={t(
              'Simple steps to help make your home a more comfortable place to breathe.',
            )}
            href="#indoor-air"
            icon={ShieldCheck}
            iconClassName="bg-[#e6f0fa] text-[#35658f] dark:bg-[#293b4b] dark:text-[#bbd9f3]"
            id="indoor-air"
            label={t('Feel better at home')}
            title={t('Indoor Air Coach')}
          />
          <SectionCard
            action={t('Find cleaner choices')}
            badge={t('Available now')}
            description={t(
              'Discover thoughtful travel and lifestyle alternatives that fit real life.',
            )}
            href="#alternatives"
            icon={Leaf}
            iconClassName="bg-mint text-forest"
            id="alternatives"
            label={t('Choose a lighter footprint')}
            title={t('Sustainable Alternatives')}
          />
        </div>
      </section>

      <section
        aria-labelledby="ask-title"
        className="mt-5 flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6"
        id="ask-aerosafe"
      >
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#faeddd] text-[#956028] dark:bg-[#493a2b] dark:text-[#f1c48f]">
            <MessageCircle aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-muted">
              {t('A helpful guide, when you need one')}
            </p>
            <h2
              className="mt-1 font-display text-xl font-semibold tracking-[-0.035em] text-ink"
              id="ask-title"
            >
              {t('Ask AeroSafe')}
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              {t('Get clear answers to your everyday air-quality questions.')}
            </p>
          </div>
        </div>
        <a
          className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white sm:w-auto"
          href="#ask-aerosafe"
        >
          {t('Open Ask AeroSafe')}
          <MessageCircle aria-hidden="true" className="h-[18px] w-[18px]" />
        </a>
      </section>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
        <span>{t('AeroSafe · A thoughtful start to cleaner-air living.')}</span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
          {t('Family-first, community-minded guidance')}
        </span>
      </footer>
    </main>
  )
}
