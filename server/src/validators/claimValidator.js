import { z } from 'zod'

export const claimSubmissionSchema = z.object({
  proof: z.string().trim().min(10).max(600),
  shareEmail: z.boolean().default(false),
}).strict()

export const claimQuestionSchema = z.object({
  question: z.string().trim().min(5).max(300),
}).strict()

export const claimAnswerSchema = z.object({
  answer: z.string().trim().min(3).max(600),
}).strict()

export const claimApprovalSchema = z.object({
  shareEmail: z.boolean().default(false),
}).strict()
