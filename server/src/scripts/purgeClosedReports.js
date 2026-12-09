import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { purgeClosedReports } from '../services/accountData.js'

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && args[0] !== '--apply')) {
  throw new Error('Usage: npm run retention:reports -- [--apply]')
}
try {
  await connectDatabase()
  const apply = args[0] === '--apply'
  const result = await purgeClosedReports({ apply })
  console.info(JSON.stringify({ apply, ...result }))
} finally {
  await disconnectDatabase()
}
