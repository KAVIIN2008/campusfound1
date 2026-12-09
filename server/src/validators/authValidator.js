import { z } from 'zod'
import { userRoles } from '../models/User.js'

export const fitsBcryptPassword = value => Buffer.byteLength(value, 'utf8') <= 72
export const bcryptPasswordLimitMessage = 'Password must be at most 72 UTF-8 bytes.'

const publicRoles = [userRoles.STUDENT, userRoles.FACULTY]

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128).refine(fitsBcryptPassword, bcryptPasswordLimitMessage),
  role: z.enum(publicRoles),
}).strict()

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
}).strict()

export const verifyEmailSchema = loginSchema.extend({
  code: z.string().regex(/^[a-f0-9]{64}$/),
}).strict()

export const deleteAccountSchema = loginSchema.pick({ password: true }).strict()
