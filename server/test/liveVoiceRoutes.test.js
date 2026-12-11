import assert from 'node:assert/strict'
import { test } from 'node:test'
import jwt from 'jsonwebtoken'
import { TokenVerifier } from 'livekit-server-sdk'
import request from 'supertest'

test('Gaira session requires the signed-in origin and issues a short-lived microphone room token with agent dispatch', async t => {
  const origin = 'http://127.0.0.1:5173'
  const apiKey = 'synthetic-livekit-key'
  const apiSecret = 'synthetic-livekit-secret-only-for-tests'
  const jwtSecret = 'synthetic-app-jwt-secret-only-for-tests'
  Object.assign(process.env, {
    NODE_ENV: 'test',
    CLIENT_URL: origin,
    MONGODB_URI: 'mongodb://127.0.0.1/campusfind_test',
    JWT_SECRET: jwtSecret,
    GAIRA_LIVE_ENABLED: 'true',
    LIVEKIT_URL: 'wss://gaira-test.example',
    LIVEKIT_API_KEY: apiKey,
    LIVEKIT_API_SECRET: apiSecret,
  })
  const { default: app } = await import('../src/app.js')
  const { default: User } = await import('../src/models/User.js')
  t.mock.method(User, 'findById', async () => ({ id: 'test-user', sessionVersion: 0 }))
  const session = jwt.sign({ sessionVersion: 0 }, jwtSecret, {
    subject: 'test-user', issuer: 'campusfind-api', audience: 'campusfind-client', expiresIn: '1m',
  })
  const post = () => request(app).post('/api/assistant/live/session').set('Origin', origin)
  const csrf = 'synthetic-csrf'
  const cookies = [`campusfind_csrf=${csrf}`, `campusfind_session=${session}`]

  await post().set('Cookie', cookies).expect(403)
  await post().set('Cookie', cookies[0]).set('X-CSRF-Token', csrf).expect(401)
  await post().set('Origin', 'http://localhost:5173').set('Cookie', cookies).set('X-CSRF-Token', csrf).expect(403)
  const { body: { data }, headers } = await post().set('Cookie', cookies).set('X-CSRF-Token', csrf).expect(200)
  assert.equal(headers['cache-control'], 'no-store')
  assert.equal(data.url, 'wss://gaira-test.example/')
  const claims = await new TokenVerifier(apiKey, apiSecret).verify(data.token)
  assert.match(claims.video.room, /^gaira-/)
  assert.equal(claims.video.roomJoin, true)
  assert.equal(claims.video.canSubscribe, true)
  assert.deepEqual(claims.video.canPublishSources, ['microphone'])
  assert.equal(claims.roomConfig.agents[0].agentName, 'campusfind-gaira')
  assert.equal(jwt.decode(data.token).exp - jwt.decode(data.token).nbf, 90)
})
