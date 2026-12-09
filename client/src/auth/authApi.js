let csrfTokenPromise

export function clearCsrfToken() {
  csrfTokenPromise = undefined
}

export function getCsrfToken() {
  if (!csrfTokenPromise) {
    const pending = authRequest('/csrf').then(({ data }) => {
      if (typeof data?.csrfToken !== 'string' || !data.csrfToken) {
        throw new Error('Request verification token was missing. Please try again.')
      }
      return data.csrfToken
    })
    csrfTokenPromise = pending
    void pending.catch(() => {
      if (csrfTokenPromise === pending) clearCsrfToken()
    })
  }
  return csrfTokenPromise
}

export function invalidateCsrfToken(status, token) {
  if (status !== 403 || !token || !csrfTokenPromise) return
  const pending = csrfTokenPromise
  void pending.then(current => {
    if (pending === csrfTokenPromise && current === token) clearCsrfToken()
  }, () => {})
}

export class AuthApiError extends Error {
  constructor(message, status, errors = []) {
    super(message)
    this.name = 'AuthApiError'
    this.status = status
    this.errors = errors
  }
}

export async function authRequest(path, { method = 'GET', body, csrfToken } = {}) {
  const headers = new Headers()
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken)

  const response = await fetch(`/api/auth${path}`, {
    method,
    headers,
    credentials: 'include',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })

  let result = null
  try {
    const responseText = await response.text()
    if (responseText.trim()) result = JSON.parse(responseText)
  } catch {
    // Gateways can return an empty body or HTML when the API is unavailable.
    // Convert that into the same controlled error shape as an API JSON error.
  }

  if (!response.ok) {
    invalidateCsrfToken(response.status, csrfToken)
    const isApiError = result && typeof result === 'object' && !Array.isArray(result)
    const fallbackMessage = response.status >= 500
      ? 'The authentication service is temporarily unavailable. Please try again.'
      : 'The authentication request failed.'
    throw new AuthApiError(
      isApiError && typeof result.message === 'string' ? result.message : fallbackMessage,
      response.status,
      isApiError && Array.isArray(result.errors) ? result.errors : [],
    )
  }

  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new AuthApiError(
      'The authentication service returned an invalid response. Please try again.',
      response.status,
    )
  }

  return result
}

export async function startGoogleSignIn({ forDeletion = false } = {}) {
  const csrfToken = await getCsrfToken()
  const { data } = await authRequest(forDeletion ? '/google/delete/start' : '/google/start', {
    method: 'POST', csrfToken,
  })
  const destination = new URL(data.url)
  if (destination.origin !== 'https://accounts.google.com' || destination.pathname !== '/o/oauth2/v2/auth') {
    throw new Error('Google returned an unexpected sign-in address.')
  }
  window.location.assign(destination.href)
}
