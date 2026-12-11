import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { AccessToken, RoomAgentDispatch, RoomConfiguration, TrackSource } from 'livekit-server-sdk'
import { requireAuth, verifyCsrf } from '../middleware/authMiddleware.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { AppError } from '../utils/AppError.js'

const router = Router()
const limit = rateLimit({
  windowMs: 60_000,
  limit: 4,
  keyGenerator: request => request.authUser.id,
  legacyHeaders: false,
})

router.post('/session', verifyCsrf, requireAuth, limit, asyncHandler(async (_request, response) => {
  const { GAIRA_LIVE_ENABLED, LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env
  response.set('Cache-Control', 'no-store')
  if (GAIRA_LIVE_ENABLED !== 'true' || !LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    throw new AppError(503, 'Gaira Live is not configured.')
  }
  const endpoint = new URL(LIVEKIT_URL)
  if (endpoint.protocol !== 'wss:' && !(endpoint.protocol === 'ws:' && ['localhost', '127.0.0.1'].includes(endpoint.hostname))) {
    throw new AppError(503, 'Gaira Live requires a secure connection.')
  }
  const room = `gaira-${randomUUID()}`
  const identity = `guest-${randomUUID()}`
  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, { identity, ttl: '90s' })
  token.addGrant({
    room, roomJoin: true, canSubscribe: true, canPublish: true, canPublishData: true,
    canPublishSources: [TrackSource.MICROPHONE],
  })
  token.roomConfig = new RoomConfiguration({
    emptyTimeout: 30,
    departureTimeout: 10,
    maxParticipants: 2,
    agents: [new RoomAgentDispatch({ agentName: 'campusfind-gaira' })],
  })
  response.json({ data: { url: endpoint.href, token: await token.toJwt() } })
}))

export default router
