import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
const AccountPage = lazy(() => import('./pages/AccountPage.jsx'))
const MyReportsPage = lazy(() => import('./pages/MyReportsPage.jsx'))
const ClaimedItemsPage = lazy(() => import('./pages/ClaimedItemsPage.jsx'))
const ClaimRequestsPage = lazy(() => import('./pages/ClaimRequestsPage.jsx'))
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'))
const FoundPage = lazy(() => import('./pages/FoundPage.jsx'))
const LandingPage = lazy(() => import('./pages/LandingPage.jsx'))
const LostPage = lazy(() => import('./pages/LostPage.jsx'))
const MatchedPage = lazy(() => import('./pages/MatchedPage.jsx'))
import './App.css'
import VoiceAssistant from './assistant/VoiceAssistant.jsx'

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <VoiceAssistant>
          <Suspense fallback={<main className="route-loading-fallback" role="status">Loading page…</main>}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/lost" element={<LostPage />} />
              <Route path="/found" element={<FoundPage />} />
              <Route path="/matched" element={<MatchedPage />} />
              <Route path="/claimed" element={<ProtectedRoute><ClaimedItemsPage /></ProtectedRoute>} />
              <Route path="/my-reports" element={<ProtectedRoute><MyReportsPage /></ProtectedRoute>} />
              <Route path="/claims" element={<ProtectedRoute><ClaimRequestsPage /></ProtectedRoute>} />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route
                path="/account"
                element={(
                  <ProtectedRoute>
                    <AccountPage />
                  </ProtectedRoute>
                )}
              />
            </Routes>
          </Suspense>
        </VoiceAssistant>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
