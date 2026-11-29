import { z } from 'zod'

const unsafeHealthClaim =
  /\b(?:diagnos(?:e|is|ing)|treat(?:s|ment|ing)?|cure(?:s|d)?|guarantee(?:s|d)?|will\s+(?:prevent|protect|cure|treat))\b|\bprevent(?:s|ed|ing)?\s+(?:illness|disease|infection|asthma|copd)\b/i

export const IndoorExplanationSchema = z
  .object({
    explanations: z
      .array(
        z
          .object({
            id: z.string().min(1).max(80),
            explanation: z
              .string()
              .trim()
              .min(1)
              .max(500)
              .refine(
                (value) => !unsafeHealthClaim.test(value),
                'Explanations must not include medical or guaranteed health claims.',
              ),
          })
          .strict(),
      )
      .max(20),
  })
  .strict()

export const IndoorExplanationResponseSchema = IndoorExplanationSchema.extend({
  isFallback: z.boolean(),
  message: z.string().max(240).optional(),
})

export type IndoorExplanation = z.infer<
  typeof IndoorExplanationSchema
>['explanations'][number]
export type IndoorExplanationResponse = z.infer<
  typeof IndoorExplanationResponseSchema
>

export const GEMINI_INDOOR_EXPLANATION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    explanations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          explanation: { type: 'STRING' },
        },
        required: ['id', 'explanation'],
      },
    },
  },
  required: ['explanations'],
} as const
