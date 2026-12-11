import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequireSession } from '../shared/session.js'
import { createApp } from './app.js'
import { initSchema } from './schema.js'

const directory = path.dirname(fileURLToPath(import.meta.url))
const repositoryRoot = path.resolve(directory, '..', '..')
const isProduction = process.env.NODE_ENV === 'production'

function resolvePath(value, fallback) {
  return value ? path.resolve(repositoryRoot, value) : fallback
}

function openDatabase(file) {
  mkdirSync(path.dirname(file), { recursive: true })
  const database = new DatabaseSync(file)
  database.exec('PRAGMA busy_timeout = 5000;')
  return database
}

// This service's OWN database (transactions, categories, later goals and points).
const financePath = resolvePath(
  process.env.FINANCE_DB_PATH,
  path.join(directory, 'data', 'finance.sqlite'),
)
const database = openDatabase(financePath)
initSchema(database)

// TEMPORARY: the auth service's database, only used to check the browser's
// session cookie. Goes away once the gateway handles sessions.
const authPath = resolvePath(
  process.env.DB_PATH,
  path.join(directory, '..', 'auth-service', 'data', 'mintage.sqlite'),
)
const authDatabase = openDatabase(authPath)

const serviceKey = process.env.SERVICE_API_KEY || 'secret-finance-key'

const app = createApp({
  database,
  requireSession: createRequireSession(authDatabase, { secure: isProduction }),
  serviceKey,
})

const port = Number(process.env.FINANCE_PORT) || 3002
app.listen(port, () => {
  console.log(`Finance service listening on http://localhost:${port}`)
  console.log(`Finance database: ${financePath}`)
})
