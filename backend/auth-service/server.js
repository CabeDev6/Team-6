import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import express from 'express'

const directory = path.dirname(fileURLToPath(import.meta.url))
const databasePath = process.env.DB_PATH || path.join(directory, 'data', 'mintage.sqlite')
const sessionCookie = 'mintage_session'
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000
const isProduction = process.env.NODE_ENV === 'production'

mkdirSync(path.dirname(databasePath), { recursive: true })

const database = new DatabaseSync(databasePath)
database.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);
`)

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '10kb' }))

function getSessionToken(request) {
  const cookies = request.headers.cookie?.split(';') ?? []
  const cookie = cookies
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookie}=`))

  return cookie?.slice(sessionCookie.length + 1)
}

function setSessionCookie(response, token) {
  response.cookie(sessionCookie, token, {
    httpOnly: true,
    maxAge: sessionDurationMs,
    path: '/',
    sameSite: 'lax',
    secure: isProduction,
  })
}

function clearSessionCookie(response) {
  response.clearCookie(sessionCookie, {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: isProduction,
  })
}

function createSession(userId, response) {
  const token = randomBytes(32).toString('hex')
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const expiresAt = Date.now() + sessionDurationMs

  database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
  database
    .prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(tokenHash, userId, expiresAt)
  setSessionCookie(response, token)
}

function requireSession(request, response, next) {
  const token = getSessionToken(request)
  if (!token || !/^[a-f\d]{64}$/i.test(token)) {
    return response.status(401).json({ error: 'Please sign in.' })
  }

  const tokenHash = createHash('sha256').update(token).digest('hex')
  const user = database
    .prepare(`
      SELECT users.id, users.username
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?
    `)
    .get(tokenHash, Date.now())

  if (!user) {
    clearSessionCookie(response)
    return response.status(401).json({ error: 'Please sign in.' })
  }

  request.user = user
  next()
}

app.post('/api/auth/register', async (request, response) => {
  const username =
    typeof request.body?.username === 'string' ? request.body.username.trim() : ''
  const password =
    typeof request.body?.password === 'string' ? request.body.password : ''

  if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) {
    return response.status(400).json({
      error: 'Username must be 3-32 characters using letters, numbers, or underscores.',
    })
  }

  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return response.status(400).json({
      error: 'Password must be at least 8 characters and no more than 72 bytes.',
    })
  }

  const passwordHash = await bcrypt.hash(password, 12)
  const result = database
    .prepare(`
      INSERT INTO users (username, password_hash)
      VALUES (?, ?)
      ON CONFLICT(username) DO NOTHING
    `)
    .run(username, passwordHash)

  if (result.changes === 0) {
    return response.status(409).json({ error: 'That username is already taken.' })
  }

  const user = { id: Number(result.lastInsertRowid), username }
  createSession(user.id, response)
  return response.status(201).json({ user })
})

app.post('/api/auth/login', async (request, response) => {
  const username =
    typeof request.body?.username === 'string' ? request.body.username.trim() : ''
  const password =
    typeof request.body?.password === 'string' ? request.body.password : ''

  if (!username || !password) {
    return response.status(400).json({ error: 'Enter your username and password.' })
  }

  const userRecord = database
    .prepare('SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE')
    .get(username)
  const passwordMatches =
    userRecord && Buffer.byteLength(password, 'utf8') <= 72
      ? await bcrypt.compare(password, userRecord.password_hash)
      : false

  if (!passwordMatches) {
    return response.status(401).json({ error: 'Incorrect username or password.' })
  }

  const user = { id: userRecord.id, username: userRecord.username }
  createSession(user.id, response)
  return response.json({ user })
})

app.post('/api/auth/logout', (request, response) => {
  const token = getSessionToken(request)
  if (token && /^[a-f\d]{64}$/i.test(token)) {
    const tokenHash = createHash('sha256').update(token).digest('hex')
    database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash)
  }

  clearSessionCookie(response)
  return response.status(204).end()
})

app.get('/api/auth/me', requireSession, (request, response) => {
  return response.json({ user: request.user })
})

app.use((error, request, response, next) => {
  if (response.headersSent) {
    return next(error)
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return response.status(400).json({ error: 'Request body must be valid JSON.' })
  }

  console.error('Auth service error:', error)
  return response.status(500).json({ error: 'Something went wrong. Please try again.' })
})

const port = Number(process.env.PORT) || 3001
app.listen(port, () => {
  console.log(`Auth service listening on http://localhost:${port}`)
  console.log(`SQLite database: ${databasePath}`)
})
