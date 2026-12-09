import ReportFlag from './models/ReportFlag.js'
import app from './app.js'
import ItemReport from './models/ItemReport.js'
import { connectDatabase, disconnectDatabase } from './config/db.js'
import { env } from './config/env.js'

await connectDatabase()
await Promise.all([ItemReport.init(), ReportFlag.init()])

const server = app.listen(env.port, () => {
  console.info(`CampusFind API listening on port ${env.port}.`)
})

async function shutdown(signal) {
  console.info(`${signal} received; closing CampusFind API.`)
  server.close(async (error) => {
    if (error) {
      console.error('Failed to close the HTTP server cleanly.', error)
      process.exitCode = 1
    }
    await disconnectDatabase()
  })
}

process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))