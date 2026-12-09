import { env } from '../config/env.js'

export async function sendVerificationMail({ email, code }) {
  if (env.verificationWebhookUrl) {
    const response = await fetch(env.verificationWebhookUrl, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.verificationWebhookSecret}`,
      },
      body: JSON.stringify({ email, code }),
    })
    if (!response.ok) throw new Error('Verification delivery failed')
  } else {
    console.info('CampusFind development verification', email, code)
  }
}
