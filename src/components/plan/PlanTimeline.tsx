import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import type { AirQualitySnapshot } from '../../types/airQuality'
import { ImpactCard } from './ImpactCard'

type Props = {
  items: DailyPlan['dailySchedule']
  snapshot: AirQualitySnapshot
  language: 'English' | 'Hindi'
}

export function PlanTimeline({ items, snapshot, language }: Props) {
  const readings = snapshot.forecast
    .slice(0, 24)
    .flatMap((point) => (point.pm2_5 === null ? [] : [point.pm2_5]))
  const forecastRange =
    readings.length > 0
      ? `${Math.min(...readings).toFixed(1)}–${Math.max(...readings).toFixed(1)} µg/m³`
      : language === 'Hindi'
        ? 'उपलब्ध नहीं'
        : 'unavailable'
  const currentReading =
    snapshot.pollutants.pm2_5.value === null
      ? language === 'Hindi'
        ? 'उपलब्ध नहीं'
        : 'unavailable'
      : `${snapshot.pollutants.pm2_5.value.toFixed(1)} µg/m³`
  const benefitUnavailable =
    language === 'Hindi'
      ? 'संख्यात्मक अनुमान के लिए गतिविधि की अवधि या यात्रा दूरी उपलब्ध नहीं है।'
      : 'No numeric estimate: activity duration or trip distance was not supplied.'
  const whyData =
    language === 'Hindi'
      ? `वर्तमान PM2.5: ${currentReading} (${snapshot.isDemoData ? 'डेमो डेटा' : 'लाइव डेटा'}). अगले 24 घंटे का पूर्वानुमान PM2.5 दायरा: ${forecastRange}.`
      : `Current PM2.5: ${currentReading} (${snapshot.isDemoData ? 'demo data, not live' : 'live data'}). Next 24-hour forecast PM2.5 range: ${forecastRange}.`

  function benefitText(item: DailyPlan['dailySchedule'][number]): string {
    const exposure = item.impact?.exposureReduction?.value
    if (exposure !== null && exposure !== undefined) {
      const direction = exposure >= 0 ? 'lower' : 'higher'
      return language === 'Hindi'
        ? `लगभग ${Math.abs(exposure).toFixed(1)}% ${direction === 'lower' ? 'कम' : 'अधिक'} मॉडल किया गया संपर्क।`
        : `About ${Math.abs(exposure).toFixed(1)}% ${direction} modelled exposure.`
    }
    const co2 = item.impact?.co2Savings?.value
    if (co2 !== null && co2 !== undefined) {
      return language === 'Hindi'
        ? `लगभग ${Math.abs(co2).toFixed(2)} kg CO₂e ${co2 < 0 ? 'अनुमानित वृद्धि' : 'बचत'}।`
        : `About ${Math.abs(co2).toFixed(2)} kg CO₂e ${co2 < 0 ? 'estimated increase' : 'saved'}.`
    }
    return benefitUnavailable
  }

  return (
    <section
      aria-labelledby="timeline-title"
      className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <h2
        className="font-display text-xl font-semibold text-ink"
        id="timeline-title"
      >
        {language === 'Hindi' ? '24 घंटे की समय-सारणी' : '24-hour timeline'}
      </h2>
      {items.length > 0 ? (
        <ol className="mt-4 space-y-3">
          {items.map((item, index) => (
            <li
              className="rounded-xl bg-canvas p-4"
              key={`${index}-${item.time}-${item.activity}`}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-forest">
                {item.time} · {item.category}
              </p>
              <h3 className="mt-1 font-semibold text-ink">{item.activity}</h3>
              <p className="mt-2 text-sm text-ink">{item.recommendedAction}</p>
              <ImpactCard
                confidence={
                  (() => {
                    const value =
                      item.impact?.exposureReduction?.confidence ??
                      item.impact?.co2Savings?.confidence
                    return value === 'live' ||
                      value === 'forecast' ||
                      value === 'profile'
                      ? value
                      : 'general'
                  })()
                }
                estimatedBenefit={benefitText(item)}
                language={language}
                limitation={
                  item.impact?.exposureReduction?.limitation ??
                  item.impact?.co2Savings?.limitation ??
                  benefitUnavailable
                }
                recommendedChange={item.recommendedAction}
                why={`${item.reason} ${whyData}`}
              />
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted">
          {language === 'Hindi'
            ? 'समय-सारणी उपलब्ध नहीं है। स्थानीय सलाह देखें और घर के अंदर सावधानियां अपनाएं।'
            : 'No schedule details were returned. Check the current advisories and use the indoor precautions below.'}
        </p>
      )}
    </section>
  )
}
