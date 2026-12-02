import { z } from 'zod';
import { ValidationError } from '@vexeviet/common';
import type { Request, Response, NextFunction } from 'express';

const placeCategoryEnum = z.enum(['landmark', 'beach', 'food', 'culture', 'nature']);
const localTransportEnum = z.enum(['walk', 'motorbike', 'car4', 'car7', 'bus']);

export const travelAnalyzeRequestSchema = z
  .object({
    origin: z
      .string()
      .trim()
      .max(120, 'Origin must not exceed 120 characters')
      .optional()
      .nullable(),
    destination: z
      .string({ required_error: 'Destination is required' })
      .trim()
      .min(1, 'Destination is required')
      .max(120, 'Destination must not exceed 120 characters'),
    departureDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'departureDate must follow YYYY-MM-DD format')
      .optional()
      .nullable(),
    departurePoint: z.object({
      label: z.string().trim().min(1, 'Departure point label is required').max(240),
      lat: z.number().finite().min(-90).max(90),
      lng: z.number().finite().min(-180).max(180),
    }),
    dayCount: z.number().int().min(1, 'dayCount must be between 1 and 5').max(5),
    localTransportId: localTransportEnum,
    userPreference: z
      .string()
      .trim()
      .max(300, 'userPreference must not exceed 300 characters')
      .optional()
      .nullable(),
    selectedPlaces: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          name: z.string().trim().min(1).max(160),
          category: placeCategoryEnum.default('landmark'),
          description: z.string().trim().max(400).optional(),
          cost: z.number().finite().min(0).max(50_000_000),
          durationHours: z.number().finite().min(0.25).max(12),
          bestTime: z.string().trim().max(40).optional(),
          lat: z.number().finite().min(-90).max(90),
          lng: z.number().finite().min(-180).max(180),
          selectedActivities: z.array(z.string().trim().min(1).max(120)).max(10).optional(),
        })
      )
      .min(2, 'Please select at least 2 places to analyze')
      .max(15, 'At most 15 places can be analyzed at once'),
    dayPlans: z
      .array(
        z.object({
          day: z.number().int().min(1).max(5),
          startTime: z
            .string()
            .trim()
            .regex(/^\d{2}:\d{2}$/, 'startTime must follow HH:MM format'),
          placeIds: z.array(z.string().trim().min(1).max(80)).max(15),
        })
      )
      .max(5)
      .optional(),
  })
  .strict();

export const travelAskRequestSchema = z
  .object({
    question: z
      .string({ required_error: 'Question is required' })
      .trim()
      .min(3, 'Câu hỏi cần ít nhất 3 ký tự')
      .max(400, 'Câu hỏi tối đa 400 ký tự'),
    destination: z
      .string({ required_error: 'Destination is required' })
      .trim()
      .min(1, 'Destination is required')
      .max(120),
    origin: z.string().trim().max(120).optional().nullable(),
    departureDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'departureDate must follow YYYY-MM-DD format')
      .optional()
      .nullable(),
  })
  .strict();

const costRangeSchema = z.object({
  min: z.number().finite().min(0),
  max: z.number().finite().min(0),
});

export const geminiOutputSchema = z.object({
  routeExplanation: z.string().trim().min(1).max(1200),
  transportTips: z.string().trim().min(1).max(1000),
  days: z.array(
    z.object({
      day: z.number().int().min(1).max(5),
      title: z.string().trim().min(1).max(160),
      summary: z.string().trim().min(1).max(600),
    })
  ),
  stops: z.array(
    z.object({
      placeId: z.string().trim().min(1),
      suggestedTimeSlot: z.string().trim().min(1).max(60),
      servicesCost: costRangeSchema,
      activityNote: z.string().trim().max(400),
      transportNote: z.string().trim().max(300),
    })
  ),
  busRouteReasons: z
    .array(
      z.object({
        refId: z.string().trim().min(1),
        reason: z.string().trim().min(1).max(240),
      })
    )
    .optional(),
});

export type GeminiEnrichmentOutput = z.infer<typeof geminiOutputSchema>;

export const geminiAskOutputSchema = z.object({
  answer: z.string().trim().min(1).max(1600),
  keyTakeaways: z.array(z.string().trim().min(1).max(240)).max(5),
  usedRefIds: z.array(z.string().trim().min(1).max(20)).max(12).optional(),
  suggestedFollowUps: z.array(z.string().trim().min(1).max(140)).max(3),
});

export type GeminiAskOutput = z.infer<typeof geminiAskOutputSchema>;

export const GEMINI_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    routeExplanation: {
      type: 'string',
      description:
        'Vietnamese explanation (2-4 sentences) grounded in retrieved knowledge docs (may reference [DOC-1], [DOC-2]) and user preferences.',
    },
    transportTips: {
      type: 'string',
      description: 'Practical Vietnamese tips for the chosen local transport in this destination.',
    },
    days: {
      type: 'array',
      description: 'One summary object per planned day.',
      items: {
        type: 'object',
        properties: {
          day: { type: 'integer' },
          title: { type: 'string' },
          summary: { type: 'string' },
        },
        required: ['day', 'title', 'summary'],
      },
    },
    stops: {
      type: 'array',
      description: 'Enrichment details for each stop in the exact placeId set provided in input.',
      items: {
        type: 'object',
        properties: {
          placeId: { type: 'string' },
          suggestedTimeSlot: { type: 'string' },
          servicesCost: {
            type: 'object',
            properties: {
              min: { type: 'integer' },
              max: { type: 'integer' },
            },
            required: ['min', 'max'],
          },
          activityNote: { type: 'string' },
          transportNote: { type: 'string' },
        },
        required: ['placeId', 'suggestedTimeSlot', 'servicesCost', 'activityNote', 'transportNote'],
      },
    },
    busRouteReasons: {
      type: 'array',
      description: 'Optional short Vietnamese recommendation reasons for live VeXeViet bus routes ([BUS-1], etc.) provided in ragContext.',
      items: {
        type: 'object',
        properties: {
          refId: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['refId', 'reason'],
      },
    },
  },
  required: ['routeExplanation', 'transportTips', 'days', 'stops'],
};

export const GEMINI_ASK_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    answer: {
      type: 'string',
      description: 'Concise, accurate Vietnamese answer grounded strictly in the provided RAG context, citing [DOC-x] or [BUS-x] inline where helpful.',
    },
    keyTakeaways: {
      type: 'array',
      description: '2 to 4 actionable Vietnamese bullet takeaways.',
      items: { type: 'string' },
    },
    usedRefIds: {
      type: 'array',
      description: 'List of refIds from ragContext actually used (e.g. ["DOC-1", "BUS-1"]).',
      items: { type: 'string' },
    },
    suggestedFollowUps: {
      type: 'array',
      description: '2 to 3 short Vietnamese follow-up questions the traveler might ask next.',
      items: { type: 'string' },
    },
  },
  required: ['answer', 'keyTakeaways', 'suggestedFollowUps'],
};

function createBodyValidator<T>(
  schema: z.ZodType<T>,
  fallbackMessage: string
): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      next(new ValidationError(details[0]?.message || fallbackMessage, details));
      return;
    }

    req.body = parsed.data;
    next();
  };
}

export const validateTravelAnalyze = createBodyValidator(
  travelAnalyzeRequestSchema,
  'Invalid travel analysis request'
);

export const validateTravelAsk = createBodyValidator(
  travelAskRequestSchema,
  'Invalid travel RAG question'
);
