import { z } from 'zod'

const unsafeClaim =
  /\b(?:diagnos(?:e|is|ing)|treat(?:s|ment|ing)?|cure(?:s|d)?|guarantee(?:s|d)?|will\s+(?:prevent|protect|cure|treat))\b|\bprevent(?:s|ed|ing)?\s+(?:illness|disease|infection|asthma|copd)\b|\b\d+(?:\.\d+)?\s*(?:kg|g|%|co₂e?|co2e?)\b/i

export const SustainableExplanationSchema = z
  .object({
    explanations: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            explanation: z
              .string()
              .trim()
              .min(1)
              .max(500)
              .refine(
                (value) => !unsafeClaim.test(value),
                'Avoid guaranteed, medical, or unsupported exact impact claims.',
              ),
          })
          .strict(),
      )
      .max(20),
  })
  .strict()

export const SustainableExplanationResponseSchema =
  SustainableExplanationSchema.extend({
    isFallback: z.boolean(),
    message: z.string().max(240).optional(),
  })

export type SustainableExplanation = z.infer<
  typeof SustainableExplanationSchema
>['explanations'][number]
export type SustainableExplanationResponse = z.infer<
  typeof SustainableExplanationResponseSchema
>

export const GEMINI_SUSTAINABLE_EXPLANATION_SCHEMA = {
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
