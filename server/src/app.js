import liveVoiceRoutes from './routes/liveVoiceRoutes.js'
import assistantRoutes from './routes/assistantRoutes.js'
import moderationRoutes from './routes/moderationRoutes.js'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js'
import authRoutes from './routes/authRoutes.js'
import itemRoutes from './routes/itemRoutes.js'
import { AppError } from './utils/AppError.js'

const app = express()

app.disable('x-powered-by')
if (env.nodeEnv === 'production') app.set('trust proxy', 1)
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    if (!origin || env.clientOrigins.includes(origin)) {
      callback(null, true)
      return
    }

    callback(new AppError(403, 'This origin is not allowed to access the API.'))
  },
  credentials: true,
}))
app.use(express.json({ limit: '32kb' }))
app.use(cookieParser())

app.get('/api/health', (_request, response) => {
  response.json({ success: true, message: 'CampusFind API is available.', data: null })
})
app.use('/api/auth', authRoutes)
app.use('/api/items', itemRoutes)
app.use('/api/admin', moderationRoutes)
app.use('/api/assistant', assistantRoutes)
app.use('/api/assistant/live', liveVoiceRoutes)
app.use(notFoundHandler)
app.use(errorHandler)

export default app