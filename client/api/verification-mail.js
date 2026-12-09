import { timingSafeEqual } from 'node:crypto'

function safeEqual(left, right) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store')

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return response.status(405).json({ error: 'Method not allowed.' })
  }

  const expectedSecret = process.env.VERIFICATION_WEBHOOK_SECRET
  const authorization = request.headers.authorization || ''
  const suppliedSecret = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : ''

  if (!expectedSecret || !suppliedSecret || !safeEqual(suppliedSecret, expectedSecret)) {
    return response.status(401).json({ error: 'Unauthorized.' })
  }

  const { email, code } = request.body || {}
  if (
    typeof email !== 'string' ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof code !== 'string' ||
    !/^[a-f0-9]{64}$/.test(code)
  ) {
    return response.status(400).json({ error: 'Invalid verification payload.' })
  }

  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.RESEND_FROM_EMAIL
  if (!apiKey || !from) {
    return response.status(503).json({ error: 'Email delivery is not configured.' })
  }

  const safeCode = escapeHtml(code)
  const safeEmail = escapeHtml(email)
  const message = {
    from,
    to: [email],
    subject: 'Your CampusFind verification code',
    text: `Your CampusFind email verification code is: ${code}\n\nThis code expires in 30 minutes. If you did not request this, you can ignore this email.`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172b3a;line-height:1.5"><main style="max-width:520px;margin:32px auto;padding:28px;border:1px solid #e5e7eb;border-radius:16px"><p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#0f766e;font-weight:700">CampusFind</p><h1 style="font-size:24px">Verify your email</h1><p>Use this code to finish creating your CampusFind account:</p><p style="font-family:monospace;font-size:18px;letter-spacing:1px;overflow-wrap:anywhere;background:#f3f4f6;padding:16px;border-radius:8px">${safeCode}</p><p>This code expires in <strong>30 minutes</strong>.</p><p style="font-size:12px;color:#6b7280">Sent to ${safeEmail}. If you did not request this, you can ignore this email.</p></main></body></html>`,
  }

  try {
    const mailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(8000),
    })

    if (!mailResponse.ok) {
      // Do not log the recipient, verification code, or provider credentials.
      const details = await mailResponse.json().catch(() => ({}))
      console.error('Resend rejected a verification email:', details.name || mailResponse.status)
      return response.status(502).json({ error: 'The email provider rejected the message.' })
    }

    return response.status(200).json({ accepted: true })
  } catch {
    console.error('Resend verification delivery request failed.')
    return response.status(502).json({ error: 'Email delivery is temporarily unavailable.' })
  }
}
