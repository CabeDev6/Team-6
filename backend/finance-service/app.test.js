import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { createApp } from './app.js'
import { initSchema } from './schema.js'

const SERVICE_KEY = 'test-key'

// Starts the app on a random port with an empty in-memory database.
async function startApp(context) {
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

const asUser = (userId) => ({
  'x-api-key': SERVICE_KEY,
  'x-user-id': String(userId),
  'Content-Type': 'application/json',
})

const validTransaction = {
  amountCents: 1250,
  type: 'spending',
  category: 'Groceries',
  occurredAt: '2026-12-09T17:00:00-08:00',
  notes: 'Weekly groceries',
}

test('GET /health is public', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/health`)

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok', service: 'finance-service' })
})

test('401 when there is no api key and no session', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/api/transactions`)

  assert.equal(response.status, 401)
})

test('401 when the api key is wrong', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/api/transactions`, {
    headers: { 'x-api-key': 'wrong', 'x-user-id': '1' },
  })

  assert.equal(response.status, 401)
})

test('400 when the api key is right but x-user-id is missing or invalid', async (context) => {
  const baseUrl = await startApp(context)

  for (const userId of [undefined, 'abc', '0', '-5', '1.5']) {
    const headers = { 'x-api-key': SERVICE_KEY }
    if (userId !== undefined) headers['x-user-id'] = userId

    const response = await fetch(`${baseUrl}/api/transactions`, { headers })
    assert.equal(response.status, 400, `x-user-id = ${userId}`)
  }
})

test('creates a transaction and lists it, and users only see their own', async (context) => {
  const baseUrl = await startApp(context)

  const created = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: asUser(1),
    body: JSON.stringify(validTransaction),
  })
  assert.equal(created.status, 201)
  assert.equal((await created.json()).transaction.category, 'Groceries')

  const mine = await fetch(`${baseUrl}/api/transactions`, { headers: asUser(1) })
  assert.equal((await mine.json()).transactions.length, 1)

  const theirs = await fetch(`${baseUrl}/api/transactions`, { headers: asUser(2) })
  assert.deepEqual((await theirs.json()).transactions, [])
})

test('400 for an invalid transaction and for malformed JSON', async (context) => {
  const baseUrl = await startApp(context)

  const badAmount = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: asUser(1),
    body: JSON.stringify({ ...validTransaction, amountCents: -5 }),
  })
  assert.equal(badAmount.status, 400)

  const badJson = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: asUser(1),
    body: '{not json',
  })
  assert.equal(badJson.status, 400)
})

test('404 with a JSON body for unknown routes', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/api/nope`, { headers: asUser(1) })

  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: 'Not found.' })
})
