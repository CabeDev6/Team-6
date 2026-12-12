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

function toLocalDateTime(value = new Date()) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16)
}

async function fetchDashboardData() {
  const responses = await Promise.all([
    fetch('/api/transactions/categories'),
    fetch('/api/transactions'),
    fetch('/api/points'),
    fetch('/api/goals'),
  ])
  const [categoriesData, transactionsData, pointsData, goalsData] =
    await Promise.all(responses.map((response) => response.json()))

  const failedIndex = responses.findIndex((response) => !response.ok)
  if (failedIndex !== -1) {
    const data = [categoriesData, transactionsData, pointsData, goalsData][failedIndex]
    throw new Error(data.error || 'Could not load your dashboard.')
  }

  return {
    categories: categoriesData.categories,
    transactions: transactionsData.transactions,
    points: pointsData,
    goals: goalsData.goals,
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
  const [editingTransactionId, setEditingTransactionId] = useState(null)
  const [transactionDraft, setTransactionDraft] = useState({
    amount: '',
    occurredAt: toLocalDateTime(),
    notes: '',
  })
  const [points, setPoints] = useState(null)
  const [goals, setGoals] = useState([])
  const [isSavingGoal, setIsSavingGoal] = useState(false)
  const [gameMessage, setGameMessage] = useState('')
  const [isCheckingIn, setIsCheckingIn] = useState(false)

  const styleVariables = {
    '--page-background': siteConfig.backgroundColor,
    '--accent': siteConfig.accentColor,
  }

  function updatePoints(result) {
    setPoints((summary) => ({
      ...summary,
      ...result,
      checkedInToday: true,
      recent: [
        ...(result.events ?? []).map(({ kind, points: earned }) => ({
          kind,
          points: earned,
        })),
        ...(summary?.recent ?? []),
      ].slice(0, 10),
    }))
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
              setPoints(dashboardData.points)
              setGoals(dashboardData.goals)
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
        setPoints(dashboardData.points)
        setGoals(dashboardData.goals)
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
    const amountCents = parseAmountCents(transactionDraft.amount)
    const occurredAt = new Date(transactionDraft.occurredAt)

    if (amountCents === null) {
      setTransactionMessage('Enter a positive amount with up to two decimal places.')
      return
    }

    if (!transactionDraft.occurredAt || Number.isNaN(occurredAt.getTime())) {
      setTransactionMessage('Enter a valid date and time.')
      return
    }

    setIsSavingTransaction(true)
    setTransactionMessage('')

    try {
      const response = await fetch(
        editingTransactionId
          ? `/api/transactions/${editingTransactionId}`
          : '/api/transactions',
        {
        method: editingTransactionId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountCents,
          type: transactionType,
          category: selectedCategory,
          occurredAt: occurredAt.toISOString(),
          notes: transactionDraft.notes,
        }),
      })
      const data = await response.json()

      if (!response.ok) {
        setTransactionMessage(data.error || 'Could not save this transaction.')
        return
      }

      setTransactions((currentTransactions) => {
        const updated = editingTransactionId
          ? currentTransactions.map((transaction) =>
              transaction.id === data.transaction.id ? data.transaction : transaction,
            )
          : [...currentTransactions, data.transaction]
        return updated.sort(
          (left, right) =>
            Date.parse(right.occurredAt) - Date.parse(left.occurredAt),
        )
      })
      if (data.points) {
        updatePoints(data.points)
      }
      setTransactionMessage(
        editingTransactionId ? 'Transaction updated.' : 'Transaction added.',
      )
      setEditingTransactionId(null)
      setTransactionDraft({ amount: '', occurredAt: toLocalDateTime(), notes: '' })
      setTransactionType('spending')
      setSelectedCategory(transactionCategories.spending[0] ?? '')
    } catch {
      setTransactionMessage('Could not connect to the server. Please try again.')
    } finally {
      setIsSavingTransaction(false)
    }
  }

  function startEditingTransaction(transaction) {
    setEditingTransactionId(transaction.id)
    setTransactionType(transaction.type)
    setSelectedCategory(transaction.category)
    setTransactionDraft({
      amount: (transaction.amountCents / 100).toFixed(2),
      occurredAt: toLocalDateTime(transaction.occurredAt),
      notes: transaction.notes || '',
    })
    setTransactionMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEditingTransaction() {
    setEditingTransactionId(null)
    setTransactionDraft({ amount: '', occurredAt: toLocalDateTime(), notes: '' })
    setTransactionType('spending')
    setSelectedCategory(transactionCategories.spending[0] ?? '')
    setTransactionMessage('')
  }

  async function handleGoalSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const targetCents = parseAmountCents(formData.get('target'))
    if (targetCents === null) {
      setGameMessage('Enter a positive goal amount with up to two decimals.')
      return
    }

    setIsSavingGoal(true)
    setGameMessage('')
    try {
      const response = await fetch('/api/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.get('name'),
          targetCents,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        setGameMessage(data.error || 'Could not create this goal.')
        return
      }
      setGoals((currentGoals) => [data.goal, ...currentGoals])
      form.reset()
      setGameMessage('Goal created.')
    } catch {
      setGameMessage('Could not connect to the server. Please try again.')
    } finally {
      setIsSavingGoal(false)
    }
  }

  async function handleContributionSubmit(event, goal) {
    event.preventDefault()
    const form = event.currentTarget
    const amountCents = parseAmountCents(new FormData(form).get('amount'))
    if (amountCents === null) {
      setGameMessage('Enter a positive contribution amount.')
      return
    }

    setGameMessage('')
    try {
      const response = await fetch(`/api/goals/${goal.id}/contributions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountCents }),
      })
      const data = await response.json()
      if (!response.ok) {
        setGameMessage(data.error || 'Could not add to this goal.')
        return
      }
      setGoals((currentGoals) =>
        currentGoals.map((item) => item.id === goal.id ? data.goal : item),
      )
      updatePoints(data.points)
      setGameMessage(
        data.points.earned
          ? `Nice! You earned ${data.points.earned} points.`
          : 'Contribution added.',
      )
      form.reset()
    } catch {
      setGameMessage('Could not connect to the server. Please try again.')
    }
  }

  async function handleCheckIn() {
    setIsCheckingIn(true)
    setGameMessage('')
    try {
      const response = await fetch('/api/points/check-in', { method: 'POST' })
      const data = await response.json()
      if (!response.ok) {
        setGameMessage(data.error || 'Could not check in.')
        return
      }
      updatePoints(data.points)
      setGameMessage(
        data.points.alreadyCheckedIn
          ? 'You already checked in today. Keep your streak going!'
          : `Checked in! You earned ${data.points.earned} points.`,
      )
    } catch {
      setGameMessage('Could not connect to the server. Please try again.')
    } finally {
      setIsCheckingIn(false)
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
      setPoints(null)
      setGoals([])
      setEditingTransactionId(null)
      setTransactionMessage('')
      setGameMessage('')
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
              {points && (
                <section className="game-panel" aria-labelledby="game-title">
                  <div className="game-summary">
                    <div>
                      <p className="eyebrow">Your progress</p>
                      <h2 id="game-title">Level {points.level.level}</h2>
                    </div>
                    <div className="points-total">
                      <strong>{points.totalPoints}</strong>
                      <span>points</span>
                    </div>
                    <div className="streak-total">
                      <strong>{points.streak}</strong>
                      <span>day streak</span>
                    </div>
                  </div>
                  <div
                    className="level-progress"
                    role="progressbar"
                    aria-label="Progress to next level"
                    aria-valuemin="0"
                    aria-valuemax={points.level.pointsNeeded}
                    aria-valuenow={points.level.pointsIntoLevel}
                  >
                    <span
                      style={{
                        width: `${Math.min(
                          100,
                          (points.level.pointsIntoLevel / points.level.pointsNeeded) * 100,
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="progress-caption">
                    {points.level.pointsToNext} points to level {points.level.level + 1}
                  </p>
                  <div className="check-in-row">
                    <button
                      className="secondary-button"
                      disabled={isCheckingIn || points.checkedInToday}
                      onClick={handleCheckIn}
                      type="button"
                    >
                      {points.checkedInToday
                        ? 'Checked in today'
                        : isCheckingIn
                          ? 'Checking in...'
                          : 'No-spend check-in (+5)'}
                    </button>
                    <p className="game-message" aria-live="polite">{gameMessage}</p>
                  </div>
                  {points.recent.length > 0 && (
                    <p className="recent-points">
                      Latest: {points.recent.slice(0, 3).map((event) =>
                        `${event.points} pts · ${event.kind.replaceAll('_', ' ')}`,
                      ).join('  /  ')}
                    </p>
                  )}
                </section>
              )}

              <section className="transaction-panel goals-panel" aria-labelledby="goals-title">
                <div className="transactions-heading">
                  <h2 id="goals-title">Savings goals</h2>
                  <span>{goals.filter((goal) => !goal.completed).length} active</span>
                </div>
                <form className="goal-create-form" onSubmit={handleGoalSubmit}>
                  <input aria-label="Goal name" maxLength="60" name="name" placeholder="What are you saving for?" required />
                  <input
                    aria-label="Goal target amount"
                    inputMode="decimal"
                    min="0.01"
                    name="target"
                    onInput={(event) => limitAmountToTwoDecimals(event.currentTarget)}
                    placeholder="Target ($)"
                    required
                    step="0.01"
                    type="number"
                  />
                  <button className="secondary-button" disabled={isSavingGoal} type="submit">
                    {isSavingGoal ? 'Adding...' : 'Add goal'}
                  </button>
                </form>
                {goals.length === 0 ? (
                  <p className="transactions-empty">Set a goal and build up your savings.</p>
                ) : (
                  <div className="goal-list">
                    {goals.map((goal) => (
                      <article className="goal-item" key={goal.id}>
                        <div className="goal-heading">
                          <strong>{goal.name}</strong>
                          <span>{goal.completed ? 'Complete!' : `${goal.percent}%`}</span>
                        </div>
                        <div className="level-progress goal-progress">
                          <span style={{ width: `${goal.percent}%` }} />
                        </div>
                        <p>
                          {currencyFormatter.format(goal.savedCents / 100)} of{' '}
                          {currencyFormatter.format(goal.targetCents / 100)}
                        </p>
                        {!goal.completed && (
                          <form
                            className="contribution-form"
                            onSubmit={(event) => handleContributionSubmit(event, goal)}
                          >
                            <input
                              aria-label={`Add to ${goal.name}`}
                              inputMode="decimal"
                              min="0.01"
                              name="amount"
                              onInput={(event) => limitAmountToTwoDecimals(event.currentTarget)}
                              placeholder="Add amount ($)"
                              required
                              step="0.01"
                              type="number"
                            />
                            <button className="text-button" type="submit">Add savings</button>
                          </form>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="transaction-panel" aria-labelledby="transaction-form-title">
                <h2 id="transaction-form-title">
                  {editingTransactionId ? 'Edit transaction' : 'Log a transaction'}
                </h2>
                <form className="transaction-form" onSubmit={handleTransactionSubmit}>
                  <div className="transaction-field">
                    <label htmlFor="transactionAmount">Amount (USD)</label>
                    <input
                      id="transactionAmount"
                      inputMode="decimal"
                      min="0.01"
                      onInput={(event) => limitAmountToTwoDecimals(event.currentTarget)}
                      onChange={(event) => setTransactionDraft((draft) => ({ ...draft, amount: event.target.value }))}
                      placeholder="0.00"
                      required
                      step="0.01"
                      type="number"
                      value={transactionDraft.amount}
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
                      onChange={(event) => setTransactionDraft((draft) => ({ ...draft, occurredAt: event.target.value }))}
                      required
                      type="datetime-local"
                      value={transactionDraft.occurredAt}
                    />
                  </div>

                  <div className="transaction-field transaction-notes-field">
                    <label htmlFor="transactionNotes">Notes (optional)</label>
                    <textarea
                      id="transactionNotes"
                      maxLength="1000"
                      onChange={(event) => setTransactionDraft((draft) => ({ ...draft, notes: event.target.value }))}
                      rows="2"
                      value={transactionDraft.notes}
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
                    {isSavingTransaction
                      ? 'Saving...'
                      : editingTransactionId
                        ? 'Save changes'
                        : 'Add transaction'}
                  </button>
                  {editingTransactionId && (
                    <button
                      className="cancel-edit-button"
                      onClick={cancelEditingTransaction}
                      type="button"
                    >
                      Cancel
                    </button>
                  )}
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
                          <th scope="col"><span className="visually-hidden">Actions</span></th>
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
                            <td>
                              <button
                                className="text-button"
                                onClick={() => startEditingTransaction(transaction)}
                                type="button"
                              >
                                Edit
                              </button>
                            </td>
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
