import { bcryptPasswordLimitMessage, fitsBcryptPassword } from '../validators/authValidator.js'
import bcrypt from 'bcrypt'
import { z } from 'zod'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import User from '../models/User.js'

const adminSchema = z.object({
  ADMIN_FULL_NAME: z.string().trim().min(2).max(120),
  ADMIN_EMAIL: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  ADMIN_PASSWORD: z.string().min(12).max(128).refine(fitsBcryptPassword, bcryptPasswordLimitMessage),
})

const input = adminSchema.safeParse({
  ADMIN_FULL_NAME: process.env.ADMIN_FULL_NAME,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
})

if (!input.success) {
  const missingOrInvalid = input.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`)
  console.error(`Admin provisioning values are missing or invalid:\n${missingOrInvalid.join('\n')}`)
  process.exitCode = 1
} else {
  try {
    await connectDatabase()
    const existingUser = await User.exists({ email: input.data.ADMIN_EMAIL })
    if (existingUser) {
      throw new Error('An account with the requested admin email already exists.')
    }

    await User.create({
      fullName: input.data.ADMIN_FULL_NAME,
      email: input.data.ADMIN_EMAIL,
      passwordHash: await bcrypt.hash(input.data.ADMIN_PASSWORD, 12),
      role: 'ADMIN',
    })
    console.info('Admin account provisioned.')
  } catch (error) {
    console.error('Admin account provisioning failed.', error.message)
    process.exitCode = 1
  } finally {
    await disconnectDatabase()
  }
}
