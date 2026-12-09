import express from 'express'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import process from 'node:process'

// Set test-only environment before importing application configuration.
// This process never reads or uses the production Atlas URI.
process.env.NODE_ENV = 'test'
process.env.CLIENT_URL = 'http://127.0.0.1:5173'
process.env.JWT_SECRET = 'campusfind-e2e-only-secret-never-use-in-production'
process.env.JWT_EXPIRES_IN = '1h'
process.env.PORT = '5000'
delete process.env.VERIFICATION_WEBHOOK_URL
delete process.env.VERIFICATION_WEBHOOK_SECRET
delete process.env.CAMPUS_EMAIL_DOMAINS

const mongoServer = await MongoMemoryReplSet.create({
  replSet: { count: 1, dbName: 'campusfind_e2e' },
})
process.env.MONGODB_URI = mongoServer.getUri('campusfind_e2e')

const mailbox = new Map()
const originalInfo = console.info
console.info = (message, ...args) => {
  if (message === 'CampusFind development verification') {
    mailbox.set(args[0], args[1])
    return
  }
  originalInfo(message, ...args)
}

let disconnectDatabase
let httpServer

try {
  const [appModule, database, config] = await Promise.all([
    import('../app.js'),
    import('../config/db.js'),
    import('../config/env.js'),
  ])
  disconnectDatabase = database.disconnectDatabase
  await database.connectDatabase()
  const { default: ItemReport } = await import('../models/ItemReport.js')
  await ItemReport.init()

  const fixtureApp = express()
  fixtureApp.get('/__qa/mail', (request, response) => {
    const email = request.query.email
    const code = mailbox.get(email)
    if (!code) return response.sendStatus(404)
    mailbox.delete(email)
    response.json({ code })
  })
  fixtureApp.use(appModule.default)
  httpServer = fixtureApp.listen(config.env.port, '127.0.0.1', () => {
    console.info('CampusFind isolated E2E API listening on port 5000.')
    console.info('Database: temporary MongoMemoryReplSet; no Atlas connection.')
  })
} catch (error) {
  await mongoServer.stop()
  throw error
}

let shuttingDown = false
async function shutdown(signal) {
  if (shuttingDown) return
  shuttingDown = true
  console.info(signal + ' received; stopping isolated E2E API.')

  httpServer.close(async (error) => {
    if (error) {
      console.error('Failed to close the E2E API cleanly.', error)
      process.exitCode = 1
    }
    try {
      await disconnectDatabase()
      await mongoServer.stop()
    } catch (cleanupError) {
      console.error('Failed to clean up the isolated E2E database.', cleanupError)
      process.exitCode = 1
    }
  })
}

process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))
