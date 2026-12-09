import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  Box,
  ChevronDown,
  CircleUserRound,
  ClipboardList,
  GraduationCap,
  LogOut,
  Menu,
  Search,
  X,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import UserProfileSummary from './UserProfileSummary.jsx'
import './Navbar.css'

const navigation = [
  { label: 'Home', to: '/' },
  { label: 'Lost Items', to: '/lost' },
  { label: 'Found Items', to: '/found' },
  { label: 'Matched', to: '/matched' },
]

function getInitials(fullName = '') {
  return fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'U'
}

function getFirstName(fullName = '') {
  const firstName = fullName.trim().split(/\s+/)[0] || 'there'
  return firstName.charAt(0).toLocaleUpperCase() + firstName.slice(1)
}

function getRoleLabel(role = '') {
  if (role === 'FACULTY') return 'Faculty (self-reported)'
  if (role === 'STUDENT') return 'Student'
  return role.charAt(0) + role.slice(1).toLowerCase()
}

function getMemberSince(createdAt) {
  if (!createdAt) return 'Campus member'
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return 'Campus member'
  return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' }).format(date)
}

function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  const headerActionsRef = useRef(null)
  const { pathname } = useLocation()
  const { user, logout, isSubmitting, error } = useAuth()

  const closeOverlays = () => {
    setIsProfileOpen(false)
    setIsNotificationsOpen(false)
  }

  const closeMenu = () => {
    setIsMenuOpen(false)
    closeOverlays()
  }

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!headerActionsRef.current?.contains(event.target)) closeOverlays()
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeOverlays()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const isActiveLink = (to) => pathname === to

  const handleLogout = async () => {
    try {
      await logout()
      closeMenu()
    } catch {
      // Keep the account panel open so the user can read the logout error.
    }
  }

  const roleLabel = getRoleLabel(user?.role)
  const initials = getInitials(user?.fullName)

  return (
    <header className="site-header">
      <div className="navbar page-width">
        <Link className="brand" to="/" aria-label="CampusFind home" onClick={closeMenu}>
          <span className="brand-mark" aria-hidden="true">
            <Box />
          </span>
          <span className="brand-copy">
            <span className="brand-name">CampusFind</span>
            <span className="brand-subtitle">Campus Lost &amp; Found Network</span>
          </span>
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map(({ label, to }) => (
            <Link
              key={label}
              to={to}
              aria-current={isActiveLink(to) ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="header-actions" ref={headerActionsRef}>
          {user ? (
            <div className="signed-in-actions">
              <button
                  className="notification-trigger"
                  type="button"
                  aria-label="Notifications"
                  aria-expanded={isNotificationsOpen}
                  aria-controls="campusfind-notifications"
                  onClick={() => {
                    setIsNotificationsOpen((open) => !open)
                    setIsProfileOpen(false)
                  }}
                >
                  <Bell aria-hidden="true" />
                </button>
                {isNotificationsOpen && (
                  <section
                    className="header-popover notification-popover"
                    id="campusfind-notifications"
                    aria-label="Notifications"
                  >
                    <div className="popover-title-row">
                      <strong>Notifications</strong>
                      <span className="notification-status">All caught up</span>
                    </div>
                    <div className="notification-empty-state">
                      <span className="notification-empty-icon" aria-hidden="true">
                        <Bell />
                      </span>
                      <strong>No notifications yet</strong>
                      <p>New updates will appear here when CampusFind notifications are available.</p>
                    </div>
                  </section>
                )}

              <span className="header-action-divider" aria-hidden="true" />

              <div className="header-popover-anchor profile-anchor">
                <button
                  className="profile-trigger"
                  type="button"
                  aria-label="Open profile menu"
                  aria-expanded={isProfileOpen}
                  aria-controls="campusfind-profile-menu"
                  onClick={() => {
                    setIsProfileOpen((open) => !open)
                    setIsNotificationsOpen(false)
                  }}
                >
                  <span className="profile-avatar" aria-hidden="true">
                    {user.profileImageUrl ? (
                      <img src={user.profileImageUrl} alt="" />
                    ) : (
                      initials
                    )}
                  </span>
                  <span className="profile-trigger-copy">
                    <strong>Welcome back, {getFirstName(user.fullName)}!</strong>
                    <span>{roleLabel} · Campus member</span>
                  </span>
                  <ChevronDown className="profile-chevron" aria-hidden="true" />
                </button>

                {isProfileOpen && (
                  <section
                    className="header-popover profile-popover"
                    id="campusfind-profile-menu"
                    aria-label="Account menu"
                  >
                    <div className="profile-popover-identity">
                      <span className="profile-avatar profile-avatar--large" aria-hidden="true">
                        {user.profileImageUrl ? (
                          <img src={user.profileImageUrl} alt="" />
                        ) : (
                          initials
                        )}
                      </span>
                      <div className="profile-popover-user">
                        <span className="profile-welcome-label">Signed in as</span>
                        <strong>{user.fullName}</strong>
                        <a href={'mailto:' + user.email}>{user.email}</a>
                        <span className="profile-role-chip">{roleLabel}</span>
                      </div>
                    </div>

                    <div className="profile-summary-grid">
                      <div className="profile-summary-card profile-summary-card--role">
                        <GraduationCap aria-hidden="true" />
                        <span>Account type</span>
                        <strong>{roleLabel}</strong>
                      </div>
                      <div className="profile-summary-card profile-summary-card--member">
                        <ClipboardList aria-hidden="true" />
                        <span>Member since</span>
                        <strong>{getMemberSince(user.createdAt)}</strong>
                      </div>
                    </div>

                    <div className="profile-menu-links">
                      <Link to="/account" onClick={closeMenu}>
                        <CircleUserRound aria-hidden="true" />
                        <span>My Profile</span>
                      </Link>
                      <Link to="/my-reports" onClick={closeMenu}>
                        <ClipboardList aria-hidden="true" />
                        <span>My Reports</span>
                      </Link>
                      <Link to="/claims" onClick={closeMenu}>
                        <ClipboardList aria-hidden="true" />
                        <span>Claim Requests</span>
                      </Link>
                      <Link to="/claimed" onClick={closeMenu}>
                        <Box aria-hidden="true" />
                        <span>Claimed Items</span>
                      </Link>
                      <Link to="/lost" onClick={closeMenu}>
                        <Search aria-hidden="true" />
                        <span>Browse Lost Items</span>
                      </Link>
                      <Link to="/found" onClick={closeMenu}>
                        <Box aria-hidden="true" />
                        <span>Browse Found Items</span>
                      </Link>
                    </div>

                    {error && <span className="nav-auth-error" role="alert">{error}</span>}

                    <button
                      className="profile-logout-button"
                      type="button"
                      onClick={handleLogout}
                      disabled={isSubmitting}
                    >
                      <LogOut aria-hidden="true" />
                      <span>{isSubmitting ? 'Logging out…' : 'Log Out'}</span>
                    </button>
                  </section>
                )}
              </div>
            </div>
          ) : (
            <div className="nav-guest-actions">
              <Link className="nav-register-link" to="/register">Register</Link>
              <Link className="login-button" to="/login">
                <CircleUserRound aria-hidden="true" />
                Login
              </Link>
            </div>
          )}
        </div>

        <button
          className="menu-toggle"
          type="button"
          aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={isMenuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setIsMenuOpen((open) => !open)}
        >
          {isMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>

      {isMenuOpen && (
        <nav className="mobile-nav page-width" id="mobile-navigation" aria-label="Mobile navigation">
          {navigation.map(({ label, to }) => (
            <Link
              key={label}
              to={to}
              aria-current={isActiveLink(to) ? 'page' : undefined}
              onClick={closeMenu}
            >
              {label}
            </Link>
          ))}
          {user ? (
            <div className="mobile-account">
              <UserProfileSummary user={user} />
              <Link to="/account" onClick={closeMenu}>My Profile</Link>
              <button type="button" onClick={handleLogout} disabled={isSubmitting}>
                {isSubmitting ? 'Logging out…' : 'Log out'}
              </button>
              {error && <span className="nav-auth-error" role="alert">{error}</span>}
            </div>
          ) : (
            <div className="mobile-auth-actions">
              <Link className="login-button" to="/login" onClick={closeMenu}>
                <CircleUserRound aria-hidden="true" />
                Login
              </Link>
              <Link to="/register" onClick={closeMenu}>Create an account</Link>
            </div>
          )}
        </nav>
      )}
    </header>
  )
}

export default Navbar
