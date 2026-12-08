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
  const [message, setMessage] = useState('')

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

  function navigate(path) {
    window.history.pushState({}, '', path)
    setPathname(path)
    setMessage('')
  }

  function handleSubmit(event) {
    event.preventDefault()

    if (isCreatingAccount) {
      const formData = new FormData(event.currentTarget)
      if (formData.get('password') !== formData.get('confirmPassword')) {
        setMessage('Passwords do not match.')
        return
      }
    }

    navigate('/dashboard')
  }

  if (pathname === '/dashboard') {
    return (
      <main className="dashboard-page" style={styleVariables}>
        <h1>Dashboard</h1>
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

            <button className="login-button" type="submit">
              {isCreatingAccount ? 'Create account' : 'Log in'}
            </button>
          </form>

          <button
            className="account-button"
            onClick={() => {
              setIsCreatingAccount((creating) => !creating)
              setMessage('')
            }}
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
