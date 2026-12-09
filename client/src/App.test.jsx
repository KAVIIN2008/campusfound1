import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'

vi.mock('./auth/AuthContext.jsx', () => ({
  AuthProvider: ({ children }) => children,
}))

vi.mock('./auth/useAuth.js', () => ({
  useAuth: () => ({
    user: null,
    logout: vi.fn(),
    isSubmitting: false,
    error: '',
  }),
}))

afterEach(() => {
  cleanup()
  window.history.pushState({}, '', '/')
})

describe('lazy application routes', () => {
  it('loads the landing page through the route suspense boundary', async () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    expect(await screen.findByRole('heading', {
      name: 'Lost something? Found something?',
    })).toBeTruthy()
  })
})
