import { z } from 'zod'
import { aiFamilyProfileSchema } from '../../../types/profile'

function stripControlCharacters(value: string): string {
  return Array.from(value, (character) => {
    const codePoint = character.codePointAt(0) ?? 0
    const isControl =
      codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f)
    const isFormatting =
      (codePoint >= 0x200b && codePoint <= 0x200f) ||
      (codePoint >= 0x202a && codePoint <= 0x202e) ||
      (codePoint >= 0x2066 && codePoint <= 0x2069)
    return isControl || isFormatting ? ' ' : character
  })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

function textSchema(maximum: number, minimum = 0) {
  return z
    .string()
    .transform(stripControlCharacters)
    .pipe(z.string().min(minimum).max(maximum))
}

const nullablePollutant = z.number().finite().nonnegative().nullable()

const locationSchema = z
  .object({
    name: textSchema(120, 1),
    country: textSchema(120),
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    timezone: textSchema(80),
  })
  .nullable()

const familyProfileSchema = aiFamilyProfileSchema.transform((profile) => ({
  ...profile,
  routine: {
    ...profile.routine,
    commuteTime: stripControlCharacters(profile.routine.commuteTime),
    usualActivityTime: stripControlCharacters(
      profile.routine.usualActivityTime,
    ),
    schoolOrOfficeTiming: stripControlCharacters(
      profile.routine.schoolOrOfficeTiming,
    ),
  },
}))

const planSummarySchema = z
  .object({
    riskLevel: z.enum(['low', 'moderate', 'high', 'very high']),
    headline: textSchema(200, 1),
    recommendations: z.array(textSchema(300, 1)).max(6),
    dataLimitations: z.array(textSchema(300, 1)).max(6),
    isFallback: z.boolean(),
  })
  .nullable()

export const chatRequestSchema = z.object({
  message: textSchema(500, 1),
  language: z.enum(['English', 'Hindi']).optional(),
  history: z
    .array(
      z.object({
        user: textSchema(500, 1),
        assistant: textSchema(2000, 1),
      }),
    )
    .max(6),
  context: z.object({
    location: locationSchema,
    currentAQI: z.number().finite().nonnegative().max(2000).nullable(),
    pollutants: z.object({
      pm2_5: nullablePollutant,
      pm10: nullablePollutant,
      nitrogenDioxide: nullablePollutant,
      ozone: nullablePollutant,
      carbonMonoxide: nullablePollutant,
      sulphurDioxide: nullablePollutant,
    }),
    forecast: z
      .array(
        z.object({
          time: textSchema(80, 1),
          pm2_5: nullablePollutant,
          europeanAqi: nullablePollutant,
          usAqi: nullablePollutant,
        }),
      )
      .max(24),
    familyProfile: familyProfileSchema.nullable(),
    currentPlan: planSummarySchema,
  }),
})

export const chatReplySchema = z.object({
  reply: textSchema(3000, 1),
  source: z.enum(['ai', 'fallback']),
})

export type ChatRequest = z.infer<typeof chatRequestSchema>
export type ChatTurn = ChatRequest['history'][number]
export type ChatReply = z.infer<typeof chatReplySchema>

/** Removes control characters before a free-text value is sent to the model. */
export function sanitizeChatText(value: string): string {
  return stripControlCharacters(value)
}
