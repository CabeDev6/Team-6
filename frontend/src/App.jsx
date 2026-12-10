import { useEffect, useState } from 'react'
import siteConfig from './config/siteConfig.js'
import './App.css'

function resolvePath(pathname) {
  return pathname === '/dashboard' ? '/dashboard' : '/login'
}

function App() {
  const [pathname, setPathname] = useState(() =>
    resolvePath(window.location.pathname),
  )
  const [isCreatingAccount, setIsCreatingAccount] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [message, setMessage] = useState('')
  const [user, setUser] = useState(null)

  const styleVariables = {
    '--page-background': siteConfig.backgroundColor,
    '--accent': siteConfig.accentColor,
  }

  useEffect(() => {
    function syncPath() {
      const nextPath = resolvePath(window.location.pathname)
      if (window.location.pathname !== nextPath) {
        window.history.replaceState({}, '', nextPath)
      }
      setPathname(nextPath)
    }

    syncPath()
    window.addEventListener('popstate', syncPath)
    return () => window.removeEventListener('popstate', syncPath)
  }, [])

  useEffect(() => {
    let isActive = true

    async function restoreSession() {
      try {
        const response = await fetch('/api/auth/me')
        if (response.status === 401) {
          if (window.location.pathname === '/dashboard') {
            window.history.replaceState({}, '', '/login')
            setPathname('/login')
          }
          return
        }

        const data = await response.json()
        if (!response.ok) {
          throw new Error(data.error || 'Could not verify your session.')
        }

        if (isActive) {
          setUser(data.user)
          if (window.location.pathname !== '/dashboard') {
            window.history.replaceState({}, '', '/dashboard')
            setPathname('/dashboard')
          }
        }
      } catch {
        if (isActive) {
          setMessage('Could not connect to the server. Please try again.')
        }
      } finally {
        if (isActive) {
          setIsCheckingSession(false)
        }
      }
    }

    restoreSession()
    return () => {
      isActive = false
    }
  }, [])

  function navigate(path) {
    window.history.pushState({}, '', path)
    setPathname(path)
    setMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)

    if (isCreatingAccount) {
      if (formData.get('password') !== formData.get('confirmPassword')) {
        setMessage('Passwords do not match.')
        return
      }
    }

    setIsSubmitting(true)
    setMessage('')

    try {
      const response = await fetch(
        isCreatingAccount ? '/api/auth/register' : '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: formData.get('username'),
            password: formData.get('password'),
          }),
        },
      )
      const data = await response.json()

      if (!response.ok) {
        setMessage(data.error || 'Could not sign in. Please try again.')
        return
      }

      setUser(data.user)
      navigate('/dashboard')
    } catch {
      setMessage('Could not connect to the server. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) {
        throw new Error('Could not sign out.')
      }

      setUser(null)
      navigate('/login')
    } catch {
      setMessage('Could not sign out. Please try again.')
    }
  }

  if (pathname === '/dashboard') {
    if (isCheckingSession) {
      return (
        <main className="dashboard-page" style={styleVariables}>
          <p>Checking your account...</p>
        </main>
      )
    }

    return (
      <main className="dashboard-page" style={styleVariables}>
        <div className="dashboard-header">
          <div>
            <h1>Dashboard</h1>
            {user && <p>Signed in as {user.username}</p>}
            {!user && <p aria-live="polite">{message}</p>}
          </div>
          {user ? (
            <button className="account-button" onClick={handleLogout} type="button">
              Sign out
            </button>
          ) : (
            <button className="account-button" onClick={() => navigate('/login')} type="button">
              Go to sign in
            </button>
          )}
        </div>
      </main>
    )
  }

  return (
    <main className="login-page" style={styleVariables}>
      <section className="login-content">
        <header className="brand">
          <h1>{siteConfig.name}</h1>
          <p>{siteConfig.tagline}</p>
        </header>

        <div className="login-card">
          <h2 className="card-title">
            {isCreatingAccount ? 'Create an account' : 'Log in'}
          </h2>
          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="username">Username</label>
            <input
              autoComplete="username"
              id="username"
              name="username"
              required
              type="text"
            />

            <label htmlFor="password">Password</label>
            <input
              autoComplete={isCreatingAccount ? 'new-password' : 'current-password'}
              id="password"
              name="password"
              required
              type="password"
            />

            {isCreatingAccount && (
              <>
                <label htmlFor="confirmPassword">Confirm password</label>
                <input
                  autoComplete="new-password"
                  id="confirmPassword"
                  name="confirmPassword"
                  required
                  type="password"
                />
              </>
            )}

            <button className="login-button" disabled={isSubmitting} type="submit">
              {isSubmitting
                ? 'Please wait...'
                : isCreatingAccount
                  ? 'Create account'
                  : 'Log in'}
            </button>
          </form>

          <button
            className="account-button"
            onClick={() => {
              setIsCreatingAccount((creating) => !creating)
              setMessage('')
            }}
            disabled={isSubmitting}
            type="button"
          >
            {isCreatingAccount ? 'Have an account? Sign in' : 'Make an account'}
          </button>
          <p aria-live="polite" className="login-message">{message}</p>
        </div>
      </section>
    </main>
  )
}

export default App
