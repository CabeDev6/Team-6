// Shared helpers for the test files (not a test itself).
import { DatabaseSync } from 'node:sqlite'
import { createApp } from './app.js'
import { initSchema } from './schema.js'

export const SERVICE_KEY = 'test-key'

// Starts the app on a random port with an empty in-memory database.
export async function startApp(context) {
  const database = new DatabaseSync(':memory:')
  initSchema(database)

  // Stand-in for the browser-cookie check: nobody has a session in these tests.
  const noSession = (request, response) =>
    response.status(401).json({ error: 'Please sign in.' })

  const server = createApp({
    database,
    requireSession: noSession,
    serviceKey: SERVICE_KEY,
  }).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))

  context.after(() => {
    server.closeAllConnections?.()
    server.close()
    database.close()
  })

  return `http://127.0.0.1:${server.address().port}`
}

export const asUser = (userId, extraHeaders = {}) => ({
  'x-api-key': SERVICE_KEY,
  'x-user-id': String(userId),
  'Content-Type': 'application/json',
  ...extraHeaders,
})

export const validTransaction = {
  amountCents: 1250,
  type: 'spending',
  category: 'Groceries',
  occurredAt: '2026-12-09T17:00:00-08:00',
  notes: 'Weekly groceries',
}

// A YYYY-MM-DD date relative to today (UTC): 0 = today, -1 = yesterday, 1 = tomorrow.
export function dayOffset(offset) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
}

export async function send(baseUrl, method, path, userId, body, headers = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: asUser(userId, headers),
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

export async function createTransaction(baseUrl, userId, overrides = {}, headers = {}) {
  const { body } = await send(
    baseUrl, 'POST', '/api/transactions', userId, { ...validTransaction, ...overrides }, headers,
  )
  return body.transaction
}
