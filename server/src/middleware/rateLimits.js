import { ipKeyGenerator, rateLimit } from 'express-rate-limit'

function limit(windowMs, max, options = {}) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Please try again later.' },
    ...options,
  })
}

const minute = 60_000
// All isolated Playwright browser contexts share one loopback IP.
const isolatedE2e = process.env.NODE_ENV === 'test' && process.env.CAMPUSFIND_ISOLATED_E2E === 'true'
export const csrfLimit = limit(minute, isolatedE2e ? 240 : 60)
export const registerLimit = limit(15 * minute, isolatedE2e ? 100 : 20)
export const loginIpLimit = limit(3 * minute, 60)
export const loginAccountIpLimit = limit(3 * minute, 5, {
  keyGenerator: request => JSON.stringify([ipKeyGenerator(request.ip), request.validatedBody.email]),
  skipSuccessfulRequests: true,
})
export const photoUploadLimit = limit(minute, 8, {
  keyGenerator: request => request.authUser.id,
})
export const abuseFlagLimit = limit(15 * minute, 10, {
  keyGenerator: request => request.authUser.id,
})

export const itemVisionAccountLimit = limit(60 * minute, 12, {
  keyGenerator: request => request.authUser.id,
})
export const itemVisionServiceLimit = limit(minute, 24, { keyGenerator: () => 'item-vision' })

export const publicMatchingLimit = limit(minute, 30)
