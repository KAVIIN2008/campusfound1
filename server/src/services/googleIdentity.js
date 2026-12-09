import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'

const issuer = 'https://accounts.google.com'
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 5000 })
const identitySchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  email_verified: z.literal(true),
  name: z.string().trim().max(500).optional(),
  hd: z.string().optional(),
  nonce: z.string(),
})

export async function verifyGoogleIdentity(token, clientId, nonce, resolveKey = keys) {
  const { payload } = await jwtVerify(token, resolveKey, {
    issuer: [issuer, 'accounts.google.com'],
    audience: clientId,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'sub'],
    maxTokenAge: '10 minutes',
  })
  const identity = identitySchema.parse(payload)
  const domain = identity.email.split('@').at(-1)
  if (payload.aud !== clientId || (payload.azp !== undefined && payload.azp !== clientId)
    || identity.nonce !== nonce || (domain !== 'gmail.com' && identity.hd !== domain)) {
    throw new Error('Google identity claims are invalid.')
  }
  return identity
}

export async function exchangeGoogleCode(code, flow, configuration, request = fetch) {
  const response = await request('https://oauth2.googleapis.com/token', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: flow.verifier,
      client_id: configuration.clientId,
      client_secret: configuration.clientSecret,
      redirect_uri: configuration.redirectUri,
    }),
  })
  if (!response.ok) throw new Error('Google token exchange failed.')
  const { id_token: token } = await response.json()
  if (typeof token !== 'string' || token.length > 16_384) throw new Error('Google did not return an identity token.')
  return verifyGoogleIdentity(token, configuration.clientId, flow.nonce)
}
