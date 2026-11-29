import { RISK_THRESHOLDS } from '../config/riskConfig'
import type { ChatRequest } from '../server/ai/schemas/chatSchema'

type Language = 'English' | 'Hindi'
type ForecastReading = ChatRequest['context']['forecast'][number]

/**
 * Produces a short, context-grounded template reply when Gemini is unavailable.
 */
export function createChatFallback(input: ChatRequest): string {
  const language = replyLanguage(input)
  const text = input.message.toLowerCase()

  if (
    /(can't breathe|cannot breathe|difficulty breathing|shortness of breath|chest pain|severe symptoms|emergency|सांस नहीं|सांस लेने में|सीने में दर्द|आपात)/i.test(
      input.message,
    )
  ) {
    return language === 'Hindi'
      ? 'यदि गंभीर लक्षण हैं या सांस लेने में कठिनाई हो रही है, तो तुरंत डॉक्टर या स्थानीय आपातकालीन सेवाओं से संपर्क करें।'
      : 'For severe symptoms or trouble breathing, contact a doctor or local emergency services now.'
  }
  if (/(mask|n95|n-95|respirator|मास्क)/i.test(text)) {
    return withCurrentData(
      language === 'Hindi'
        ? 'कणों के लिए ठीक से फिट किया गया N95 प्रकार का रेस्पिरेटर उपयोगी हो सकता है; सही फिट और लगातार उपयोग महत्वपूर्ण हैं। यह सुरक्षा की गारंटी नहीं है। स्थानीय आधिकारिक सलाह मानें।'
        : 'A well-fitting N95-type respirator may help filter particles; fit and consistent use matter. It cannot guarantee protection. Follow local official advice.',
      input,
      language,
    )
  }
  if (/(purifier|air filter|filter|प्यूरीफायर|फ़िल्टर|फिल्टर)/i.test(text)) {
    return withCurrentData(
      language === 'Hindi'
        ? 'यदि उपलब्ध हो, तो कमरे के आकार के अनुरूप HEPA फ़िल्टर वाला प्यूरीफायर उस कमरे में चलाएं जहाँ घर के लोग अधिक समय बिताते हैं। निर्माता के निर्देशों के अनुसार फ़िल्टर बदलें; परिणाम अलग-अलग हो सकते हैं।'
        : 'If available, run a room-appropriate HEPA-filter air purifier where household members spend the most time. Change filters as directed by the manufacturer; results vary.',
      input,
      language,
    )
  }
  if (
    /(best time|when.*(walk|go out|outside|exercise)|time.*(walk|go out|outside|exercise)|कब.*(बाहर|टहल|चलने)|सबसे अच्छा समय|टहलने का समय|बाहर जाने का समय)/i.test(
      text,
    )
  ) {
    return bestTimeReply(input, language)
  }
  if (/(safe|go out|outside|school|commute|बाहर जाना|स्कूल|सुरक्षित)/i.test(text)) {
    return outdoorReply(input, language)
  }
  return withCurrentData(
    language === 'Hindi'
      ? 'उपलब्ध हवा की गुणवत्ता और पूर्वानुमान देखें, अनावश्यक बाहरी समय घटाएं, और स्थानीय आधिकारिक सलाह मानें। निजी चिकित्सा निर्णयों के लिए योग्य स्वास्थ्य पेशेवर से बात करें।'
      : 'Check the supplied air-quality readings and forecast, reduce unnecessary outdoor time, and follow local official advisories. Consult a qualified healthcare professional for personal medical decisions.',
    input,
    language,
  )
}

function outdoorReply(input: ChatRequest, language: Language): string {
  const pm25 = input.context.pollutants.pm2_5
  const aqi = input.context.currentAQI
  const high =
    (pm25 !== null && pm25 >= RISK_THRESHOLDS.pm25High) ||
    (aqi !== null && aqi >= RISK_THRESHOLDS.aqIHigh)
  const relativelyLow =
    pm25 !== null && pm25 <= 15 && (aqi === null || aqi <= 50)

  if (language === 'Hindi') {
    if (pm25 === null && aqi === null) {
      return 'वर्तमान AQI और PM2.5 उपलब्ध नहीं हैं, इसलिए बाहर जाने की स्थिति का अनुमान नहीं लगाया जा सकता। स्थानीय आधिकारिक सलाह देखें और सावधानी बरतें।'
    }
    if (high) {
      return withCurrentData(
        'दिए गए वर्तमान स्तर ऊँचे हैं। गैर-ज़रूरी बाहरी गतिविधि टालें या कम करें और घर के अंदर विकल्प चुनें। यह सुरक्षा का आकलन नहीं है; स्थानीय आधिकारिक सलाह मानें।',
        input,
        language,
      )
    }
    if (relativelyLow) {
      return withCurrentData(
        'दिए गए वर्तमान PM2.5 स्तर अपेक्षाकृत कम हैं, लेकिन इससे हवा सुरक्षित होने की गारंटी नहीं मिलती। बाहर जाने से पहले स्थानीय सलाह और पूर्वानुमान देखें।',
        input,
        language,
      )
    }
    return withCurrentData(
      'दिए गए वर्तमान स्तर स्पष्ट रूप से कम नहीं हैं। बाहरी समय सीमित रखें, स्थिति बदलने पर ध्यान दें, और स्थानीय आधिकारिक सलाह मानें।',
      input,
      language,
    )
  }

  if (pm25 === null && aqi === null) {
    return 'Current AQI and PM2.5 are unavailable, so I cannot assess the supplied outdoor conditions. Check local official advisories and take precautions.'
  }
  if (high) {
    return withCurrentData(
      'The supplied current levels are elevated. Postpone or reduce nonessential outdoor activity and consider an indoor alternative. This is not a safety guarantee; follow local official advisories.',
      input,
      language,
    )
  }
  if (relativelyLow) {
    return withCurrentData(
      'The supplied current PM2.5 is relatively lower, but that does not guarantee safe air. Check local advisories and the forecast before going out.',
      input,
      language,
    )
  }
  return withCurrentData(
    'The supplied current levels are not clearly low. Limit outdoor time when practical, monitor changing conditions, and follow local official advisories.',
    input,
    language,
  )
}

function bestTimeReply(input: ChatRequest, language: Language): string {
  const forecast = input.context.forecast
  const pmReadings = forecast.filter((item) => item.pm2_5 !== null)
  const selected =
    pmReadings.length > 0
      ? lowestBy(pmReadings, (reading) => reading.pm2_5)
      : lowestBy(
          forecast.filter(
            (item) => item.usAqi !== null || item.europeanAqi !== null,
          ),
          aqiValue,
        )

  if (!selected) {
    return language === 'Hindi'
      ? 'अगले 24 घंटे का उपयोगी पूर्वानुमान उपलब्ध नहीं है। सुरक्षित समय का अनुमान नहीं लगाया जा सकता; स्थानीय सलाह देखें।'
      : 'A usable next-24-hour forecast is unavailable, so I cannot identify a lower-pollution time. Check local official advisories.'
  }

  const selectedAqi = selected.usAqi ?? selected.europeanAqi
  const hazardous =
    (selected.pm2_5 !== null && selected.pm2_5 >= 250) ||
    (selectedAqi !== null && selectedAqi >= 301)
  if (hazardous) {
    return language === 'Hindi'
      ? `पूर्वानुमान में ${selected.time} पर भी स्थिति गंभीर दिखाई गई है${selected.pm2_5 === null ? '' : ` (PM2.5 ${selected.pm2_5} µg/m³)`}। इसे बाहर जाने का सुझाया समय न मानें; गैर-ज़रूरी गतिविधि टालें और स्थानीय सलाह मानें।`
      : `The supplied forecast still shows hazardous conditions at ${selected.time}${selected.pm2_5 === null ? '' : ` (PM2.5 ${selected.pm2_5} µg/m³)`}. Do not treat this as an outdoor recommendation; postpone nonessential activity and follow local advisories.`
  }

  const value =
    selected.pm2_5 === null
      ? language === 'Hindi'
        ? `पूर्वानुमान में ${selected.time} पर AQI अपेक्षाकृत कम है (${selectedAqi}).`
        : `The forecast has a relatively lower AQI at ${selected.time} (${selectedAqi}).`
      : language === 'Hindi'
        ? `दिए गए पूर्वानुमान में सबसे कम PM2.5 ${selected.time} पर ${selected.pm2_5} µg/m³ है.`
        : `The lowest supplied forecast PM2.5 is ${selected.pm2_5} µg/m³ at ${selected.time}.`
  const caution =
    language === 'Hindi'
      ? ' यह केवल पूर्वानुमान की तुलना है, सुरक्षित होने की गारंटी नहीं। स्थानीय सलाह देखें।'
      : ' This is only a comparison within the supplied forecast, not a safety guarantee. Check local advisories.'
  return value + caution
}

function withCurrentData(
  reply: string,
  input: ChatRequest,
  language: Language,
): string {
  const parts: string[] = []
  const pm25 = input.context.pollutants.pm2_5
  if (pm25 !== null) parts.push(`PM2.5 ${pm25} µg/m³`)
  if (input.context.currentAQI !== null)
    parts.push(`AQI ${input.context.currentAQI}`)
  if (parts.length === 0) return reply
  const prefix =
    language === 'Hindi'
      ? 'दिए गए वर्तमान रीडिंग: '
      : 'Supplied current readings: '
  return `${prefix}${parts.join(', ')}. ${reply}`
}

function replyLanguage(input: ChatRequest): Language {
  if (input.language) return input.language
  const profileLanguage = input.context.familyProfile?.preferences.language
  if (profileLanguage) return profileLanguage
  return /[\u0900-\u097f]/.test(input.message) ? 'Hindi' : 'English'
}

function lowestBy<T extends ForecastReading>(
  readings: T[],
  value: (reading: T) => number | null,
): T | null {
  return (
    readings
      .filter((reading) => value(reading) !== null)
      .sort(
        (left, right) => (value(left) ?? Infinity) - (value(right) ?? Infinity),
      )[0] ?? null
  )
}

function aqiValue(reading: ForecastReading): number | null {
  return reading.usAqi ?? reading.europeanAqi
}
