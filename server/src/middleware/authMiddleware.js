import { timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { env } from '../config/env.js'
import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const authCookieName = 'campusfind_session'
export const csrfCookieName = 'campusfind_csrf'

export function authCookieOptions() {
  return {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api',
  }
}

export function csrfCookieOptions() {
  return {
    httpOnly: false,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api',
  }
}

export function setAuthCookie(response, token) {
  // Remove the previous auth-only cookie path before using the shared API path.
  response.clearCookie(authCookieName, { ...authCookieOptions(), path: '/api/auth' })
  response.cookie(authCookieName, token, {
    ...authCookieOptions(),
    maxAge: env.jwtCookieMaxAge,
  })
}

export function clearAuthCookies(response) {
  response.clearCookie(authCookieName, authCookieOptions())
  response.clearCookie(csrfCookieName, csrfCookieOptions())
  response.clearCookie(authCookieName, { ...authCookieOptions(), path: '/api/auth' })
  response.clearCookie(csrfCookieName, { ...csrfCookieOptions(), path: '/api/auth' })
}

export const requireAuth = asyncHandler(async (request, _response, next) => {
  const token = request.cookies?.[authCookieName]
  if (!token) throw new AppError(401, 'Authentication is required.')

  let claims
  try {
    claims = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      audience: 'campusfind-client',
      issuer: 'campusfind-api',
    })
  } catch {
    throw new AppError(401, 'Your session is invalid or has expired. Please sign in again.')
  }

  if (typeof claims === 'string' || !claims.sub || !Number.isSafeInteger(claims.sessionVersion)) {
    throw new AppError(401, 'Your session is invalid or has expired. Please sign in again.')
  }

  const user = await User.findById(claims.sub)
  if (!user || user.sessionVersion !== claims.sessionVersion) throw new AppError(401, 'Your session is no longer available. Please sign in again.')

  if (user.suspendedAt) throw new AppError(403, 'This account is suspended.')

  request.authUser = user
  next()
})

export function requireRoles(...roles) {
  return (request, _response, next) => {
    if (!request.authUser) {
      next(new AppError(401, 'Authentication is required.'))
      return
    }

    if (!roles.includes(request.authUser.role)) {
      next(new AppError(403, 'You do not have permission to perform this action.'))
      return
    }

    next()
  }
}

export function verifyCsrf(request, _response, next) {
  const cookieToken = request.cookies?.[csrfCookieName]
  const headerToken = request.get('x-csrf-token')
  const origin = request.get('origin')

  if (
    !origin
    || !env.clientOrigins.includes(origin)
    || typeof cookieToken !== 'string'
    || typeof headerToken !== 'string'
    || !/^[a-f0-9]{64}$/.test(cookieToken)
    || !/^[a-f0-9]{64}$/.test(headerToken)
    || Buffer.byteLength(cookieToken) !== Buffer.byteLength(headerToken)
    || !timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))
  ) {
    next(new AppError(403, 'The request could not be verified. Refresh the page and try again.'))
    return
  }

  next()
}
