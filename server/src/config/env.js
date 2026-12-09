import 'dotenv/config'
import { z } from 'zod'

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CAMPUS_EMAIL_DOMAINS: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().url(),
  CLIENT_URLS: z.string().optional(),
  MONGODB_URI: z.string().min(1),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long.'),
  ITEM_VISION_API_KEY: z.string().trim().optional(),
  ITEM_VISION_MODEL: z.string().trim().min(1).default('gpt-4.1-mini'),
  JWT_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/, 'JWT_EXPIRES_IN must be a duration such as 1h or 15m.').default('1h'),
})

const parsedEnvironment = environmentSchema.safeParse({
  ...process.env,
})

if (!parsedEnvironment.success) {
  const details = parsedEnvironment.error.issues
    .map(({ path, message }) => path.join('.') + ': ' + message)
    .join('; ')
  throw new Error('Invalid server environment: ' + details)
}

const settings = parsedEnvironment.data
const publicExampleSecrets = new Set([
  'replace-this-with-a-random-secret-at-least-32-characters',
  'test-only-secret-with-more-than-thirty-two-characters',
  'campusfind-e2e-only-secret-never-use-in-production',
])
if (settings.NODE_ENV === 'production' && publicExampleSecrets.has(settings.JWT_SECRET.trim())) {
  throw new Error('JWT_SECRET must not use a public example value in production.')
}
if (Boolean(settings.GOOGLE_CLIENT_ID) !== Boolean(settings.GOOGLE_CLIENT_SECRET)) {
  throw new Error('Configure both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google Sign-In.')
}
if (settings.GOOGLE_CLIENT_ID && settings.NODE_ENV === 'production' && new URL(settings.CLIENT_URL).protocol !== 'https:') {
  throw new Error('Google Sign-In requires an HTTPS CLIENT_URL in production.')
}
const campusEmailDomains = (settings.CAMPUS_EMAIL_DOMAINS || '').split(',').map(domain => domain.trim().toLowerCase()).filter(Boolean)
if (campusEmailDomains.some(domain => !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain))) {
  throw new Error('CAMPUS_EMAIL_DOMAINS must contain comma-separated domain names')
}

export const env = {
  campusEmailDomains,
  nodeEnv: parsedEnvironment.data.NODE_ENV,
  port: parsedEnvironment.data.PORT,
  clientOrigins: [...new Set([
    parsedEnvironment.data.CLIENT_URL,
    ...(parsedEnvironment.data.CLIENT_URLS || '').split(',').map((url) => url.trim()).filter(Boolean),
  ].map((url) => new URL(url).origin))],
  clientUrl: new URL(parsedEnvironment.data.CLIENT_URL).origin,
  mongoUri: parsedEnvironment.data.MONGODB_URI,
  itemVisionApiKey: settings.ITEM_VISION_API_KEY,
  itemVisionModel: settings.ITEM_VISION_MODEL,
  google: settings.GOOGLE_CLIENT_ID ? {
    clientId: settings.GOOGLE_CLIENT_ID,
    clientSecret: settings.GOOGLE_CLIENT_SECRET,
    redirectUri: new URL('/api/auth/google/callback', settings.CLIENT_URL).href,
  } : null,
  jwtSecret: parsedEnvironment.data.JWT_SECRET,
  jwtExpiresIn: parsedEnvironment.data.JWT_EXPIRES_IN,
  jwtCookieMaxAge: (() => {
    const [, value, unit] = parsedEnvironment.data.JWT_EXPIRES_IN.match(/^(\d+)([smhd])$/)
    const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit]
    return Number(value) * unitMs
  })(),
}
