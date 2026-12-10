import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createRequireSession } from '../shared/session.js'
import { seedTransactionCategories } from './transactions/categories.js'
import { createTransactionRouter } from './transactions/routes.js'

const directory = path.dirname(fileURLToPath(import.meta.url))
const databasePath = process.env.DB_PATH
  ? path.resolve(directory, '..', '..', process.env.DB_PATH)
  : path.join(directory, '..', 'auth-service', 'data', 'mintage.sqlite')
const isProduction = process.env.NODE_ENV === 'production'

mkdirSync(path.dirname(databasePath), { recursive: true })

const database = new DatabaseSync(databasePath)
database.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS transaction_categories (
    id INTEGER PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('spending', 'income')),
    name TEXT NOT NULL COLLATE NOCASE,
    UNIQUE (type, name),
    UNIQUE (id, type)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('spending', 'income')),
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    occurred_at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id, type)
      REFERENCES transaction_categories(id, type)
  );

  CREATE INDEX IF NOT EXISTS transactions_user_date_idx
    ON transactions(user_id, occurred_at DESC, id DESC);
`)

seedTransactionCategories(database)

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '10kb' }))
app.use(
  '/api/transactions',
  createTransactionRouter(
    database,
    createRequireSession(database, { secure: isProduction }),
  ),
)

app.use((error, request, response, next) => {
  if (response.headersSent) {
    return next(error)
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return response.status(400).json({ error: 'Request body must be valid JSON.' })
  }

  console.error('Finance service error:', error)
  return response.status(500).json({ error: 'Something went wrong. Please try again.' })
})

const port = Number(process.env.FINANCE_PORT) || 3002
app.listen(port, () => {
  console.log(`Finance service listening on http://localhost:${port}`)
  console.log(`SQLite database: ${databasePath}`)
})