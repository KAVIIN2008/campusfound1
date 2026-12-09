import mongoose from 'mongoose'
import { env } from './env.js'

export async function connectDatabase(uri = env.mongoUri) {
  await mongoose.connect(uri)
  return mongoose.connection
}

export async function disconnectDatabase() {
  await mongoose.disconnect()
}
