import assert from 'node:assert/strict'
import test from 'node:test'
import { send, startApp } from './testSupport.js'

const newGoal = { name: 'Emergency fund', targetCents: 10000 }

async function createGoal(baseUrl, userId, body = newGoal) {
  return (await send(baseUrl, 'POST', '/api/goals', userId, body)).body.goal
}

test('create and list goals (newest first)', async (context) => {
  const baseUrl = await startApp(context)

  const created = await send(baseUrl, 'POST', '/api/goals', 1, newGoal)
  assert.equal(created.status, 201)
  assert.equal(created.body.goal.savedCents, 0)
  assert.equal(created.body.goal.percent, 0)
  assert.equal(created.body.goal.completed, false)

  await createGoal(baseUrl, 1, { name: 'Laptop', targetCents: 90000 })
  const list = await send(baseUrl, 'GET', '/api/goals', 1)
  assert.deepEqual(list.body.goals.map((goal) => goal.name), ['Laptop', 'Emergency fund'])

  const other = await send(baseUrl, 'GET', '/api/goals', 2)
  assert.deepEqual(other.body.goals, [])
})

test('400 for invalid goals', async (context) => {
  const baseUrl = await startApp(context)

  for (const body of [
    { name: '', targetCents: 1000 },
    { name: 'x'.repeat(61), targetCents: 1000 },
    { name: 'Trip', targetCents: 0 },
    { name: 'Trip', targetCents: 12.5 },
    { name: 'Trip', targetCents: '1000' },
    { targetCents: 1000 },
  ]) {
    assert.equal((await send(baseUrl, 'POST', '/api/goals', 1, body)).status, 400, JSON.stringify(body))
  }
})

test('contributing adds to the goal, shows progress, and earns points', async (context) => {
  const baseUrl = await startApp(context)
  const goal = await createGoal(baseUrl, 1)

  const { status, body } = await send(baseUrl, 'POST', `/api/goals/${goal.id}/contributions`, 1, { amountCents: 2500 })
  assert.equal(status, 201)
  assert.equal(body.goal.savedCents, 2500)
  assert.equal(body.goal.percent, 25)
  assert.equal(body.goal.completed, false)
  assert.equal(body.points.earned, 25) // 20 contribution + 5 check-in
})

test('reaching the target completes the goal with a 50-point bonus, then it is closed', async (context) => {
  const baseUrl = await startApp(context)
  const goal = await createGoal(baseUrl, 1)
  const url = `/api/goals/${goal.id}/contributions`

  const done = await send(baseUrl, 'POST', url, 1, { amountCents: 10000 })
  assert.equal(done.body.goal.completed, true)
  assert.equal(done.body.goal.percent, 100)
  assert.ok(done.body.points.events.some((event) => event.kind === 'goal_completed'))

  const more = await send(baseUrl, 'POST', url, 1, { amountCents: 100 })
  assert.equal(more.status, 400)

  const list = await send(baseUrl, 'GET', '/api/goals', 1)
  assert.equal(list.body.goals[0].completed, true)
})

test('contribution errors: bad amount (400), missing goal (404), someone else\'s goal (404)', async (context) => {
  const baseUrl = await startApp(context)
  const goal = await createGoal(baseUrl, 1)
  const url = `/api/goals/${goal.id}/contributions`

  assert.equal((await send(baseUrl, 'POST', url, 1, { amountCents: -5 })).status, 400)
  assert.equal((await send(baseUrl, 'POST', url, 1, {})).status, 400)
  assert.equal((await send(baseUrl, 'POST', '/api/goals/abc/contributions', 1, { amountCents: 500 })).status, 400)
  assert.equal((await send(baseUrl, 'POST', '/api/goals/9999/contributions', 1, { amountCents: 500 })).status, 404)
  assert.equal((await send(baseUrl, 'POST', url, 2, { amountCents: 500 })).status, 404)

  const list = await send(baseUrl, 'GET', '/api/goals', 1)
  assert.equal(list.body.goals[0].savedCents, 0) // nothing changed
})

test('delete a goal: 204, then 404; cannot delete someone else\'s', async (context) => {
  const baseUrl = await startApp(context)
  const goal = await createGoal(baseUrl, 1)

  assert.equal((await send(baseUrl, 'DELETE', `/api/goals/${goal.id}`, 2)).status, 404)
  assert.equal((await send(baseUrl, 'DELETE', `/api/goals/${goal.id}`, 1)).status, 204)
  assert.equal((await send(baseUrl, 'DELETE', `/api/goals/${goal.id}`, 1)).status, 404)
  assert.equal((await send(baseUrl, 'GET', '/api/goals', 1)).body.goals.length, 0)
})
