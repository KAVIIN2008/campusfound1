import { createHash, randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import User, { userRoles } from '../models/User.js'
import { authCookieOptions, clearAuthCookies, setAuthCookie } from '../middleware/authMiddleware.js'
import { createSessionToken } from './authController.js'
import { deleteAccount } from '../services/accountData.js'
import { exchangeGoogleCode } from '../services/googleIdentity.js'
import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const flowCookie = 'campusfind_google_flow'
const deleteCookie = 'campusfind_google_delete'
const options = { ...authCookieOptions(), path: '/api/auth/google' }
const flowSeconds = 600
const deletionSeconds = 180
const random = () => randomBytes(32).toString('base64url')

function seal(response, name, payload, seconds) {
  const token = jwt.sign(payload, env.jwtSecret, {
    algorithm: 'HS256', issuer: 'campusfind-api', audience: name, expiresIn: seconds,
  })
  response.cookie(name, token, { ...options, maxAge: seconds * 1000 })
}

function unseal(request, name) {
  try {
    return jwt.verify(request.cookies[name], env.jwtSecret, {
      algorithms: ['HS256'], issuer: 'campusfind-api', audience: name,
    })
  } catch {
    return null
  }
}

function privateResponse(response) {
  response.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
}

function redirect(response, path) {
  return response.redirect(303, new URL(path, env.clientUrl).href)
}

export const googleAvailability = (_request, response) => {
  privateResponse(response)
  response.json({ success: true, data: { enabled: Boolean(env.google) } })
}

export function startGoogleFlow(purpose) {
  return (request, response) => {
    privateResponse(response)
    if (!env.google) throw new AppError(503, 'Google Sign-In is unavailable.')
    const flow = { purpose, verifier: random(), nonce: random(), state: random() }
    if (purpose === 'delete') {
      const user = request.authUser
      if (!user.googleSubject || user.role === userRoles.ADMIN) throw new AppError(403, 'Google reauthentication is unavailable for this account.')
      flow.account = user.id
      flow.version = user.sessionVersion
      response.clearCookie(deleteCookie, options)
    }
    seal(response, flowCookie, flow, flowSeconds)
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    url.search = new URLSearchParams({
      client_id: env.google.clientId,
      redirect_uri: env.google.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state: flow.state,
      nonce: flow.nonce,
      code_challenge: createHash('sha256').update(flow.verifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    })
    response.json({ success: true, data: { url: url.href } })
  }
}

export const completeGoogleFlow = asyncHandler(async (request, response) => {
  privateResponse(response)
  const flow = unseal(request, flowCookie)
  const { code, state } = request.query
  if (!env.google || !flow || typeof state !== 'string' || state !== flow.state) {
    return redirect(response, '/login?google=failed')
  }
  response.clearCookie(flowCookie, options)
  const failure = flow.purpose === 'delete' ? '/account?google=failed' : '/login?google=failed'
  if (typeof code !== 'string' || !code || code.length > 4096) return redirect(response, failure)

  let identity
  try {
    identity = await exchangeGoogleCode(code, flow, env.google)
  } catch {
    return redirect(response, failure)
  }

  if (flow.purpose === 'delete') {
    const user = await User.findOne({ _id: flow.account, googleSubject: identity.sub, sessionVersion: flow.version, suspendedAt: null, role: { $ne: userRoles.ADMIN } })
    if (!user) return redirect(response, failure)
    seal(response, deleteCookie, { account: user.id, version: user.sessionVersion, subject: identity.sub }, deletionSeconds)
    return redirect(response, '/account?google=verified')
  }

  const domain = identity.email.split('@').at(-1)
  if (env.campusEmailDomains.length && (!env.campusEmailDomains.includes(domain) || identity.hd !== domain)) {
    return redirect(response, failure)
  }

  let user = await User.findOne({ googleSubject: identity.sub })
  if (!user) {
    if (await User.exists({ email: identity.email })) return redirect(response, failure)
    try {
      user = await User.create({
        email: identity.email,
        fullName: identity.name?.slice(0, 120) || 'CampusFind student',
        googleSubject: identity.sub,
        role: userRoles.STUDENT,
      })
    } catch (error) {
      if (error?.code !== 11000) throw error
      user = await User.findOne({ googleSubject: identity.sub })
    }
  }
  if (!user || user.suspendedAt || user.role === userRoles.ADMIN) return redirect(response, failure)
  setAuthCookie(response, createSessionToken(user))
  return redirect(response, '/')
})

export const deleteGoogleAccount = asyncHandler(async (request, response) => {
  privateResponse(response)
  const grant = unseal(request, deleteCookie)
  const user = request.authUser
  if (!grant || grant.account !== user.id || grant.version !== user.sessionVersion
    || grant.subject !== user.googleSubject || user.role === userRoles.ADMIN) {
    throw new AppError(403, 'Verify this Google account again before deleting it.')
  }
  await deleteAccount(user._id, { googleSubject: grant.subject, sessionVersion: grant.version, suspendedAt: null })
  response.clearCookie(deleteCookie, options)
  clearAuthCookies(response)
  response.json({ success: true, data: null })
})
