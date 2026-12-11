import { useEffect, useState } from 'react'
import siteConfig from './config/siteConfig.js'
import './App.css'

function resolvePath(pathname) {
  return pathname === '/dashboard' ? '/dashboard' : '/login'
}

function parseAmountCents(value) {
  const amount = typeof value === 'string' ? value.trim() : ''
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) {
    return null
  }

  const [dollars, cents = ''] = amount.split('.')
  const amountCents = Number(dollars) * 100 + Number(cents.padEnd(2, '0'))
  return Number.isSafeInteger(amountCents) && amountCents > 0
    ? amountCents
    : null
}

function limitAmountToTwoDecimals(input) {
  const value = input.value
  const match = value.match(/^(\d+)(?:\.(\d*))?/)

  if (!match) {
    input.value = ''
    return
  }

  const [, dollars, cents = ''] = match
  input.value = cents
    ? `${dollars}.${cents.slice(0, 2)}`
    : dollars
}

async function fetchDashboardData() {
  const [categoriesResponse, transactionsResponse] = await Promise.all([
    fetch('/api/transactions/categories'),
    fetch('/api/transactions'),
  ])
  const [categoriesData, transactionsData] = await Promise.all([
    categoriesResponse.json(),
    transactionsResponse.json(),
  ])

  if (!categoriesResponse.ok) {
    throw new Error(categoriesData.error || 'Could not load categories.')
  }
  if (!transactionsResponse.ok) {
    throw new Error(transactionsData.error || 'Could not load transactions.')
  }

  return {
    categories: categoriesData.categories,
    transactions: transactionsData.transactions,
  }
}

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

function App() {
  const [pathname, setPathname] = useState(() =>
    resolvePath(window.location.pathname),
  )
  const [isCreatingAccount, setIsCreatingAccount] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [message, setMessage] = useState('')
  const [user, setUser] = useState(null)
  const [transactionCategories, setTransactionCategories] = useState({
    spending: [],
    income: [],
  })
  const [transactions, setTransactions] = useState([])
  const [transactionType, setTransactionType] = useState('spending')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false)
  const [isSavingTransaction, setIsSavingTransaction] = useState(false)
  const [transactionMessage, setTransactionMessage] = useState('')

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

          setIsLoadingTransactions(true)
          try {
            const dashboardData = await fetchDashboardData()
            if (isActive) {
              setTransactionCategories(dashboardData.categories)
              setTransactions(dashboardData.transactions)
              setSelectedCategory(dashboardData.categories.spending[0] ?? '')
            }
          } catch (error) {
            if (isActive) {
              setTransactionMessage(
                error.message || 'Could not load your transactions.',
              )
            }
          } finally {
            if (isActive) {
              setIsLoadingTransactions(false)
            }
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
      setIsLoadingTransactions(true)
      try {
        const dashboardData = await fetchDashboardData()
        setTransactionCategories(dashboardData.categories)
        setTransactions(dashboardData.transactions)
        setSelectedCategory(dashboardData.categories.spending[0] ?? '')
      } catch (error) {
        setTransactionMessage(
          error.message || 'Could not load your transactions.',
        )
      } finally {
        setIsLoadingTransactions(false)
      }
    } catch {
      setMessage('Could not connect to the server. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleTransactionSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const amountCents = parseAmountCents(formData.get('amount'))
    const localDateTime = String(formData.get('occurredAt') || '')
    const occurredAt = new Date(localDateTime)

    if (amountCents === null) {
      setTransactionMessage('Enter a positive amount with up to two decimal places.')
      return
    }

    if (!localDateTime || Number.isNaN(occurredAt.getTime())) {
      setTransactionMessage('Enter a valid date and time.')
      return
    }

    setIsSavingTransaction(true)
    setTransactionMessage('')

    try {
      const response = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountCents,
          type: transactionType,
          category: selectedCategory,
          occurredAt: occurredAt.toISOString(),
          notes: formData.get('notes'),
        }),
      })
      const data = await response.json()

      if (!response.ok) {
        setTransactionMessage(data.error || 'Could not save this transaction.')
        return
      }

      setTransactions((currentTransactions) =>
        [...currentTransactions, data.transaction].sort(
          (left, right) =>
            Date.parse(right.occurredAt) - Date.parse(left.occurredAt),
        ),
      )
      setTransactionMessage('Transaction added.')
      form.reset()
      setTransactionType('spending')
      setSelectedCategory(transactionCategories.spending[0] ?? '')
    } catch {
      setTransactionMessage('Could not connect to the server. Please try again.')
    } finally {
      setIsSavingTransaction(false)
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) {
        throw new Error('Could not sign out.')
      }

      setUser(null)
      setTransactions([])
      setTransactionCategories({ spending: [], income: [] })
      setTransactionType('spending')
      setSelectedCategory('')
      setTransactionMessage('')
      navigate('/login')
    } catch {
      setMessage('Could not sign out. Please try again.')
    }
  }

  if (pathname === '/dashboard') {
    if (isCheckingSession) {
      return (
        <main className="dashboard-page" style={styleVariables}>
          <div className="dashboard-content">
            <p>Checking your account...</p>
          </div>
        </main>
      )
    }

    return (
      <main className="dashboard-page" style={styleVariables}>
        <div className="dashboard-content">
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

          {user && (
            <>
              <section className="transaction-panel" aria-labelledby="transaction-form-title">
                <h2 id="transaction-form-title">Log a transaction</h2>
                <form className="transaction-form" onSubmit={handleTransactionSubmit}>
                  <div className="transaction-field">
                    <label htmlFor="transactionAmount">Amount (USD)</label>
                    <input
                      id="transactionAmount"
                      inputMode="decimal"
                      min="0.01"
                      name="amount"
                      onInput={(event) => limitAmountToTwoDecimals(event.currentTarget)}
                      placeholder="0.00"
                      required
                      step="0.01"
                      type="number"
                    />
                  </div>

                  <div className="transaction-field">
                    <label htmlFor="transactionType">Type</label>
                    <select
                      id="transactionType"
                      name="type"
                      onChange={(event) => {
                        const nextType = event.target.value
                        setTransactionType(nextType)
                        setSelectedCategory(
                          transactionCategories[nextType][0] ?? '',
                        )
                      }}
                      value={transactionType}
                    >
                      <option value="spending">Spending</option>
                      <option value="income">Income</option>
                    </select>
                  </div>

                  <div className="transaction-field">
                    <label htmlFor="transactionCategory">Category</label>
                    <select
                      disabled={transactionCategories[transactionType].length === 0}
                      id="transactionCategory"
                      name="category"
                      onChange={(event) => setSelectedCategory(event.target.value)}
                      required
                      value={selectedCategory}
                    >
                      {transactionCategories[transactionType].map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="transaction-field">
                    <label htmlFor="transactionDateTime">Date and time</label>
                    <input
                      id="transactionDateTime"
                      name="occurredAt"
                      required
                      type="datetime-local"
                    />
                  </div>

                  <div className="transaction-field transaction-notes-field">
                    <label htmlFor="transactionNotes">Notes (optional)</label>
                    <textarea
                      id="transactionNotes"
                      maxLength="1000"
                      name="notes"
                      rows="2"
                    />
                  </div>

                  <button
                    className="login-button transaction-submit"
                    disabled={
                      isSavingTransaction ||
                      isLoadingTransactions ||
                      transactionCategories[transactionType].length === 0
                    }
                    type="submit"
                  >
                    {isSavingTransaction ? 'Saving...' : 'Add transaction'}
                  </button>
                </form>
                <p aria-live="polite" className="transaction-message">
                  {isLoadingTransactions
                    ? 'Loading your transactions...'
                    : transactionMessage}
                </p>
              </section>

              <section className="transaction-panel" aria-labelledby="transactions-title">
                <div className="transactions-heading">
                  <h2 id="transactions-title">Transactions</h2>
                  <span>{transactions.length}</span>
                </div>

                {transactions.length === 0 && !isLoadingTransactions ? (
                  <p className="transactions-empty">No transactions yet.</p>
                ) : (
                  <div className="transaction-table-scroll">
                    <table className="transaction-table">
                      <thead>
                        <tr>
                          <th scope="col">Date and time</th>
                          <th scope="col">Type</th>
                          <th scope="col">Category</th>
                          <th className="amount-column" scope="col">Amount</th>
                          <th scope="col">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.map((transaction) => (
                          <tr key={transaction.id}>
                            <td>{new Date(transaction.occurredAt).toLocaleString()}</td>
                            <td>
                              {transaction.type === 'spending' ? 'Spending' : 'Income'}
                            </td>
                            <td>{transaction.category}</td>
                            <td className="amount-column">
                              {currencyFormatter.format(transaction.amountCents / 100)}
                            </td>
                            <td>{transaction.notes || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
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
