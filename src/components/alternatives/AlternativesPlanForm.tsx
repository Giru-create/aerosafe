import { Leaf } from 'lucide-react'
import { SUSTAINABLE_OPTIONS, type SustainableOption } from '../../types/sustainableAlternatives'

const labels: Record<SustainableOption, string> = {
  'public-transport': 'Bus, metro, or train',
  carpool: 'Carpool or shared ride',
  'electric-vehicle': 'Electric vehicle or two-wheeler',
  walking: 'Walking',
  cycling: 'Cycling',
  remote: 'Remote work or class',
}

export function AlternativesPlanForm(props: {
  t: (text: string) => string
  distance: string
  outdoorMinutes: string
  errandTrips: string
  availableOptions: SustainableOption[]
  hasPlanned: boolean
  setDistance: (value: string) => void
  setOutdoorMinutes: (value: string) => void
  setErrandTrips: (value: string) => void
  toggleOption: (option: SustainableOption) => void
  setHasPlanned: (value: boolean) => void
}) {
  const { t } = props
  return (
    <section aria-labelledby="plan-flow-title" className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-forest"><Leaf aria-hidden="true" className="h-5 w-5" /></span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">{t('A few optional details improve estimates')}</p>
          <h2 className="mt-1 font-display text-xl font-semibold text-ink" id="plan-flow-title">{t('Plan my low-emission day')}</h2>
          <p className="mt-1 text-sm leading-6 text-muted">{t('These values stay in this page session and are not saved. Leave fields blank if you do not know them.')}</p>
        </div>
      </div>
      <form className="mt-5" onSubmit={(event) => { event.preventDefault(); props.setHasPlanned(true) }}>
        <div className="grid gap-4 sm:grid-cols-3">
          {([
            ['Round-trip commute distance (km), optional', 'distance', props.distance, '1000', '0.1', '10'],
            ['Outdoor commute minutes per day, optional', 'outdoor', props.outdoorMinutes, '960', '0', '30'],
            ['Separate local trips today, optional', 'errands', props.errandTrips, '20', '1', '3'],
          ] as const).map(([label, key, value, max, min, placeholder]) => (
            <label className="text-sm font-medium text-ink" key={key}>
              {t(label)}
              <input
                className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm"
                max={max} min={min} step={key === 'distance' ? '0.1' : '1'} type="number"
                placeholder={t(`e.g. ${placeholder}`)} value={value}
                onChange={(event) => key === 'distance' ? props.setDistance(event.target.value) : key === 'outdoor' ? props.setOutdoorMinutes(event.target.value) : props.setErrandTrips(event.target.value)}
              />
            </label>
          ))}
        </div>
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-ink">{t('Which options are available to you today?')}</legend>
          <p className="mt-1 text-xs text-muted">{t('Select only options you know are feasible; this list is not a claim that services exist nearby.')}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {SUSTAINABLE_OPTIONS.map((option) => (
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink" key={option}>
                <input checked={props.availableOptions.includes(option)} className="h-4 w-4 accent-forest" onChange={() => props.toggleOption(option)} type="checkbox" />
                {t(labels[option])}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="focus-ring mt-5 min-h-11 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white" type="submit">
          {props.hasPlanned ? t('Update my plan') : t('Plan my low-emission day')}
        </button>
      </form>
    </section>
  )
}
