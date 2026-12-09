import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthApiError, authRequest, clearCsrfToken, getCsrfToken } from './authApi.js'
import { AuthContext } from './authContextValue.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true

    authRequest('/me')
      .then(({ data }) => {
        if (isMounted) setUser(data.user)
      })
      .catch((requestError) => {
        if (!isMounted || (requestError instanceof AuthApiError && requestError.status === 401)) return
        if (isMounted) setError(requestError.message)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const authenticate = useCallback(async (path, credentials) => {
    setIsSubmitting(true)
    setError('')
    try {
      const csrfToken = await getCsrfToken()
      const result = await authRequest(path, {
        method: 'POST',
        body: credentials,
        csrfToken,
      })
      if (result.data.verificationRequired) return result.data
      setUser(result.data.user)
      return result.data
    } catch (requestError) {
      setError(requestError.message)
      throw requestError
    } finally {
      setIsSubmitting(false)
    }
  }, [])

  const login = useCallback(
    (credentials) => authenticate('/login', credentials),
    [authenticate],
  )

  const register = useCallback(
    (details) => authenticate('/register', details),
    [authenticate],
  )

  const endSession = useCallback(async (path, method, body) => {
    setIsSubmitting(true)
    setError('')
    try {
      const csrfToken = await getCsrfToken()
      await authRequest(path, {
        method,
        body,
        csrfToken,
      })
      clearCsrfToken()
      setUser(null)
    } catch (requestError) {
      setError(requestError.message)
      throw requestError
    } finally {
      setIsSubmitting(false)
    }
  }, [])

  const clearError = useCallback(() => setError(''), [])
  const value = useMemo(() => ({
    user,
    isLoading,
    isSubmitting,
    error,
    login,
    register,
    logout: () => endSession('/logout', 'POST', {}),
    deleteAccount: (password) => endSession('/me', 'DELETE', { password }),
    verifyEmail: (details) => authenticate('/verify-email', details),
    clearError,
  }), [user, isLoading, isSubmitting, error, login, register, endSession, authenticate, clearError])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
