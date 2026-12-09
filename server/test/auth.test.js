import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import request from 'supertest'

process.env.NODE_ENV = 'test'
process.env.CLIENT_URL = 'http://localhost:5173'
process.env.CLIENT_URLS = 'http://localhost:4173'
process.env.JWT_SECRET = 'test-only-secret-with-more-than-thirty-two-characters'
process.env.JWT_EXPIRES_IN = '1h'
process.env.PORT = '5000'
process.env.GOOGLE_CLIENT_ID = 'test-google-client'
process.env.GOOGLE_CLIENT_SECRET = 'test-fixture-secret'
process.env.ITEM_VISION_API_KEY = 'fixture-vision-key'

let app
let User
let ItemReport
let ItemPhoto
let mongoServer
let connectDatabase
let disconnectDatabase

const origin = process.env.CLIENT_URL
const student = {
  fullName: 'Campus Student',
  email: 'student@example.com',
  password: 'secure-password-123',
  role: 'STUDENT',
}

async function getCsrfToken(agent) {
  const response = await agent.get('/api/auth/csrf').set('Origin', origin).expect(200)
  return response.body.data.csrfToken
}

function postWithCsrf(agent, path, body, token) {
  return agent
    .post(path)
    .set('Origin', origin)
    .set('X-CSRF-Token', token)
    .send(body)
}

async function registerUser(agent, details, token) {
  return postWithCsrf(agent, '/api/auth/register', details, token).expect(201)
}

before(async () => {
  delete process.env.CAMPUS_EMAIL_DOMAINS
  mongoServer = await MongoMemoryReplSet.create({ replSet: { args: ['--nounixsocket'], count: 1 } })
  process.env.MONGODB_URI = mongoServer.getUri()

  ;({ default: app } = await import('../src/app.js'))
  ;({ default: User } = await import('../src/models/User.js'))
  ;({ default: ItemReport } = await import('../src/models/ItemReport.js'))
  ;({ default: ItemPhoto } = await import('../src/models/ItemPhoto.js'))
  ;({ connectDatabase, disconnectDatabase } = await import('../src/config/db.js'))
  await connectDatabase()
  await User.init()
  await ItemReport.init()
  await ItemPhoto.init()
  await (await import('../src/models/ReportFlag.js')).default.init()
})

after(async () => {
  await disconnectDatabase?.()
  await mongoServer?.stop()
})

test('health endpoint uses Helmet and allows the configured credentialed client origin', async () => {
  const response = await request(app)
    .get('/api/health')
    .set('Origin', origin)
    .expect(200)

  assert.equal(response.body.success, true)
  assert.equal(response.headers['access-control-allow-origin'], origin)
  assert.equal(response.headers['access-control-allow-credentials'], 'true')
  assert.equal(response.headers['x-content-type-options'], 'nosniff')
})

test('requires CSRF verification and rejects ADMIN self-registration', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)

  await agent.post('/api/auth/register')
    .set('Origin', origin)
    .send({ ...student, role: 'ADMIN' })
    .expect(403)

  await postWithCsrf(agent, '/api/auth/register', { ...student, role: 'ADMIN' }, csrfToken)
    .expect(400)
})

test('registers students with a hashed password and HttpOnly cookie session', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)

  const response = await registerUser(agent, student, csrfToken)

  assert.equal(response.body.success, true)
  assert.equal(response.body.data.user.role, 'STUDENT')
  assert.equal(response.body.data.user.email, student.email)
  assert.equal('passwordHash' in response.body.data.user, false)
  assert.equal('token' in response.body.data, false)
  assert.match(response.headers['set-cookie'].join(';'), /campusfind_session=.*HttpOnly/)
  assert.match(response.headers['set-cookie'].join(';'), /SameSite=Lax/)

  const storedUser = await User.findOne({ email: student.email }).select('+passwordHash')
  assert.notEqual(storedUser.passwordHash, student.password)
  assert.equal(await (await import('bcrypt')).default.compare(student.password, storedUser.passwordHash), true)
})

test('rejects duplicate email registration', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)

  const response = await postWithCsrf(agent, '/api/auth/register', student, csrfToken)
    .expect(409)

  assert.equal(response.body.success, false)
  assert.match(response.body.message, /already exists/i)
})

test('logs in, returns the authenticated profile role, and rejects bad credentials', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)

  await postWithCsrf(agent, '/api/auth/login', {
    email: 'unknown@example.com',
    password: 'incorrect-password',
  }, csrfToken).expect(401)

  await postWithCsrf(agent, '/api/auth/login', {
    email: student.email,
    password: 'incorrect-password',
  }, csrfToken).expect(401)

  await postWithCsrf(agent, '/api/auth/login', {
    email: student.email,
    password: student.password,
    role: 'ADMIN',
  }, csrfToken).expect(400)

  const loginResponse = await postWithCsrf(agent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, csrfToken).expect(200)
  assert.equal(loginResponse.body.data.user.role, 'STUDENT')

  const profileResponse = await agent.get('/api/auth/me').expect(200)
  assert.equal(profileResponse.body.data.user.email, student.email)
  assert.equal(profileResponse.body.data.user.role, 'STUDENT')
})

test('returns Faculty role from the stored account profile', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)
  const faculty = {
    fullName: 'Faculty Member',
    email: 'faculty@example.com',
    password: 'faculty-password-456',
    role: 'FACULTY',
  }

  const response = await registerUser(agent, faculty, csrfToken)
  assert.equal(response.body.data.user.role, 'FACULTY')
  assert.equal((await agent.get('/api/auth/me').expect(200)).body.data.user.role, 'FACULTY')
})

test('requires authentication and logout clears the client session cookie', async () => {
  await request(app).get('/api/auth/me').expect(401)

  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)
  const login = await postWithCsrf(agent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, csrfToken).expect(200)

  const logoutResponse = await postWithCsrf(agent, '/api/auth/logout', {}, csrfToken).expect(200)
  assert.equal(logoutResponse.body.message, 'Signed out on all devices.')
  const copied = login.headers['set-cookie'].find(cookie => /^campusfind_session=[^;]/.test(cookie)).split(';')[0]
  await request(app).get('/api/auth/me').set('Cookie', copied).expect(401)
  await agent.get('/api/auth/me').expect(401)
})

test('role middleware denies Student access to Admin-only actions', async () => {
  const { requireRoles } = await import('../src/middleware/authMiddleware.js')
  const middleware = requireRoles('ADMIN')

  const error = await new Promise((resolve) => {
    middleware({ authUser: { role: 'STUDENT' } }, {}, resolve)
  })

  assert.equal(error.statusCode, 403)
})


test('stores personal lost and found reports and tracks returned or handed-over status', async () => {
  const studentAgent = request.agent(app)
  const csrfToken = await getCsrfToken(studentAgent)

  await postWithCsrf(studentAgent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, csrfToken).expect(200)

  const lostResponse = await postWithCsrf(studentAgent, '/api/items', {
    type: 'LOST',
    name: 'Black backpack',
    category: 'Bags',
    description: 'Black backpack with a small tan zipper pull.',
    location: 'Campus canteen',
    reportedAt: new Date().toISOString(),
  }, csrfToken).expect(201)

  const foundResponse = await postWithCsrf(studentAgent, '/api/items', {
    type: 'FOUND',
    name: 'Water bottle',
    category: 'Accessories',
    description: 'Pale green metal bottle found after class.',
    location: 'Block A',
  }, csrfToken).expect(201)

  assert.equal(lostResponse.body.data.report.status, 'OPEN')
  assert.equal(foundResponse.body.data.report.status, 'OPEN')
  assert.equal((await request(app).get('/api/items?type=LOST&search=Black%20backpack').expect(200)).body.data.reports.length, 1)
  assert.equal((await request(app).get('/api/items?type=FOUND&search=Water%20bottle').expect(200)).body.data.reports.length, 1)

  await studentAgent
    .patch(`/api/items/${lostResponse.body.data.report.id}/status`)
    .set('Origin', origin)
    .set('X-CSRF-Token', csrfToken)
    .send({ status: 'RETURNED' })
    .expect(200)

  await studentAgent
    .patch(`/api/items/${foundResponse.body.data.report.id}/status`)
    .set('Origin', origin)
    .set('X-CSRF-Token', csrfToken)
    .send({ status: 'HANDED_OVER' })
    .expect(200)

  assert.equal((await request(app).get('/api/items?type=LOST&search=Black%20backpack').expect(200)).body.data.reports.length, 0)
  assert.equal((await request(app).get('/api/items?type=FOUND&search=Water%20bottle').expect(200)).body.data.reports.length, 0)

  await studentAgent
    .patch(`/api/items/${lostResponse.body.data.report.id}/status`)
    .set('Origin', origin)
    .set('X-CSRF-Token', csrfToken)
    .send({ status: 'HANDED_OVER' })
    .expect(400)

  const myReports = await studentAgent.get('/api/items/mine').expect(200)
  assert.equal(myReports.body.data.reports.length, 2)
  assert.equal(
    myReports.body.data.reports.find((report) => report.type === 'LOST').status,
    'RETURNED',
  )
  assert.equal(
    myReports.body.data.reports.find((report) => report.type === 'FOUND').status,
    'HANDED_OVER',
  )

  const facultyAgent = request.agent(app)
  const facultyCsrf = await getCsrfToken(facultyAgent)
  await registerUser(facultyAgent, {
    fullName: 'Another Faculty Member',
    email: 'another-faculty@example.com',
    password: 'faculty-password-789',
    role: 'FACULTY',
  }, facultyCsrf)

  const otherReports = await facultyAgent.get('/api/items/mine').expect(200)
  assert.deepEqual(otherReports.body.data.reports, [])
  await facultyAgent
    .patch(`/api/items/${lostResponse.body.data.report.id}/status`)
    .set('Origin', origin)
    .set('X-CSRF-Token', facultyCsrf)
    .send({ status: 'RETURNED' })
    .expect(404)
})

test('protects item reports from requests without a signed-in session', async () => {
  await request(app).get('/api/items/mine').expect(401)
})

test('public listings are unauthenticated, type-scoped, open-only, and omit private account fields', async () => {
  const owner = await User.findOne({ email: student.email })
  const fixtures = [
    { type: 'LOST', name: 'Public listing Alpha', category: 'Test Category', description: 'Amber notebook cover', location: 'North archive', reportedAt: new Date('2026-01-01T00:00:00Z'), status: 'OPEN' },
    { type: 'LOST', name: 'Public listing Bravo', category: 'Test Category', description: 'Cobalt zipper detail', location: 'South studio', reportedAt: new Date('2026-01-02T00:00:00Z'), status: 'OPEN' },
    { type: 'LOST', name: 'Public listing Charlie', category: 'Other Test', description: 'Jade clasp detail', location: 'East garden', reportedAt: new Date('2026-01-03T00:00:00Z'), status: 'OPEN' },
    { type: 'FOUND', name: 'Public found Delta', category: 'Test Category', description: 'Amber notebook cover', location: 'North archive', reportedAt: new Date('2026-01-04T00:00:00Z'), status: 'OPEN' },
    { type: 'LOST', name: 'Resolved public item', category: 'Test Category', description: 'No longer active', location: 'West hall', reportedAt: new Date('2026-01-05T00:00:00Z'), status: 'RETURNED' },
  ]
  await ItemReport.insertMany(fixtures.map((fixture) => ({ ...fixture, owner: owner._id })))

  const lost = await request(app).get('/api/items?type=LOST').expect(200)
  assert.equal(lost.body.success, true)
  assert.equal(lost.body.data.pagination.page, 1)
  assert.equal(lost.body.data.pagination.limit, 12)
  assert.equal(lost.body.data.pagination.total, 3)
  assert.equal(lost.body.data.pagination.totalPages, 1)
  assert.equal(lost.body.data.pagination.hasNextPage, false)
  assert.equal(lost.body.data.pagination.hasPreviousPage, false)
  assert.ok(lost.body.data.reports.every((report) => report.type === 'LOST' && report.status === 'OPEN'))
  assert.equal(lost.body.data.reports.some((report) => report.name === 'Resolved public item'), false)
  for (const report of lost.body.data.reports) {
    assert.equal('owner' in report, false)
    assert.equal('email' in report, false)
    assert.equal('passwordHash' in report, false)
    assert.equal('token' in report, false)
  }

  const found = await request(app).get('/api/items?type=FOUND').expect(200)
  assert.deepEqual(found.body.data.reports.map((report) => report.name), ['Public found Delta'])
})

test('public listing supports literal search across name, description, and location, plus category, sort, and pagination', async () => {
  const byName = await request(app)
    .get('/api/items?type=LOST&category=Test%20Category&search=Alpha')
    .expect(200)
  assert.deepEqual(byName.body.data.reports.map((report) => report.name), ['Public listing Alpha'])

  const byDescription = await request(app)
    .get('/api/items?type=LOST&search=Cobalt%20zipper')
    .expect(200)
  assert.deepEqual(byDescription.body.data.reports.map((report) => report.name), ['Public listing Bravo'])

  const byLocation = await request(app)
    .get('/api/items?type=LOST&search=East%20garden')
    .expect(200)
  assert.deepEqual(byLocation.body.data.reports.map((report) => report.name), ['Public listing Charlie'])

  const category = await request(app)
    .get('/api/items?type=LOST&category=Test%20Category&sort=oldest')
    .expect(200)
  assert.deepEqual(category.body.data.reports.map((report) => report.name), ['Public listing Alpha', 'Public listing Bravo'])

  const newest = await request(app).get('/api/items?type=LOST&sort=newest&limit=1&page=1').expect(200)
  assert.equal(newest.body.data.reports[0].name, 'Public listing Charlie')
  assert.deepEqual(newest.body.data.pagination, {
    page: 1,
    limit: 1,
    total: 3,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: false,
  })
  const nextPage = await request(app).get('/api/items?type=LOST&sort=newest&limit=1&page=2').expect(200)
  assert.equal(nextPage.body.data.reports[0].name, 'Public listing Bravo')
  assert.equal(nextPage.body.data.pagination.hasPreviousPage, true)
  const oldest = await request(app).get('/api/items?type=LOST&sort=oldest&limit=1').expect(200)
  assert.equal(oldest.body.data.reports[0].name, 'Public listing Alpha')

  const literalRegex = await request(app).get('/api/items?type=LOST&search=%2E%2A').expect(200)
  assert.deepEqual(literalRegex.body.data.reports, [])
  const literalDollar = await request(app).get('/api/items?type=LOST&search=%24').expect(200)
  assert.deepEqual(literalDollar.body.data.reports, [])
})

test('public listing rejects missing, malformed, excessive, and unsupported query parameters', async () => {
  await request(app).get('/api/items').expect(400)
  await request(app).get('/api/items?type=ALL').expect(400)
  await request(app).get('/api/items?type=LOST&search=short&extra=operator').expect(400)
  await request(app).get('/api/items?type=LOST&sort=sideways').expect(400)
  await request(app).get('/api/items?type=LOST&page=0').expect(400)
  await request(app).get('/api/items?type=LOST&page=1.5').expect(400)
  await request(app).get('/api/items?type=LOST&limit=51').expect(400)
  await request(app).get(`/api/items?type=LOST&search=${'x'.repeat(101)}`).expect(400)
})


test('claim requests are owner-reviewed, approval atomically removes the item from public listings, and claimant can view it', async () => {
  const ownerAgent = request.agent(app)
  const ownerCsrf = await getCsrfToken(ownerAgent)
  await postWithCsrf(ownerAgent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, ownerCsrf).expect(200)

  const created = await postWithCsrf(ownerAgent, '/api/items', {
    type: 'FOUND',
    name: 'Claim workflow test laptop',
    category: 'Electronics',
    description: 'Silver laptop with a blue sticker.',
    location: 'Library entrance',
  }, ownerCsrf).expect(201)
  const itemId = created.body.data.report.id

  const claimantAgent = request.agent(app)
  const claimantCsrf = await getCsrfToken(claimantAgent)
  await registerUser(claimantAgent, {
    fullName: 'Claimant Student',
    email: 'claimant-workflow@example.com',
    password: 'claimant-password-123',
    role: 'STUDENT',
  }, claimantCsrf)

  const publicBefore = await request(app).get('/api/items?type=FOUND&search=Claim%20workflow%20test%20laptop').expect(200)
  assert.equal(publicBefore.body.data.reports.length, 1)
  assert.doesNotMatch(JSON.stringify(publicBefore.body), /blue sticker/i)
  const privateSearch = await request(app).get('/api/items?type=FOUND&search=blue%20sticker').expect(200)
  assert.equal(privateSearch.body.data.pagination.total, 0)

  const claimPath = `/api/items/${itemId}/claims`
  const proof = 'There is a campus asset tag under the battery cover.'
  await postWithCsrf(claimantAgent, claimPath, {}, claimantCsrf).expect(400)
  const submitted = await postWithCsrf(claimantAgent, claimPath, { proof, shareEmail: true }, claimantCsrf).expect(201)
  assert.doesNotMatch(JSON.stringify(submitted.body), /blue sticker|asset tag|claimant-workflow@example.com/i)
  await postWithCsrf(claimantAgent, claimPath, { proof }, claimantCsrf).expect(409)

  const received = await ownerAgent.get('/api/items/claims/received').expect(200)
  const reportWithClaim = received.body.data.reports.find((report) => report.id === itemId)
  assert.ok(reportWithClaim)
  assert.equal(reportWithClaim.claims.length, 1)
  assert.equal(reportWithClaim.claims[0].claimant.fullName, 'Claimant Student')
  assert.equal(reportWithClaim.claims[0].proof, proof)
  assert.equal(reportWithClaim.claims[0].claimantEmail, undefined)
  const claimId = reportWithClaim.claims[0].id
  const changeClaim = (agent, action, data, csrf) => agent.patch(`${claimPath}/${claimId}/${action}`)
    .set('Origin', origin).set('X-CSRF-Token', csrf).send(data)
  const question = 'What is the tag number?'
  await changeClaim(claimantAgent, 'question', { question }, claimantCsrf).expect(404)
  await changeClaim(ownerAgent, 'question', { question }, ownerCsrf).expect(200)
  await changeClaim(ownerAgent, 'approve', { shareEmail: true }, ownerCsrf).expect(409)
  await changeClaim(ownerAgent, 'answer', { answer: 'ABC 123' }, ownerCsrf).expect(404)
  const pending = await claimantAgent.get('/api/items/claimed/mine').expect(200)
  assert.equal(pending.body.data.pending[0].claim.question, question)
  assert.deepEqual(pending.body.data.reports, [])
  assert.doesNotMatch(JSON.stringify(pending.body), /blue sticker|student@example.com/i)
  await changeClaim(claimantAgent, 'answer', { answer: 'ABC 123' }, claimantCsrf).expect(200)
  await changeClaim(claimantAgent, 'answer', { answer: 'Changed answer' }, claimantCsrf).expect(404)
  await changeClaim(ownerAgent, 'approve', { shareEmail: true }, ownerCsrf).expect(200)
  const afterApproval = await ownerAgent.get(claimPath).expect(200)
  assert.equal(afterApproval.body.data.report.claims[0].claimantEmail, 'claimant-workflow@example.com')

  await claimantAgent.get(claimPath).expect(404)

  const publicListing = await request(app)
    .get('/api/items?type=FOUND&search=Claim%20workflow%20test%20laptop')
    .expect(200)
  assert.equal(publicListing.body.data.reports.length, 0)

  const claimantItems = await claimantAgent.get('/api/items/claimed/mine').expect(200)
  assert.equal(claimantItems.body.data.reports.length, 1)
  assert.equal(claimantItems.body.data.reports[0].id, itemId)
  assert.equal(claimantItems.body.data.reports[0].status, 'CLAIMED')
  assert.equal(claimantItems.body.data.reports[0].finderEmail, student.email)
  assert.deepEqual(claimantItems.body.data.pending, [])

  const ownerReports = await ownerAgent.get('/api/items/mine').expect(200)
  assert.equal(ownerReports.body.data.reports.find((report) => report.id === itemId).status, 'CLAIMED')
})

test('only the original reporter can review claims and rejected requests leave an item open', async () => {
  const ownerAgent = request.agent(app)
  const ownerCsrf = await getCsrfToken(ownerAgent)
  await postWithCsrf(ownerAgent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, ownerCsrf).expect(200)

  const created = await postWithCsrf(ownerAgent, '/api/items', {
    type: 'FOUND',
    name: 'Claim rejection test umbrella',
    category: 'Accessories',
    description: 'Navy umbrella with wooden handle.',
    location: 'Sports block',
  }, ownerCsrf).expect(201)
  const itemId = created.body.data.report.id

  const claimantAgent = request.agent(app)
  const claimantCsrf = await getCsrfToken(claimantAgent)
  await registerUser(claimantAgent, {
    fullName: 'Second Claimant',
    email: 'claimant-reject@example.com',
    password: 'claimant-password-456',
    role: 'STUDENT',
  }, claimantCsrf)

  await claimantAgent
    .post(`/api/items/${itemId}/claims`)
    .set('Origin', origin)
    .set('X-CSRF-Token', claimantCsrf)
    .send({ proof: 'I can identify the item by its hidden label.' })
    .expect(201)

  const received = await ownerAgent.get('/api/items/claims/received').expect(200)
  const claim = received.body.data.reports.find((report) => report.id === itemId).claims[0]

  await claimantAgent
    .patch(`/api/items/${itemId}/claims/${claim.id}/reject`)
    .set('Origin', origin)
    .set('X-CSRF-Token', claimantCsrf)
    .send({})
    .expect(404)

  await ownerAgent
    .patch(`/api/items/${itemId}/claims/${claim.id}/reject`)
    .set('Origin', origin)
    .set('X-CSRF-Token', ownerCsrf)
    .send({})
    .expect(200)

  const publicListing = await request(app)
    .get('/api/items?type=FOUND&search=Claim%20rejection%20test%20umbrella')
    .expect(200)
  assert.equal(publicListing.body.data.reports.length, 1)
  assert.equal(publicListing.body.data.reports[0].status, 'OPEN')
})


test('limits repeated login failures without persisting an account lock', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)
  const email = 'rate-limit@example.com'
  await registerUser(agent, { ...student, email }, csrfToken)

  for (let attempt = 0; attempt < 5; attempt += 1) {
    await postWithCsrf(agent, '/api/auth/login', { email, password: 'wrong-password' }, csrfToken).expect(401)
  }
  const throttled = await postWithCsrf(agent, '/api/auth/login', {
    email, password: student.password,
  }, csrfToken).expect(429)
  assert.ok(Number(throttled.headers['retry-after']) > 0)
  const user = await User.findOne({ email }).select('+loginLockedUntil')
  assert.equal(user.loginLockedUntil, null)
  await postWithCsrf(agent, '/api/auth/login', {
    email: student.email, password: student.password,
  }, csrfToken).expect(200)
})

test('CSRF verification accepts every configured client origin and rejects untrusted origins', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)

  await agent.post('/api/auth/logout')
    .set('Origin', 'http://localhost:4173')
    .set('X-CSRF-Token', csrfToken)
    .send({})
    .expect(401)

  await agent.post('/api/auth/logout')
    .set('Origin', 'http://localhost:9999')
    .set('X-CSRF-Token', csrfToken)
    .send({})
    .expect(403)
})

test('handing over a found item rejects pending claims and claimed items cannot be reopened', async () => {
  const ownerAgent = request.agent(app)
  const ownerCsrf = await getCsrfToken(ownerAgent)
  await postWithCsrf(ownerAgent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, ownerCsrf).expect(200)

  const created = await postWithCsrf(ownerAgent, '/api/items', {
    type: 'FOUND',
    name: 'Handover pending claim test',
    category: 'Accessories',
    description: 'A test item for pending claim cleanup.',
    location: 'Main block',
  }, ownerCsrf).expect(201)
  const itemId = created.body.data.report.id

  const claimantAgent = request.agent(app)
  const claimantCsrf = await getCsrfToken(claimantAgent)
  await registerUser(claimantAgent, {
    fullName: 'Handover Claimant',
    email: 'handover-claimant@example.com',
    password: 'handover-password-123',
    role: 'STUDENT',
  }, claimantCsrf)

  await claimantAgent.post(`/api/items/${itemId}/claims`)
    .set('Origin', origin)
    .set('X-CSRF-Token', claimantCsrf)
    .send({ proof: 'I can identify the item by its hidden label.' })
    .expect(201)

  await ownerAgent.patch(`/api/items/${itemId}/status`)
    .set('Origin', origin)
    .set('X-CSRF-Token', ownerCsrf)
    .send({ status: 'HANDED_OVER' })
    .expect(200)

  const received = await ownerAgent.get('/api/items/claims/received').expect(200)
  const report = received.body.data.reports.find((entry) => entry.id === itemId)
  assert.equal(report.claims[0].status, 'REJECTED')
  assert.ok(report.claims[0].decidedAt)

  await ownerAgent.patch(`/api/items/${itemId}/status`)
    .set('Origin', origin)
    .set('X-CSRF-Token', ownerCsrf)
    .send({ status: 'OPEN' })
    .expect(200)

  const reopened = await ownerAgent.get('/api/items/mine').expect(200)
  assert.equal(reopened.body.data.reports.find((entry) => entry.id === itemId).status, 'OPEN')
})

test('a claimed item cannot be reopened or marked as handed over again', async () => {
  const ownerAgent = request.agent(app)
  const ownerCsrf = await getCsrfToken(ownerAgent)
  await postWithCsrf(ownerAgent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, ownerCsrf).expect(200)

  const created = await postWithCsrf(ownerAgent, '/api/items', {
    type: 'FOUND',
    name: 'Claimed item transition guard',
    category: 'Electronics',
    description: 'Claimed item transition test.',
    location: 'Library',
  }, ownerCsrf).expect(201)
  const itemId = created.body.data.report.id

  const claimantAgent = request.agent(app)
  const claimantCsrf = await getCsrfToken(claimantAgent)
  await registerUser(claimantAgent, {
    fullName: 'Transition Claimant',
    email: 'transition-claimant@example.com',
    password: 'transition-password-123',
    role: 'STUDENT',
  }, claimantCsrf)

  await claimantAgent.post(`/api/items/${itemId}/claims`)
    .set('Origin', origin)
    .set('X-CSRF-Token', claimantCsrf)
    .send({ proof: 'I can identify the item by its hidden label.' })
    .expect(201)

  const received = await ownerAgent.get('/api/items/claims/received').expect(200)
  const claim = received.body.data.reports.find((entry) => entry.id === itemId).claims[0]
  await ownerAgent.patch(`/api/items/${itemId}/claims/${claim.id}/approve`)
    .set('Origin', origin)
    .set('X-CSRF-Token', ownerCsrf)
    .send({})
    .expect(200)

  const privateHandoff = await claimantAgent.get('/api/items/claimed/mine').expect(200)
  assert.equal(privateHandoff.body.data.reports[0].finderEmail, null)
  const finderView = await ownerAgent.get(`/api/items/${itemId}/claims`).expect(200)
  assert.equal(finderView.body.data.report.claims[0].claimantEmail, undefined)

  await ownerAgent.patch(`/api/items/${itemId}/status`)
    .set('Origin', origin)
    .set('X-CSRF-Token', ownerCsrf)
    .send({ status: 'OPEN' })
    .expect(409)
})


test('authenticated photo upload attaches a sanitized JPEG to the public lost-item listing', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)
  await postWithCsrf(agent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, csrfToken).expect(200)

  const jpeg = await sharp({ create: { width: 3, height: 2, channels: 3, background: 'black' } }).withExif({ IFD0: { Copyright: 'private fixture metadata' } }).jpeg().toBuffer()
  const upload = await agent.post('/api/items/photos')
    .set('Origin', origin)
    .set('X-CSRF-Token', csrfToken)
    .set('Content-Type', 'image/jpeg')
    .send(jpeg)
    .expect(201)
  const photoId = upload.body.data.photoId
  assert.match(photoId, /^[a-f0-9]{24}$/i)
  await request(app).get(`/api/items/photos/${photoId}`).expect(404)

  const report = await postWithCsrf(agent, '/api/items', {
    type: 'LOST',
    name: 'Photo-backed test wallet',
    category: 'Accessories',
    description: 'Brown wallet with a stitched edge.',
    location: 'Main library, Pollachi',
    reportedAt: new Date().toISOString(),
    photoId,
  }, csrfToken).expect(201)

  assert.equal(report.body.data.report.image, `/api/items/photos/${photoId}`)
  const listing = await request(app)
    .get('/api/items?type=LOST&search=wallet')
    .expect(200)
  assert.equal(listing.body.data.reports[0].image, `/api/items/photos/${photoId}`)

  const imageResponse = await request(app)
    .get(`/api/items/photos/${photoId}`)
    .expect(200)
  assert.equal(imageResponse.headers['content-type'], 'image/jpeg')
  const metadata = await sharp(imageResponse.body).metadata()
  assert.equal(metadata.format, 'jpeg')
  assert.equal(metadata.width, 3)
  assert.equal(metadata.exif, undefined)

  const storedPhoto = await ItemPhoto.findById(photoId)
  assert.ok(storedPhoto.usedAt instanceof Date)

  await postWithCsrf(agent, '/api/items', {
    type: 'LOST',
    name: 'Photo reuse must fail',
    category: 'Accessories',
    description: 'A second report cannot reuse the same upload.',
    location: 'Main library',
    reportedAt: new Date().toISOString(),
    photoId,
  }, csrfToken).expect(400)
})

test('item photo upload rejects unauthenticated, invalid-content, and oversized requests', async () => {
  await request(app)
    .post('/api/items/photos')
    .set('Content-Type', 'image/jpeg')
    .send(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))
    .expect(401)

  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)
  await postWithCsrf(agent, '/api/auth/login', {
    email: student.email,
    password: student.password,
  }, csrfToken).expect(200)

  await agent.post('/api/items/photos')
    .set('Origin', origin)
    .set('X-CSRF-Token', csrfToken)
    .set('Content-Type', 'image/png')
    .send(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    .expect(400)

  await agent.post('/api/items/photos')
    .set('Origin', origin)
    .set('X-CSRF-Token', csrfToken)
    .set('Content-Type', 'image/jpeg')
    .send(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))
    .expect(415)

  const oversized = await agent.post('/api/items/photos')
    .set('Origin', origin)
    .set('X-CSRF-Token', csrfToken)
    .set('Content-Type', 'image/jpeg')
    .send(Buffer.alloc(10 * 1024 * 1024 + 1, 0))
    .expect(413)
  assert.match(oversized.body.message, /10 MB/)
})


test('caps the number of unused photos per user', async () => {
  const agent = request.agent(app)
  const csrfToken = await getCsrfToken(agent)
  await registerUser(agent, { ...student, email: 'photo-quota@example.com' }, csrfToken)
  const jpeg = await sharp({ create: { width: 3, height: 2, channels: 3, background: 'black' } }).jpeg().toBuffer()
  const upload = () => agent.post('/api/items/photos').set('Origin', origin)
    .set('X-CSRF-Token', csrfToken).set('Content-Type', 'image/jpeg').send(jpeg)
  for (let index = 0; index < 5; index += 1) await upload().expect(201)
  await upload().expect(429)
})

test('rejects public listing pages beyond the supported depth', async () => {
  await request(app).get('/api/items?type=LOST&page=101').expect(400)
})

test('reuses the CSRF token and accepts overlapping authenticated mutations', async () => {
  const agent = request.agent(app)
  const token = await getCsrfToken(agent)
  await postWithCsrf(agent, '/api/auth/login', { email: student.email, password: student.password }, token).expect(200)
  const [first, second] = await Promise.all([
    agent.get('/api/auth/csrf').expect(200),
    agent.get('/api/auth/csrf').expect(200),
  ])
  assert.equal(first.headers['cache-control'], 'no-store')
  assert.equal(first.body.data.csrfToken, token)
  assert.equal(second.body.data.csrfToken, token)
  const report = { type: 'LOST', category: 'Books', description: 'Blue cover', location: 'Library' }
  await Promise.all([
    postWithCsrf(agent, '/api/items', { ...report, name: 'Notebook' }, token).expect(201),
    postWithCsrf(agent, '/api/items', { ...report, name: 'Textbook' }, token).expect(201),
  ])
  await postWithCsrf(agent, '/api/auth/logout', {}, token).expect(200)
  assert.notEqual(await getCsrfToken(agent), token)
})

test('enforces optional campus-domain allowlisting while registering and signing in without email verification', async () => {
  const { env } = await import('../src/config/env.js')
  const agent = request.agent(app)
  const csrf = await getCsrfToken(agent)
  const details = { ...student, email: 'new-member@campus.example' }
  env.campusEmailDomains.push('campus.example')
  try {
    await postWithCsrf(agent, '/api/auth/register', { ...details, email: 'new@outside.example' }, csrf).expect(400)
    const registered = await registerUser(agent, details, csrf)
    assert.equal(registered.body.data.user.email, details.email)
    assert.match(registered.headers['set-cookie'].join(';'), /campusfind_session=.*HttpOnly/)
    await agent.get('/api/auth/me').expect(200)
    await postWithCsrf(agent, '/api/auth/login', { email: details.email, password: details.password }, csrf).expect(200)
    await postWithCsrf(agent, '/api/auth/verify-email', { email: details.email, password: details.password, code: 'a'.repeat(64) }, csrf).expect(404)
  } finally {
    env.campusEmailDomains.pop()
  }
})

test('moderation deduplicates abuse flags, hides reports and their photos, and blocks suspended sessions', async () => {
  const owner = await User.findOne({ email: student.email }).select('+passwordHash')
  const photo = await ItemPhoto.create({ owner: owner._id, contentType: 'image/jpeg', data: Buffer.from([255, 216, 255, 217]), usedAt: new Date() })
  const report = await ItemReport.create({
    owner: owner._id, type: 'FOUND', name: 'Moderation fixture',
    category: 'Books', description: 'Flag fixture report', location: 'Library', photo: photo._id,
  })
  const adminUser = await User.create({ fullName: 'Moderator', email: 'admin-phase-four@example.com', passwordHash: owner.passwordHash, role: 'ADMIN' })
  const admin = request.agent(app)
  const member = request.agent(app)
  const [adminCsrf, memberCsrf] = await Promise.all([getCsrfToken(admin), getCsrfToken(member)])
  await postWithCsrf(admin, '/api/auth/login', { email: adminUser.email, password: student.password }, adminCsrf).expect(200)
  await postWithCsrf(member, '/api/auth/login', { email: student.email, password: student.password }, memberCsrf).expect(200)
  const patch = (agent, path, body, token) => agent.patch(path).set('Origin', origin).set('X-CSRF-Token', token).send(body)
  await member.get('/api/admin/flags').expect(403)
  await patch(member, `/api/admin/reports/${report.id}`, { hidden: true }, memberCsrf).expect(403)
  for (let i = 0; i < 2; i += 1) {
    await postWithCsrf(member, `/api/items/${report.id}/flags`, { reason: 'Review this listing' }, memberCsrf).expect(200)
  }
  const { body } = await admin.get('/api/admin/flags').expect(200)
  assert.equal(body.data.flags.filter(flag => flag.reportId === report.id).length, 1)
  await request(app).get(`/api/items/photos/${photo.id}`).expect(200)
  await patch(admin, `/api/admin/reports/${report.id}`, { hidden: true }, adminCsrf).expect(200)
  const listed = await request(app).get('/api/items?type=FOUND&search=Moderation%20fixture').expect(200)
  assert.deepEqual(listed.body.data.reports, [])
  await request(app).get(`/api/items/photos/${photo.id}`).expect(404)
  await patch(admin, `/api/admin/users/${owner.id}`, { suspended: true }, adminCsrf).expect(200)
  await member.get('/api/auth/me').expect(401)
  await patch(admin, `/api/admin/users/${owner.id}`, { suspended: false }, adminCsrf).expect(200)
  await member.get('/api/auth/me').expect(401)
})

test('report deletion requires ownership and CSRF and removes the attached photo and flags', async () => {
  const { default: ReportFlag } = await import('../src/models/ReportFlag.js')
  const owner = await User.findOne({ email: student.email })
  const photo = await ItemPhoto.create({
    owner: owner._id, contentType: 'image/jpeg', data: Buffer.from([255, 216, 255, 217]), usedAt: new Date(),
  })
  const report = await ItemReport.create({
    owner: owner._id, type: 'FOUND', name: 'Deletion fixture', category: 'Books',
    description: 'A fixture', location: 'Library', photo: photo._id,
  })
  await ReportFlag.create({ report: report.id, reporter: owner.id, reason: 'Test moderation flag' })

  const agent = request.agent(app)
  const token = await getCsrfToken(agent)
  await postWithCsrf(agent, '/api/auth/login', { email: student.email, password: student.password }, token).expect(200)
  const another = request.agent(app)
  const anotherToken = await getCsrfToken(another)
  await postWithCsrf(another, '/api/auth/login', {
    email: 'another-faculty@example.com', password: 'faculty-password-789',
  }, anotherToken).expect(200)

  const path = `/api/items/${report.id}`
  await another.delete(path).set('Origin', origin).set('X-CSRF-Token', anotherToken).expect(404)
  await agent.delete(path).set('Origin', origin).expect(403)
  await agent.delete(path).set('Origin', origin).set('X-CSRF-Token', token).expect(200)
  assert.equal(await ItemReport.findById(report.id), null)
  assert.equal(await ItemPhoto.findById(photo.id), null)
  assert.equal(await ReportFlag.countDocuments({ report: report.id }), 0)
})

test('account deletion clears private data and preserves unrelated reports and closed handoffs', async () => {
  const { default: ReportFlag } = await import('../src/models/ReportFlag.js')
  const owner = await User.findOne({ email: student.email }).select('+passwordHash')
  const member = await User.create({
    fullName: 'Deletion Member', email: 'account-delete@example.com', role: 'STUDENT',
    passwordHash: owner.passwordHash,
  })
  const reportData = { type: 'FOUND', name: 'Account deletion fixture', category: 'Books', description: 'A fixture', location: 'Library' }
  const owned = await ItemReport.create({ ...reportData, owner: member._id })
  const retained = await ItemReport.create({
    ...reportData, owner: owner._id, status: 'CLAIMED', claimedBy: member._id,
    claimRequests: [{ claimant: member._id, status: 'APPROVED', proof: 'Contains private identifying details' }],
  })
  const pending = await ItemPhoto.create({ owner: member._id, contentType: 'image/jpeg', data: Buffer.from([255, 216, 255, 217]) })
  await ReportFlag.create([
    { report: owned._id, reporter: owner._id, reason: 'Flag on deleted report' },
    { report: retained._id, reporter: member._id, reason: 'Flag by deleted user' },
  ])

  const agent = request.agent(app)
  const token = await getCsrfToken(agent)
  const login = await postWithCsrf(agent, '/api/auth/login', { email: member.email, password: student.password }, token).expect(200)
  const sessionCookie = login.headers['set-cookie'].find(cookie => /^campusfind_session=[^;]/.test(cookie)).split(';')[0]
  const remove = password => agent.delete('/api/auth/me').set('Origin', origin).set('X-CSRF-Token', token).send({ password })
  await remove('wrong-password').expect(401)
  await remove(student.password).expect(200)
  await request(app).get('/api/auth/me').set('Cookie', sessionCookie).expect(401)

  assert.equal(await User.findById(member.id), null)
  assert.equal(await ItemPhoto.findById(pending.id), null)
  assert.equal(await ItemReport.findById(owned.id), null)
  assert.equal(await ReportFlag.countDocuments({ $or: [{ report: owned.id }, { reporter: member.id }] }), 0)
  const surviving = await ItemReport.findById(retained.id)
  assert.equal(surviving.status, 'CLAIMED')
  assert.equal(surviving.claimedBy, null)
  assert.equal(surviving.claimRequests.length, 0)
})

test('retention previews and then removes only old closed reports and their photos', async () => {
  const { purgeClosedReports } = await import('../src/services/accountData.js')
  const owner = await User.findOne({ email: student.email })
  const photo = await ItemPhoto.create({
    owner: owner._id, contentType: 'image/jpeg', data: Buffer.from([255, 216, 255, 217]), usedAt: new Date(),
  })
  const fixture = { owner: owner._id, type: 'LOST', name: 'Retention fixture', category: 'Books', description: 'A fixture', location: 'Library' }
  const [closed, open, recent] = await ItemReport.create([
    { ...fixture, status: 'RETURNED', photo: photo._id },
    { ...fixture, status: 'OPEN' },
    { ...fixture, status: 'RETURNED' },
  ])
  await ItemReport.updateMany({ _id: { $in: [closed._id, open._id] } }, {
    $set: { updatedAt: new Date(Date.now() - 91 * 86_400_000) },
  }, { timestamps: false })
  assert.deepEqual(await purgeClosedReports(), { eligible: 1 })
  assert.ok(await ItemReport.findById(closed.id))
  assert.deepEqual(await purgeClosedReports({ apply: true }), { scanned: 1, deleted: 1 })
  assert.equal(await ItemReport.findById(closed.id), null)
  assert.equal(await ItemPhoto.findById(photo.id), null)
  assert.ok(await ItemReport.findById(open.id))
  assert.ok(await ItemReport.findById(recent.id))
})

test('rejects oversized JSON and newly registered passwords longer than 72 UTF-8 bytes', async () => {
  const agent = request.agent(app)
  const token = await getCsrfToken(agent)
  const oversized = await postWithCsrf(agent, '/api/auth/register', { ...student, fullName: 'x'.repeat(33 * 1024) }, token).expect(413)
  assert.match(oversized.body.message, /32 KB/)
  const invalidPassword = await postWithCsrf(agent, '/api/auth/register', {
    ...student, email: 'password-bytes@example.com', password: 'அ'.repeat(25),
  }, token).expect(400)
  assert.ok(invalidPassword.body.errors.some(error => error.field === 'password' && /72 UTF-8 bytes/.test(error.message)))
})


test('public matched endpoint pairs similar open reports without changing statuses or exposing found identifying details', async () => {
  const lostOwner = await User.findOne({ email: student.email })
  const foundOwner = await User.findOne({ email: 'faculty@example.com' })
  assert.ok(lostOwner)
  assert.ok(foundOwner)

  const [lost, found] = await ItemReport.create([
    {
      owner: lostOwner._id,
      type: 'LOST',
      name: 'Cobalt Nebula tablet',
      category: 'Electronics',
      description: 'Cobalt Nebula tablet with an ORCHID sticker and a cracked corner.',
      location: 'Orchid courtyard',
      status: 'OPEN',
    },
    {
      owner: foundOwner._id,
      type: 'FOUND',
      name: 'Nebula cobalt tablet',
      category: 'Electronics',
      description: 'ORCHID sticker on the rear and a cracked corner; serial number 8842 is private.',
      location: 'Courtyard near Orchid block',
      status: 'OPEN',
    },
  ])

  const response = await request(app).get('/api/items/matched').expect(200)
  const pair = response.body.data.matches.find(
    (match) => match.lost.id === lost.id && match.found.id === found.id,
  )

  assert.ok(pair)
  assert.ok(pair.score >= 58)
  assert.equal(pair.lost.status, 'OPEN')
  assert.equal(pair.found.status, 'OPEN')
  assert.equal(pair.found.description, 'Identifying details are reserved for claim review.')
  assert.equal('owner' in pair.lost, false)
  assert.equal('owner' in pair.found, false)
  assert.doesNotMatch(JSON.stringify(pair), /serial number 8842/i)

  const storedReports = await ItemReport.find({ _id: { $in: [lost._id, found._id] } }).lean()
  assert.ok(storedReports.every((report) => report.status === 'OPEN'))
})

test('Google login and deletion bind state, PKCE, identity and the local account', async (t) => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const key = { ...await exportJWK(publicKey), kid: 'fixture', alg: 'RS256' }
  const codes = new Map()
  const originalFetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    switch (String(url)) {
      case 'https://www.googleapis.com/oauth2/v3/certs':
        return Response.json({ keys: [key] })
      case 'https://oauth2.googleapis.com/token': {
        const code = options.body.get('code')
        const entry = codes.get(code)
        codes.delete(code)
        if (!entry) return new Response(null, { status: 400 })
        assert.equal(options.body.get('redirect_uri'), origin + '/api/auth/google/callback')
        assert.equal(createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'), entry.challenge)
        return Response.json({ id_token: entry.token })
      }
      default:
        return originalFetch(url, options)
    }
  })

  async function begin(agent, csrf, path = '/api/auth/google/start') {
    const start = await postWithCsrf(agent, path, {}, csrf).expect(200)
    const url = new URL(start.body.data.url)
    assert.equal(url.origin, 'https://accounts.google.com')
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
    assert.ok(start.headers['set-cookie'][0].includes('HttpOnly'))
    return url.searchParams
  }

  let counter = 0
  async function complete(agent, flow, { subject = 'student-from-google', email = 'google-student@gmail.com', ...claims } = {}) {
    const code = 'fixture-' + ++counter
    const token = await new SignJWT({ email, email_verified: true, nonce: flow.get('nonce'), ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'fixture' })
      .setIssuer('https://accounts.google.com').setAudience('test-google-client')
      .setSubject(subject).setIssuedAt().setExpirationTime('2 minutes').sign(privateKey)
    codes.set(code, { token, challenge: flow.get('code_challenge') })
    return agent.get('/api/auth/google/callback').query({ code, state: flow.get('state') }).expect(303)
  }

  const agent = request.agent(app)
  const csrf = await getCsrfToken(agent)
  await agent.post('/api/auth/google/start').expect(403)
  const first = await begin(agent, csrf)
  await agent.get('/api/auth/google/callback').query({ code: 'fixture', state: 'wrong-state' })
    .expect(303).expect('Location', origin + '/login?google=failed')
  assert.equal((await complete(agent, first, { email_verified: false })).headers.location, origin + '/login?google=failed')
  await agent.get('/api/auth/me').expect(401)

  await User.create({ fullName: 'Existing password student', email: 'no-link@gmail.com', role: 'STUDENT', passwordHash: 'fixture-hash' })
  assert.equal((await complete(agent, await begin(agent, csrf), { email: 'no-link@gmail.com' })).headers.location, origin + '/login?google=failed')
  assert.equal((await User.findOne({ email: 'no-link@gmail.com' })).googleSubject, undefined)

  assert.equal((await complete(agent, await begin(agent, csrf))).headers.location, origin + '/')
  const profile = (await agent.get('/api/auth/me').expect(200)).body.data.user
  assert.equal(profile.role, 'STUDENT')
  assert.equal(profile.authProvider, 'google')
  assert.equal(profile.googleSubject, undefined)
  await postWithCsrf(agent, '/api/auth/login', { email: profile.email, password: student.password }, csrf).expect(401)

  const destroy = () => agent.delete('/api/auth/google/delete').set('Origin', origin).set('X-CSRF-Token', csrf)
  await destroy().expect(403)
  const path = '/api/auth/google/delete/start'
  assert.equal((await complete(agent, await begin(agent, csrf, path), { subject: 'wrong-account' })).headers.location, origin + '/account?google=failed')
  assert.equal((await complete(agent, await begin(agent, csrf, path))).headers.location, origin + '/account?google=verified')
  await destroy().expect(200)
  assert.equal(await User.exists({ _id: profile.id }), null)
  await agent.get('/api/auth/me').expect(401)
})

test('rejects malformed CSRF cookie types with a controlled response', async () => {
  await request(app).post('/api/auth/login').set('Origin', origin)
    .set('Cookie', 'campusfind_csrf=' + encodeURIComponent('j:{"unexpected":true}'))
    .set('X-CSRF-Token', 'a'.repeat(64))
    .send({ email: student.email, password: student.password })
    .expect(403)
})

test('AI analysis requires authentication, CSRF and consent and never stores the photo', async (t) => {
  const agent = request.agent(app)
  const csrf = await getCsrfToken(agent)
  await registerUser(agent, { ...student, email: 'vision-fixture@example.com' }, csrf)
  const jpeg = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'blue' } })
    .withExif({ IFD0: { Copyright: 'must not leave CampusFind' } }).jpeg().toBuffer()
  const photoCount = await ItemPhoto.countDocuments()
  const path = '/api/items/photos/analyze'
  const provider = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    const body = JSON.parse(options.body)
    const image = Buffer.from(body.input[0].content[0].image_url.split(',')[1], 'base64')
    assert.equal((await sharp(image).metadata()).exif, undefined)
    return Response.json({ output: [{ type: 'message', content: [{
      type: 'output_text',
      text: JSON.stringify({ name: 'Blue backpack', category: 'Bags', color: 'Blue', description: null, brand: null }),
    }] }] })
  })
  await request(app).post(path).set('Content-Type', 'image/jpeg').send(jpeg).expect(401)
  await agent.post(path).set('Content-Type', 'image/jpeg').send(jpeg).expect(403)
  const analyze = () => agent.post(path).set('Origin', origin).set('X-CSRF-Token', csrf).set('Content-Type', 'image/jpeg')
  await analyze().send(jpeg).expect(400)
  assert.equal(provider.mock.callCount(), 0)
  const response = await analyze().set('X-Item-Vision-Consent', 'yes').send(jpeg).expect(200)
  assert.equal(response.body.data.category, 'Bags')
  assert.equal(provider.mock.callCount(), 1)
  assert.equal(await ItemPhoto.countDocuments(), photoCount)
})
