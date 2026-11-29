import { describe, expect, it } from 'vitest'
import { chatRequestSchema } from '../server/ai/schemas/chatSchema'
import type { ChatRequest } from '../server/ai/schemas/chatSchema'
import { createChatFallback } from './chatFallback'

const requestBase = chatRequestSchema.parse({
  message: 'Is it safe to go out?',
  language: 'English',
  history: [],
  context: {
    location: null,
    currentAQI: 180,
    pollutants: {
      pm2_5: 92,
      pm10: null,
      nitrogenDioxide: null,
      ozone: null,
      carbonMonoxide: null,
      sulphurDioxide: null,
    },
    forecast: [],
    familyProfile: null,
    currentPlan: null,
  },
})

function request(
  message: string,
  updates: Partial<ChatRequest> = {},
): ChatRequest {
  return { ...requestBase, message, ...updates }
}

describe('grounded chat fallback', () => {
  it('advises urgent help for severe symptoms', () => {
    expect(createChatFallback(request('I have chest pain'))).toContain(
      'contact a doctor or local emergency services now',
    )
  })

  it('gives cautious mask guidance and includes supplied current readings', () => {
    const reply = createChatFallback(request('Which N95 mask should I use?'))

    expect(reply).toContain('PM2.5 92 µg/m³')
    expect(reply).toContain('well-fitting N95-type respirator')
    expect(reply).toContain('cannot guarantee protection')
  })

  it('gives purifier guidance without asserting an exact reduction', () => {
    const reply = createChatFallback(request('How should I use a purifier?'))

    expect(reply).toContain('HEPA-filter air purifier')
    expect(reply).toContain('results vary')
    expect(reply).not.toMatch(/\d+%/)
  })

  it('selects the lowest PM2.5 in the supplied forecast', () => {
    const reply = createChatFallback(
      request('What is the best time for a walk?', {
        context: {
          ...requestBase.context,
          forecast: [
            { time: '07:00', pm2_5: 85, europeanAqi: null, usAqi: null },
            { time: '13:00', pm2_5: 34, europeanAqi: null, usAqi: null },
            { time: '19:00', pm2_5: 110, europeanAqi: null, usAqi: null },
          ],
        },
      }),
    )

    expect(reply).toContain(
      'lowest supplied forecast PM2.5 is 34 µg/m³ at 13:00',
    )
    expect(reply).toContain('not a safety guarantee')
  })

  it('does not recommend an outdoor time when every forecast period is hazardous', () => {
    const reply = createChatFallback(
      request('When should I go outside?', {
        context: {
          ...requestBase.context,
          forecast: [
            { time: '08:00', pm2_5: 300, europeanAqi: null, usAqi: 400 },
            { time: '14:00', pm2_5: 280, europeanAqi: null, usAqi: 350 },
          ],
        },
      }),
    )

    expect(reply).toContain('hazardous conditions at 14:00')
    expect(reply).toContain('Do not treat this as an outdoor recommendation')
  })

  it('uses AQI when forecast PM2.5 is missing', () => {
    const reply = createChatFallback(
      request('Best time for a walk?', {
        context: {
          ...requestBase.context,
          forecast: [
            { time: '09:00', pm2_5: null, europeanAqi: 70, usAqi: null },
            { time: '15:00', pm2_5: null, europeanAqi: 35, usAqi: null },
          ],
        },
      }),
    )

    expect(reply).toContain('relatively lower AQI at 15:00 (35)')
  })

  it('explains when current readings or a usable forecast are missing', () => {
    const noCurrentData = createChatFallback(
      request('Is it safe to go out?', {
        context: {
          ...requestBase.context,
          currentAQI: null,
          pollutants: { ...requestBase.context.pollutants, pm2_5: null },
        },
      }),
    )
    const noForecast = createChatFallback(
      request('When is the best time to go outside?'),
    )

    expect(noCurrentData).toContain('Current AQI and PM2.5 are unavailable')
    expect(noForecast).toContain('forecast is unavailable')
  })

  it('replies in Hindi when requested', () => {
    const reply = createChatFallback(
      request('क्या बाहर जाना सुरक्षित है?', {
        language: 'Hindi',
        context: {
          ...requestBase.context,
          currentAQI: 40,
          pollutants: { ...requestBase.context.pollutants, pm2_5: 12 },
        },
      }),
    )

    expect(reply).toContain('दिए गए वर्तमान PM2.5 स्तर अपेक्षाकृत कम हैं')
    expect(reply).toContain('हवा सुरक्षित होने की गारंटी नहीं')
  })
})
