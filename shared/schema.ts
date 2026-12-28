import { z } from 'zod';

export const summarySchema = z
  .object({
    what_it_says: z.string().min(1).max(4000),
    what_you_must_do: z.array(z.string().min(1).max(600)).max(20),
    deadline: z.string().max(300).nullable(),
    amounts: z.array(z.string().max(200)).max(50),
    agency_contact: z.string().max(600).nullable(),
  })
  .strict();
export type Summary = z.infer<typeof summarySchema>;

export const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_PAGES = 10;

export const createJobSchema = z
  .object({ contentType: z.enum(ALLOWED_TYPES), size: z.number().int().positive().max(MAX_BYTES) })
  .strict();
export const jobIdSchema = z.uuid();

export const itemSchema = z.object({
  kind: z.enum(['date', 'amount', 'deadline', 'contact']),
  value: z.string(),
  raw: z.string(),
});
export type Item = z.infer<typeof itemSchema>;

export const resultSchema = z.object({
  summary: summarySchema,
  found: z.array(itemSchema),
  missing: z.array(itemSchema),
  grades: z.object({ original: z.number(), rewrite: z.number() }),
  originalText: z.string(),
  /** Where each word is on a photo, to mark it there. */
  layout: z
    .object({
      turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
      words: z.array(z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()])),
    })
    .optional(),
  /** The letter sentences each summary line came from. */
  sources: z.record(z.string(), z.array(z.string())).optional(),
  /** Figures a photo was hard to read at. */
  unsure: z.array(z.string()).optional(),
  /** Summary statements a second model reading could not support, and whether that reading ran. */
  doubts: z.array(z.string()).optional(),
  meaningChecked: z.boolean().optional(),
});
export type Result = z.infer<typeof resultSchema>;

export const STAGES = ['READING', 'MASKING', 'WRITING'] as const;
export type Stage = (typeof STAGES)[number];

export const jobViewSchema = z.object({
  status: z.enum(['CREATED', 'PROCESSING', 'SUCCEEDED', 'FAILED']),
  stage: z.enum(STAGES).optional(),
  errorCode: z.string().optional(),
  message: z.string().optional(),
  mock: z.boolean().optional(),
  result: resultSchema.optional(),
});
export type JobView = z.infer<typeof jobViewSchema>;

export const trialSchema = z.object({
  before: z.string(),
  after: z.string(),
  code: z.array(z.string()),
  reading: z.array(z.string()),
  readingRan: z.boolean(),
});
export type Trial = z.infer<typeof trialSchema>;

export const createdJobSchema = z.object({
  jobId: z.string(),
  upload: z.object({ url: z.string(), fields: z.record(z.string(), z.string()) }),
});
