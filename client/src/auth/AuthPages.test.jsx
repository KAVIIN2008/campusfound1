import { clearCsrfToken } from './authApi.js'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthContext.jsx'
import AuthPage from '../pages/AuthPage.jsx'
import Navbar from '../components/Navbar.jsx'
import ProtectedRoute from '../components/ProtectedRoute.jsx'

const student = {
  id: 'student-id',
  fullName: 'Campus Student',
  email: 'student@example.com',
  role: 'STUDENT',
}

const faculty = {
  id: 'faculty-id',
  fullName: 'Faculty Member',
  email: 'faculty@example.com',
  role: 'FACULTY',
}

function installFetchMock(sessionUser, initiallyAuthenticated = false) {
  const fetchMock = vi.fn(async (url) => {
    const path = new URL(url, window.location.origin).pathname
    if (path === '/api/auth/me') {
      if (initiallyAuthenticated) {
        return Response.json({ success: true, data: { user: sessionUser } })
      }
      return Response.json(
        { success: false, message: 'Authentication is required.' },
        { status: 401 },
      )
    }

    if (path === '/api/auth/csrf') {
      return Response.json({ success: true, data: { csrfToken: 'test-csrf-token' } })
    }

    if (path === '/api/auth/register') {
      return Response.json({ data: { verificationRequired: true } }, { status: 202 })
    }

    if (path === '/api/auth/login' || path === '/api/auth/verify-email') {
      const user = sessionUser
      return Response.json({
        success: true,
        message: 'Signed in successfully.',
        data: { user },
      })
    }

    throw new Error(`Unexpected authentication request: ${path}`)
  })

  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderAuthRoute(mode, sessionUser) {
  const fetchMock = installFetchMock(sessionUser)
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[`/${mode}`]}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/" element={<Navbar />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  return fetchMock
}

afterEach(() => {
  clearCsrfToken()
  cleanup()
  vi.unstubAllGlobals()
})

describe('CampusFind authentication pages', () => {
  it('logs in and shows the Student role from the authenticated user response', async () => {
    const fetchMock = renderAuthRoute('login', student)
    await screen.findByRole('heading', { name: 'Welcome back.' })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: student.email } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secure-password-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    const profileButton = await screen.findByRole('button', { name: 'Open profile menu' })
    fireEvent.click(profileButton)
    expect(screen.getByText(student.fullName)).toBeTruthy()
    expect(screen.getByRole('link', { name: student.email }).getAttribute('href'))
      .toBe(`mailto:${student.email}`)
    expect(screen.getByText('Student · Campus member')).toBeTruthy()
    const loginCall = fetchMock.mock.calls.find(([url]) => url.endsWith('/api/auth/login'))
    expect(JSON.parse(loginCall[1].body)).not.toHaveProperty('role')
  })

  it('registers a Faculty role selected by the user and renders the server profile', async () => {
    const fetchMock = renderAuthRoute('register', faculty)
    await screen.findByRole('heading', { name: 'Join your campus network.' })
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: faculty.fullName } })
    fireEvent.change(screen.getByLabelText('Account type'), { target: { value: 'FACULTY' } })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: faculty.email } })
    fireEvent.change(screen.getByLabelText(/Password/), { target: { value: 'faculty-password-456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    const codeInput = await screen.findByLabelText('Verification code')
    fireEvent.change(codeInput, { target: { value: 'a'.repeat(64) } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }))

    const profileButton = await screen.findByRole('button', { name: 'Open profile menu' })
    fireEvent.click(profileButton)
    expect(screen.getByText(faculty.fullName)).toBeTruthy()
    expect(screen.getByRole('link', { name: faculty.email }).getAttribute('href'))
      .toBe(`mailto:${faculty.email}`)
    expect(screen.getByText('Faculty (self-reported) · Campus member')).toBeTruthy()
    const registerCall = fetchMock.mock.calls.find(([url]) => url.endsWith('/api/auth/register'))
    expect(JSON.parse(registerCall[1].body).role).toBe('FACULTY')
  })

  it('surfaces API errors on the login form', async () => {
    const fetchMock = installFetchMock(student)
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(url, window.location.origin).pathname
      if (path === '/api/auth/me') {
        return Response.json({ success: false, message: 'Authentication is required.' }, { status: 401 })
      }
      if (path === '/api/auth/csrf') {
        return Response.json({ success: true, data: { csrfToken: 'test-csrf-token' } })
      }
      return Response.json({ success: false, message: 'Email or password is incorrect.' }, { status: 401 })
    })
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes><Route path="/login" element={<AuthPage mode="login" />} /></Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
    await screen.findByRole('heading', { name: 'Welcome back.' })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: student.email } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'bad-password-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/incorrect/i))
  })

  it('shows the three-minute lockout message returned by the login API', async () => {
    const fetchMock = installFetchMock(student)
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(url, window.location.origin).pathname
      if (path === '/api/auth/me') {
        return Response.json({ success: false, message: 'Authentication is required.' }, { status: 401 })
      }
      if (path === '/api/auth/csrf') {
        return Response.json({ success: true, data: { csrfToken: 'test-csrf-token' } })
      }
      return Response.json(
        { success: false, message: 'Too many incorrect login attempts. Please try again in 3 minutes.' },
        { status: 429 },
      )
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes><Route path="/login" element={<AuthPage mode="login" />} /></Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
    await screen.findByRole('heading', { name: 'Welcome back.' })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: student.email } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'bad-password-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Login' }))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/try again in 3 minutes/i))
  })

  it('restores a Faculty profile from the persistent authenticated session', async () => {
    installFetchMock(faculty, true)
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes><Route path="/" element={<Navbar />} /></Routes>
        </MemoryRouter>
      </AuthProvider>,
    )

    const profileButton = await screen.findByRole('button', { name: 'Open profile menu' })
    fireEvent.click(profileButton)
    expect(screen.getByText(faculty.fullName)).toBeTruthy()
    expect(screen.getByRole('link', { name: faculty.email })).toBeTruthy()
    expect(screen.getByText('Faculty (self-reported) · Campus member')).toBeTruthy()
  })

  it('redirects unauthenticated visitors from protected account routes to login', async () => {
    installFetchMock(student)
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/account']}>
          <Routes>
            <Route
              path="/account"
              element={<ProtectedRoute><h1>Private account</h1></ProtectedRoute>}
            />
            <Route path="/login" element={<AuthPage mode="login" />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    )

    expect(await screen.findByRole('heading', { name: 'Welcome back.' })).toBeTruthy()
  })
})
