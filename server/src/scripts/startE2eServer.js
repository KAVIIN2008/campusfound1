import { MongoMemoryReplSet } from 'mongodb-memory-server'
import process from 'node:process'

// Set test-only environment before importing application configuration.
// This process never reads or uses the production Atlas URI.
process.env.NODE_ENV = 'test'
process.env.CAMPUSFIND_ISOLATED_E2E = 'true'
process.env.CLIENT_URL = 'http://127.0.0.1:5173'
process.env.JWT_SECRET = 'campusfind-e2e-only-secret-never-use-in-production'
process.env.JWT_EXPIRES_IN = '1h'
process.env.PORT = '5000'
process.env.GOOGLE_CLIENT_ID = ''
process.env.GOOGLE_CLIENT_SECRET = ''
process.env.ITEM_VISION_API_KEY = ''
delete process.env.CAMPUS_EMAIL_DOMAINS

const mongoServer = await MongoMemoryReplSet.create({
  replSet: { args: ['--nounixsocket'], count: 1, dbName: 'campusfind_e2e' },
})
process.env.MONGODB_URI = mongoServer.getUri('campusfind_e2e')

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

  httpServer = appModule.default.listen(config.env.port, '127.0.0.1', () => {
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
