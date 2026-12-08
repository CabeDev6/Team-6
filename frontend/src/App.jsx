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

  function handleLogin(event) {
    event.preventDefault()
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

        <form className="login-form" onSubmit={handleLogin}>
          <label htmlFor="email">Email</label>
          <input
            autoComplete="email"
            id="email"
            name="email"
            required
            type="email"
          />

          <label htmlFor="password">Password</label>
          <input
            autoComplete="current-password"
            id="password"
            name="password"
            required
            type="password"
          />

          <button className="login-button" type="submit">Log in</button>
        </form>

        <button
          className="account-button"
          onClick={() => setMessage('Account creation is not available yet.')}
          type="button"
        >
          Make an account
        </button>
        <p aria-live="polite" className="login-message">{message}</p>
      </section>
    </main>
  )
}

export default App
