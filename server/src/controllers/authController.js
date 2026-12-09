import { deleteAccount } from '../services/accountData.js'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { env } from '../config/env.js'
import {
  clearAuthCookies,
  csrfCookieName,
  csrfCookieOptions,
  setAuthCookie,
} from '../middleware/authMiddleware.js'
import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const bcryptRounds = 12
const dummyPasswordHash = bcrypt.hash(randomBytes(32).toString('hex'), bcryptRounds)

function safeUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    authProvider: user.googleSubject ? 'google' : 'password',
    profileImageUrl: user.profileImageUrl || '',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

export function createSessionToken(user) {
  return jwt.sign({ sessionVersion: user.sessionVersion }, env.jwtSecret, {
    algorithm: 'HS256',
    subject: user.id,
    issuer: 'campusfind-api',
    audience: 'campusfind-client',
    expiresIn: env.jwtExpiresIn,
  })
}

function respondWithSession(response, user, statusCode, message) {
  const token = createSessionToken(user)
  response.set('Cache-Control', 'no-store')
  setAuthCookie(response, token)
  response.status(statusCode).json({
    success: true,
    message,
    data: { user: safeUser(user) },
  })
}

export const issueCsrfToken = (request, response) => {
  const existing = request.cookies?.[csrfCookieName]
  const csrfToken = typeof existing === 'string' && /^[a-f0-9]{64}$/.test(existing)
    ? existing
    : randomBytes(32).toString('hex')
  response.set('Cache-Control', 'no-store')
  // Remove the old auth-only CSRF cookie before setting the shared API cookie.
  response.clearCookie(csrfCookieName, { ...csrfCookieOptions(), path: '/api/auth' })
  response.cookie(csrfCookieName, csrfToken, csrfCookieOptions())
  response.json({
    success: true,
    message: 'Request verification token issued.',
    data: { csrfToken },
  })
}

export const register = asyncHandler(async (request, response) => {
  const { fullName, email, password, role } = request.validatedBody
  if (env.campusEmailDomains.length && !env.campusEmailDomains.includes(email.split('@').at(-1))) {
    throw new AppError(400, 'Use an email address from an approved campus domain.')
  }
  const existingUser = await User.exists({ email })
  if (existingUser) throw new AppError(409, 'An account with this email already exists.')

  const passwordHash = await bcrypt.hash(password, bcryptRounds)
  let user
  try {
    user = await User.create({ fullName, email, passwordHash, role })
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.email === 1 && Object.keys(error.keyPattern).length === 1) {
      throw new AppError(409, 'An account with this email already exists.')
    }
    throw error
  }
  respondWithSession(response, user, 201, 'Account created successfully.')
})

export const login = asyncHandler(async (request, response) => {
  const { email, password } = request.validatedBody
  const user = await User.findOne({ email }).select('+passwordHash')
  const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? await dummyPasswordHash)

  if (!user?.passwordHash || !passwordMatches) throw new AppError(401, 'Email or password is incorrect.')

  if (user.suspendedAt) throw new AppError(403, 'This account is suspended.')
  respondWithSession(response, user, 200, 'Signed in successfully.')
})

export const getCurrentUser = (request, response) => {
  response.set('Cache-Control', 'no-store')
  response.json({
    success: true,
    message: 'Authenticated profile retrieved.',
    data: { user: safeUser(request.authUser) },
  })
}

export const logout = asyncHandler(async (request, response) => {
  await User.updateOne({ _id: request.authUser._id }, { $inc: { sessionVersion: 1 } }, { timestamps: false })
  clearAuthCookies(response)
  response.json({
    success: true,
    message: 'Signed out on all devices.',
    data: null,
  })
})


export const deleteOwnAccount = asyncHandler(async (request, response) => {
  if (request.authUser.role === 'ADMIN') throw new AppError(403, 'Contact another administrator to remove this account.')
  const user = await User.findById(request.authUser._id).select('+passwordHash')
  if (!user?.passwordHash || !await bcrypt.compare(request.validatedBody.password, user.passwordHash)) {
    throw new AppError(401, 'The password is incorrect.')
  }
  await deleteAccount(user._id, { passwordHash: user.passwordHash })
  clearAuthCookies(response)
  response.json({ success: true, data: null })
})
