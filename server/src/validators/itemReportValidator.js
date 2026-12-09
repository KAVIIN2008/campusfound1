export const maxPublicReportPage = 100

import { z } from 'zod'

export const createItemReportSchema = z.object({
  type: z.enum(['LOST', 'FOUND']),
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().min(3).max(1000),
  location: z.string().trim().min(2).max(160),
  reportedAt: z.string().datetime().optional(),
  photoId: z.string().length(24).regex(/^[a-f0-9]+$/i).optional(),
}).strict()

export const updateItemReportStatusSchema = z.object({
  status: z.enum(['OPEN', 'HANDED_OVER', 'RETURNED']),
}).strict()

const positiveQueryInteger = (maximum, fallback) => z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be a positive whole number.')
  .default(String(fallback))
  .transform(Number)
  .pipe(z.number().int().max(maximum))

export const publicItemReportQuerySchema = z.object({
  type: z.enum(['LOST', 'FOUND']),
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  page: positiveQueryInteger(maxPublicReportPage, 1),
  limit: positiveQueryInteger(50, 12),
}).strict().transform((query) => ({
  ...query,
  search: query.search || undefined,
  category: query.category || undefined,
}))
