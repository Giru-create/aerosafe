import { useMemo, useState } from 'react'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { FamilyProfile } from '../../types/profile'
import {
  ActivityIntensitySchema,
  CO2SavingsInputSchema,
  MaskBenefitInputSchema,
  estimateCO2Savings,
  estimateExposureReduction,
  estimateIndoorBenefit,
  estimateMaskBenefit,
  type ExposureScheduleItem,
  type ImpactConfidence,
  type MaskType,
} from '../../services/impact/impactModel'
import type { ImpactTravelMode } from '../../services/impact/emissionFactors'
import { ImpactCard } from './ImpactCard'
import { useAccessibility } from '../../contexts/AccessibilityContext'

type Props = {
  snapshot: AirQualitySnapshot
  profile: FamilyProfile
  items: DailyPlan['dailySchedule']
}

const copy = {
  English: {
    title: 'Impact explainer',
    intro:
      'Explore a transparent estimate using the forecast and details you enter. Inputs are used only on this page.',
    recommendation: 'Plan item to explain',
    addDetails: 'Add details to quantify your plan',
    baselineTime: 'Current activity time',
    plannedTime: 'Recommended activity time',
    baselineMinutes: 'Current outdoor minutes',
    plannedMinutes: 'Planned outdoor minutes',
    intensity: 'Activity intensity',
    choose: 'Choose…',
    rest: 'Rest',
    walking: 'Walking',
    jogging: 'Jogging',
    about: 'about',
    lower: 'lower',
    higher: 'higher',
    increase: 'estimated increase',
    mask: 'Mask type (optional)',
    noMask: 'No mask',
    surgical: 'Surgical',
    n95: 'N95',
    indoor: 'Planned indoor measures',
    purifier: 'Use an air purifier',
    windows: 'Keep windows closed during poor outdoor air',
    exhaust: 'Run kitchen exhaust while cooking',
    distance: 'Total trip distance (km)',
    fromMode: 'Current travel mode',
    toMode: 'Planned travel mode',
    transportChoose: 'Choose a mode…',
    modes: {
      car: 'Car',
      bus: 'Bus',
      rail: 'Metro / train',
      motorcycle: 'Motorcycle / two-wheeler',
      'electric-vehicle': 'Electric vehicle',
      'public-transport': 'Public transport',
      carpool: 'Carpool',
      walking: 'Walking',
      cycling: 'Cycling',
      remote: 'Work from home / remote',
      unknown: 'Unknown / not supplied',
    },
    totals: 'Estimated totals',
    exposure: 'Exposure avoided (modelled)',
    minutes: 'Outdoor minutes reduced',
    co2: 'Approximate CO₂e saved',
    unavailable: 'Not estimated — add details above',
    invalidInput:
      'Use non-negative numbers within the stated limits to calculate an estimate.',
    fewer: 'fewer minutes',
    more: 'more minutes',
    indoorBenefit: 'Indoor setup (qualitative)',
    maskBenefit: 'Mask filter reference',
    current: 'Current PM2.5',
    baseline: 'Baseline-time forecast PM2.5',
    planned: 'Planned-time forecast PM2.5',
    currentUnavailable: 'unavailable',
    live: 'live',
    demo: 'demo data, not live',
    forecast: 'forecast',
    noRecommendations: 'No plan recommendations are available to explain yet.',
    noForecast:
      'No forecast PM2.5 readings are available. Schedule-based estimates cannot be calculated.',
    missing:
      'Not enough supplied schedule or trip details to calculate a numeric estimate.',
    maskLimit:
      'This is an illustrative filter range, not a personal dose-reduction estimate. Actual protection varies and depends on fit and consistent use.',
    indoorLimit:
      'Qualitative only; no exact PM2.5 reduction is estimated. Results depend on equipment, filter condition, room size, and ventilation.',
    co2Limit:
      'Approximate passenger-kilometre estimate only. Actual emissions depend on vehicle, fuel, occupancy, electricity mix, and route.',
    scheduleLimit:
      'Uses outdoor minutes × supplied hourly PM2.5 × a simple activity factor. It does not estimate personal inhaled dose or health outcomes.',
    disclaimer: 'Estimates for awareness, not medical advice.',
  },
  Hindi: {
    title: 'प्रभाव की व्याख्या',
    intro:
      'पूर्वानुमान और आपके द्वारा दी गई जानकारी से अनुमान देखें। जानकारी केवल इसी पेज पर उपयोग होती है।',
    recommendation: 'समझाने के लिए योजना चुनें',
    addDetails: 'अनुमान के लिए जानकारी जोड़ें',
    baselineTime: 'वर्तमान गतिविधि का समय',
    plannedTime: 'सुझाई गई गतिविधि का समय',
    baselineMinutes: 'वर्तमान बाहरी मिनट',
    plannedMinutes: 'योजना के बाहरी मिनट',
    intensity: 'गतिविधि की तीव्रता',
    choose: 'चुनें…',
    rest: 'आराम',
    walking: 'चलना',
    jogging: 'जॉगिंग',
    about: 'लगभग',
    lower: 'कम',
    higher: 'अधिक',
    increase: 'अनुमानित वृद्धि',
    mask: 'मास्क का प्रकार (वैकल्पिक)',
    noMask: 'कोई मास्क नहीं',
    surgical: 'सर्जिकल',
    n95: 'N95',
    indoor: 'योजना के अंदरूनी उपाय',
    purifier: 'एयर प्यूरीफायर चलाएं',
    windows: 'बाहरी हवा खराब होने पर खिड़कियां बंद रखें',
    exhaust: 'खाना बनाते समय किचन एग्जॉस्ट चलाएं',
    distance: 'कुल यात्रा दूरी (किमी)',
    fromMode: 'वर्तमान यात्रा साधन',
    toMode: 'योजना का यात्रा साधन',
    transportChoose: 'साधन चुनें…',
    modes: {
      car: 'कार',
      bus: 'बस',
      rail: 'मेट्रो / ट्रेन',
      motorcycle: 'मोटरसाइकिल / दोपहिया',
      'electric-vehicle': 'इलेक्ट्रिक वाहन',
      'public-transport': 'सार्वजनिक परिवहन',
      carpool: 'कारपूल',
      walking: 'चलना',
      cycling: 'साइकिल',
      remote: 'घर से काम / दूरस्थ',
      unknown: 'अज्ञात / उपलब्ध नहीं',
    },
    totals: 'अनुमानित कुल',
    exposure: 'अनुमानित संपर्क में कमी (मॉडल)',
    minutes: 'बाहरी मिनट में कमी',
    co2: 'अनुमानित CO₂e बचत',
    unavailable: 'अनुमान उपलब्ध नहीं — ऊपर जानकारी जोड़ें',
    invalidInput: 'अनुमान के लिए बताई गई सीमा के भीतर शून्य या उससे बड़ी संख्या दर्ज करें।',
    fewer: 'मिनट कम',
    more: 'मिनट अधिक',
    indoorBenefit: 'अंदरूनी व्यवस्था (गुणात्मक)',
    maskBenefit: 'मास्क फ़िल्टर संदर्भ',
    current: 'वर्तमान PM2.5',
    baseline: 'आधार समय का पूर्वानुमान PM2.5',
    planned: 'योजना समय का पूर्वानुमान PM2.5',
    currentUnavailable: 'उपलब्ध नहीं',
    live: 'लाइव',
    demo: 'डेमो डेटा, लाइव नहीं',
    forecast: 'पूर्वानुमान',
    noRecommendations: 'समझाने के लिए अभी कोई योजना सुझाव उपलब्ध नहीं है।',
    noForecast:
      'पूर्वानुमान PM2.5 रीडिंग उपलब्ध नहीं हैं। समय-सारणी का अनुमान नहीं निकाला जा सकता।',
    missing:
      'संख्यात्मक अनुमान के लिए दी गई समय-सारणी या यात्रा की जानकारी पर्याप्त नहीं है।',
    maskLimit:
      'यह फ़िल्टर का उदाहरणात्मक दायरा है, व्यक्तिगत डोज़ में कमी का अनुमान नहीं। वास्तविक सुरक्षा फिट और लगातार उपयोग पर निर्भर करती है।',
    indoorLimit:
      'केवल गुणात्मक; PM2.5 में सटीक कमी का अनुमान नहीं। परिणाम उपकरण, फ़िल्टर, कमरे के आकार और वेंटिलेशन पर निर्भर करते हैं।',
    co2Limit:
      'केवल प्रति यात्री-किलोमीटर का अनुमान। वास्तविक उत्सर्जन वाहन, ईंधन, यात्रियों, बिजली और मार्ग पर निर्भर करता है।',
    scheduleLimit:
      'बाहरी मिनट × दिया गया प्रति घंटा PM2.5 × सरल गतिविधि गुणक पर आधारित। यह व्यक्तिगत रूप से सांस द्वारा ली गई मात्रा या स्वास्थ्य परिणाम नहीं बताता।',
    disclaimer: 'अनुमान केवल जागरूकता के लिए हैं, चिकित्सा सलाह नहीं।',
  },
} as const

type ImpactCopy = {
  choose: string
  rest: string
  walking: string
  jogging: string
  currentUnavailable: string
  forecast: string
  about: string
  lower: string
  higher: string
  increase: string
  modes: Record<ImpactTravelMode, string>
}

const travelModes: ImpactTravelMode[] = [
  'car',
  'bus',
  'rail',
  'motorcycle',
  'electric-vehicle',
  'public-transport',
  'carpool',
  'walking',
  'cycling',
  'remote',
  'unknown',
]

const activityIntensities = ['rest', 'walking', 'jogging'] as const
type ActivityIntensity = (typeof activityIntensities)[number]

export function ImpactSummary({ snapshot, profile, items }: Props) {
  const { settings } = useAccessibility()
  const language = settings.language
  const text = copy[language]
  const readings = useMemo(
    () =>
      snapshot.forecast.slice(0, 24).flatMap((point) =>
        point.pm2_5 === null
          ? []
          : [
              {
                time: point.time,
                value: point.pm2_5,
                source: 'forecast' as const,
              },
            ],
      ),
    [snapshot.forecast],
  )
  const [selectedItem, setSelectedItem] = useState('0')
  const [baselineTime, setBaselineTime] = useState('')
  const [plannedTime, setPlannedTime] = useState('')
  const [baselineMinutes, setBaselineMinutes] = useState('')
  const [plannedMinutes, setPlannedMinutes] = useState('')
  const [intensity, setIntensity] = useState<ActivityIntensity | ''>('')
  const [maskType, setMaskType] = useState<MaskType | ''>('')
  const [indoorControls, setIndoorControls] = useState({
    purifier: false,
    windowsClosed: false,
    exhaustOn: false,
  })
  const [distanceKm, setDistanceKm] = useState('')
  const [fromMode, setFromMode] = useState<ImpactTravelMode>(() =>
    profileCommuteMode(profile.routine.commuteMode),
  )
  const [toMode, setToMode] = useState<ImpactTravelMode>('unknown')

  const currentItem = items[Number(selectedItem)] ?? items[0]
  const baseMinutes = parseNonnegativeNumber(baselineMinutes, 1440)
  const targetMinutes = parseNonnegativeNumber(plannedMinutes, 1440)
  const activitySchedule = useMemo((): ExposureScheduleItem[] | null => {
    if (
      !baselineTime ||
      !plannedTime ||
      baseMinutes === null ||
      targetMinutes === null ||
      !intensity
    )
      return null
    return [
      { time: baselineTime, outdoorMinutes: baseMinutes, intensity },
      { time: plannedTime, outdoorMinutes: targetMinutes, intensity },
    ]
  }, [baselineTime, plannedTime, baseMinutes, targetMinutes, intensity])

  const exposureEstimate = useMemo(() => {
    if (!activitySchedule) return null
    return estimateExposureReduction({
      baselineSchedule: [activitySchedule[0]!],
      plannedSchedule: [activitySchedule[1]!],
      hourlyPM2_5: readings,
    })
  }, [activitySchedule, readings])

  const indoorEstimate = useMemo(
    () => estimateIndoorBenefit(indoorControls),
    [indoorControls],
  )
  const maskEstimate = maskType ? estimateMaskBenefit({ maskType }) : null
  const parsedDistance = parseNonnegativeNumber(distanceKm, 5000)
  const invalidInput =
    (baselineMinutes.trim() !== '' && baseMinutes === null) ||
    (plannedMinutes.trim() !== '' && targetMinutes === null) ||
    (distanceKm.trim() !== '' && parsedDistance === null)
  const co2Estimate = useMemo(
    () =>
      estimateCO2Savings({
        distanceKm: parsedDistance,
        fromMode,
        toMode,
      }),
    [parsedDistance, fromMode, toMode],
  )
  const estimatedMinutesReduced =
    baseMinutes !== null && targetMinutes !== null
      ? baseMinutes - targetMinutes
      : null

  const confidence: ImpactConfidence =
    exposureEstimate && exposureEstimate.value !== null
      ? exposureEstimate.confidence
      : co2Estimate.value !== null
        ? 'general'
        : 'profile'
  const estimatedBenefit = [
    exposureEstimate?.value === null || !exposureEstimate
      ? null
      : `${formatSignedPercent(exposureEstimate.value, text)} modelled exposure proxy`,
    maskEstimate
      ? `${text.maskBenefit}: ${maskEstimate.range.minimumPercent}–${maskEstimate.range.maximumPercent}%`
      : null,
    `${text.indoorBenefit}: ${indoorEstimate.value}`,
    co2Estimate.value === null
      ? null
      : `${text.co2}: ${text.about} ${formatNumber(Math.abs(co2Estimate.value))} kg CO₂e${co2Estimate.value < 0 ? ` (${text.increase})` : ''}`,
  ]
    .filter((value): value is string => value !== null)
    .join('. ')

  const why = currentItem
    ? [
        currentItem.reason,
        `${text.current}: ${formatPM(snapshot.pollutants.pm2_5.value)} µg/m³ (${snapshot.isDemoData ? text.demo : text.live}).`,
        selectedReadingText(text.baseline, baselineTime, readings, text),
        selectedReadingText(text.planned, plannedTime, readings, text),
      ]
        .filter(Boolean)
        .join(' ')
    : text.noRecommendations

  const limitations = [
    exposureEstimate?.limitation,
    maskEstimate?.limitation,
    indoorEstimate.limitation,
    co2Estimate.limitation,
    snapshot.isDemoData ? text.demo : null,
  ].filter((value): value is string => Boolean(value))

  function setControl(control: keyof typeof indoorControls, checked: boolean) {
    setIndoorControls((current) => ({ ...current, [control]: checked }))
  }

  return (
    <section
      aria-labelledby="impact-summary-title"
      className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <h2
        className="font-display text-xl font-semibold text-ink"
        id="impact-summary-title"
      >
        {text.title}
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted">{text.intro}</p>

      <div aria-live="polite" className="mt-4 grid gap-3 sm:grid-cols-3">
        <Metric
          label={text.exposure}
          value={
            exposureEstimate?.value === null || !exposureEstimate
              ? text.unavailable
              : formatSignedPercent(exposureEstimate.value, text)
          }
        />
        <Metric
          label={text.minutes}
          value={
            estimatedMinutesReduced === null
              ? text.unavailable
              : `${formatNumber(Math.abs(estimatedMinutesReduced))} ${estimatedMinutesReduced >= 0 ? text.fewer : text.more}`
          }
        />
        <Metric
          label={text.co2}
          value={
            co2Estimate.value === null
              ? text.unavailable
              : `${text.about} ${formatNumber(Math.abs(co2Estimate.value))} kg CO₂e${co2Estimate.value < 0 ? ` (${text.increase})` : ''}`
          }
        />
      </div>
      {invalidInput && (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {text.invalidInput}
        </p>
      )}

      {currentItem ? (
        <ImpactCard
          confidence={confidence}
          estimatedBenefit={estimatedBenefit || text.missing}
          language={language}
          limitation={[...limitations, text.scheduleLimit, text.co2Limit].join(
            ' ',
          )}
          recommendedChange={currentItem.recommendedAction}
          why={why}
        />
      ) : (
        <p className="mt-4 text-sm text-muted">{text.noRecommendations}</p>
      )}

      <details className="mt-4 rounded-xl border border-line bg-canvas p-4">
        <summary className="focus-ring cursor-pointer font-semibold text-forest">
          {text.addDetails}
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {items.length > 0 && (
            <label className="grid gap-1 text-sm font-medium text-ink">
              {text.recommendation}
              <select
                className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
                onChange={(event) => setSelectedItem(event.target.value)}
                value={selectedItem}
              >
                {items.map((item, index) => (
                  <option key={`${item.time}-${index}`} value={String(index)}>
                    {item.time}: {item.activity}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.baselineTime}
            <ForecastSelect
              label={text.baselineTime}
              readings={readings}
              selected={baselineTime}
              onChange={setBaselineTime}
              text={text}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.plannedTime}
            <ForecastSelect
              label={text.plannedTime}
              readings={readings}
              selected={plannedTime}
              onChange={setPlannedTime}
              text={text}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.baselineMinutes}
            <input
              aria-label={text.baselineMinutes}
              className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
              min="0"
              max="1440"
              onChange={(event) => setBaselineMinutes(event.target.value)}
              type="number"
              value={baselineMinutes}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.plannedMinutes}
            <input
              aria-label={text.plannedMinutes}
              className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
              min="0"
              max="1440"
              onChange={(event) => setPlannedMinutes(event.target.value)}
              type="number"
              value={plannedMinutes}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.intensity}
            <select
              className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
              onChange={(event) => {
                const parsed = ActivityIntensitySchema.safeParse(
                  event.target.value,
                )
                setIntensity(parsed.success ? parsed.data : '')
              }}
              value={intensity}
            >
              <option value="">{text.choose}</option>
              {activityIntensities.map((value) => (
                <option key={value} value={value}>
                  {text[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.mask}
            <select
              className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
              onChange={(event) => {
                const parsed = MaskBenefitInputSchema.shape.maskType.safeParse(
                  event.target.value,
                )
                setMaskType(parsed.success ? parsed.data : '')
              }}
              value={maskType}
            >
              <option value="">{text.choose}</option>
              <option value="none">{text.noMask}</option>
              <option value="surgical">{text.surgical}</option>
              <option value="N95">{text.n95}</option>
            </select>
          </label>
          <fieldset className="grid gap-2 text-sm text-ink sm:col-span-2">
            <legend className="mb-1 font-semibold">{text.indoor}</legend>
            <CheckOption
              checked={indoorControls.purifier}
              label={text.purifier}
              onChange={(checked) => setControl('purifier', checked)}
            />
            <CheckOption
              checked={indoorControls.windowsClosed}
              label={text.windows}
              onChange={(checked) => setControl('windowsClosed', checked)}
            />
            <CheckOption
              checked={indoorControls.exhaustOn}
              label={text.exhaust}
              onChange={(checked) => setControl('exhaustOn', checked)}
            />
          </fieldset>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.distance}
            <input
              aria-label={text.distance}
              className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
              min="0"
              max="5000"
              onChange={(event) => setDistanceKm(event.target.value)}
              step="0.1"
              type="number"
              value={distanceKm}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.fromMode}
            <TravelModeSelect
              label={text.fromMode}
              value={fromMode}
              onChange={setFromMode}
              text={text}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-ink">
            {text.toMode}
            <TravelModeSelect
              label={text.toMode}
              value={toMode}
              onChange={setToMode}
              text={text}
            />
          </label>
        </div>
        {readings.length === 0 && (
          <p className="mt-3 text-sm text-amber-900" role="status">
            {text.noForecast}
          </p>
        )}
      </details>

      <p className="mt-4 rounded-lg border border-line bg-canvas p-3 text-xs leading-5 text-muted">
        Estimates for awareness, not medical advice. {text.disclaimer}{' '}
        {text.maskLimit}
      </p>
    </section>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas p-3">
      <h3 className="text-xs font-semibold text-muted">{label}</h3>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  )
}

function ForecastSelect({
  label,
  readings,
  selected,
  onChange,
  text,
}: {
  label: string
  readings: Array<{ time: string; value: number }>
  selected: string
  onChange: (value: string) => void
  text: ImpactCopy
}) {
  return (
    <select
      aria-label={label}
      className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
      onChange={(event) => onChange(event.target.value)}
      value={selected}
    >
      <option value="">{text.choose}</option>
      {readings.map((reading) => (
        <option key={reading.time} value={reading.time}>
          {formatForecastTime(reading.time)} · {reading.value.toFixed(1)} µg/m³
        </option>
      ))}
    </select>
  )
}

function TravelModeSelect({
  label,
  value,
  onChange,
  text,
}: {
  label: string
  value: ImpactTravelMode
  onChange: (mode: ImpactTravelMode) => void
  text: ImpactCopy
}) {
  return (
    <select
      aria-label={label}
      className="focus-ring rounded-lg border border-line bg-surface px-3 py-2"
      onChange={(event) => {
        const parsed = CO2SavingsInputSchema.shape.toMode.safeParse(
          event.target.value,
        )
        onChange(parsed.success ? parsed.data : 'unknown')
      }}
      value={value}
    >
      {travelModes.map((mode) => (
        <option key={mode} value={mode}>
          {text.modes[mode]}
        </option>
      ))}
    </select>
  )
}

function CheckOption({
  checked,
  label,
  onChange,
}: {
  checked: boolean
  label: string
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex items-start gap-2">
      <input
        checked={checked}
        className="focus-ring mt-0.5 h-4 w-4 accent-forest"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span>{label}</span>
    </label>
  )
}

function formatForecastTime(value: string): string {
  const match = /T(\d{2}):(\d{2})/.exec(value)
  if (!match) return value
  const hour = Number(match[1])
  const minute = match[2]
  return `${hour % 12 || 12}:${minute} ${hour >= 12 ? 'PM' : 'AM'}`
}

function formatPM(value: number | null): string {
  return value === null ? 'unavailable' : value.toFixed(1)
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

function formatSignedPercent(value: number, text: ImpactCopy): string {
  return value >= 0
    ? `${text.about} ${formatNumber(value)}% ${text.lower}`
    : `${text.about} ${formatNumber(Math.abs(value))}% ${text.higher}`
}

function parseNonnegativeNumber(
  value: string,
  maximum = Number.MAX_SAFE_INTEGER,
): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= maximum
    ? parsed
    : null
}

function selectedReadingText(
  label: string,
  time: string,
  readings: Array<{ time: string; value: number }>,
  text: ImpactCopy,
): string {
  if (!time) return ''
  const reading = readings.find((item) => item.time === time)
  return reading
    ? `${label}: ${reading.value.toFixed(1)} µg/m³ (${text.forecast}).`
    : `${label}: ${text.currentUnavailable}.`
}

function profileCommuteMode(
  mode: FamilyProfile['routine']['commuteMode'],
): ImpactTravelMode {
  switch (mode) {
    case 'car':
    case 'bus':
    case 'walking':
    case 'cycling':
      return mode
    case 'two-wheeler':
      return 'motorcycle'
    case 'metro/train':
      return 'rail'
    case 'work from home':
      return 'remote'
    default:
      return 'unknown'
  }
}
