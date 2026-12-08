import type { AddressInfo } from 'node:net'
import http from 'node:http'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AppliedCommand } from '../venue.ts'
import { createApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { createPool, migrate, type Pool } from '../db.ts'
import { VenueStore } from '../venue.ts'

/**
 * Exercises the real HTTP API against an in-memory Postgres (PGlite over the wire protocol),
 * so SQL, transactions, idempotency and permissions are tested exactly as they run in production.
 */
let pg: PGlite
let socketServer: PGLiteSocketServer
let pool: Pool
let server: http.Server
let base: string
let store: VenueStore
const applied: AppliedCommand[] = []
const resets: number[] = []

beforeAll(async () => {
  pg = await PGlite.create()
  const port = 40_000 + Math.floor(Math.random() * 10_000)
  socketServer = new PGLiteSocketServer({ db: pg, port, host: '127.0.0.1', maxConnections: 10 })
  await socketServer.start()
  const config = loadConfig({ DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`, NODE_ENV: 'test' })
  pool = createPool(config.databaseUrl)
  await migrate(pool, config)
  store = new VenueStore(pool, config.venueId, { applied: (event) => applied.push(event), reset: (revision) => resets.push(revision) })
  await store.ensureInitialised(new Date('2026-03-14T14:00:00'))
  server = http.createServer(createApp({ pool, store, config }))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise((resolve) => server?.close(resolve))
  await pool?.end()
  await socketServer?.stop()
  await pg?.close()
})

const post = (path: string, body: unknown, token?: string) => fetch(`${base}${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
})
const get = (path: string, token?: string) => fetch(`${base}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
type Role = 'manager' | 'waiter' | 'kitchen'
const sessions = new Map<Role, Promise<string>>()
/** One login per role: the login endpoint is rate limited (10 a minute per address), by design. */
const login = (role: Role) => {
  if (!sessions.has(role)) sessions.set(role, post('/api/auth/demo', { role }).then(async (response) => (await response.json() as { token: string }).token))
  return sessions.get(role)!
}
const commandId = () => `cmd-${crypto.randomUUID()}`

describe('API', () => {
  it('reports health', async () => {
    const response = await get('/api/health')
    expect(await response.json()).toMatchObject({ status: 'ok', database: 'connected' })
  })

  it('requires a session for the venue state', async () => {
    expect((await get('/api/state')).status).toBe(401)
    expect((await get('/api/state', 'not-a-token')).status).toBe(401)
  })

  it('serves the seeded demo with its revision', async () => {
    const response = await get('/api/state', await login('waiter'))
    const body = await response.json() as { revision: number; state: { service: { orders: unknown[] } } }
    expect(body.revision).toBeGreaterThan(0)
    expect(body.state.service.orders.length).toBeGreaterThan(0)
  })

  it('applies a command, bumps the revision and broadcasts it', async () => {
    const token = await login('waiter')
    const before = (await (await get('/api/state', token)).json() as { revision: number }).revision
    const id = commandId()
    const response = await post('/api/commands', { id, command: { type: 'order/open', orderId: 'api-o1', tableId: 'table-7', covers: 2 } }, token)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ revision: before + 1, duplicate: false })
    expect(applied.at(-1)).toMatchObject({ id, revision: before + 1, actor: { role: 'waiter' } })
  })

  it('is idempotent when a client retries the same command', async () => {
    const token = await login('waiter')
    const id = commandId()
    const command = { type: 'order/addProduct', orderId: 'api-o1', tableId: 'table-7', covers: 2, productId: 'drink-beer', lineId: 'api-l1' }
    const first = await (await post('/api/commands', { id, command }, token)).json() as { revision: number }
    const second = await (await post('/api/commands', { id, command }, token)).json() as { revision: number; duplicate: boolean }
    expect(second).toEqual({ revision: first.revision, duplicate: true })
    const state = await (await get('/api/state', token)).json() as { state: { service: { orders: Array<{ id: string; lines: Array<{ quantity: number }> }> } } }
    expect(state.state.service.orders.find((order) => order.id === 'api-o1')!.lines[0].quantity).toBe(1)
  })

  it('rejects malformed commands', async () => {
    const response = await post('/api/commands', { id: commandId(), command: { type: 'order/payAmount', orderId: 'x', paymentId: 'p', method: 'card', amount: -1 } }, await login('waiter'))
    expect(response.status).toBe(400)
  })

  it('answers 409 with the business reason when a rule is broken', async () => {
    const response = await post('/api/commands', { id: commandId(), command: { type: 'order/open', orderId: 'api-o2', tableId: 'table-7', covers: 2 } }, await login('waiter'))
    expect(response.status).toBe(409)
    expect((await response.json() as { error: string }).error).toMatch(/abierta|ocupada/i)
  })

  it('enforces roles on the server, not just in the UI', async () => {
    const kitchen = await login('kitchen')
    expect((await post('/api/commands', { id: commandId(), command: { type: 'order/send', orderId: 'api-o1' } }, kitchen)).status).toBe(403)
    const waiter = await login('waiter')
    expect((await post('/api/commands', { id: commandId(), command: { type: 'cash/close', closingId: 'z1' } }, waiter)).status).toBe(403)
    expect((await get('/api/audit', waiter)).status).toBe(403)
  })

  it('never lets a client flag its own orders as simulated', async () => {
    const token = await login('waiter')
    await post('/api/commands', { id: commandId(), command: { type: 'order/open', orderId: 'api-o3', tableId: 'table-6', covers: 2, simulated: true } }, token)
    const state = await (await get('/api/state', token)).json() as { state: { service: { orders: Array<{ id: string; simulated?: boolean }> } } }
    expect(state.state.service.orders.find((order) => order.id === 'api-o3')!.simulated).toBeFalsy()
  })

  it('keeps an audit trail that hides simulated staff unless asked', async () => {
    const manager = await login('manager')
    await store.execute(commandId(), { type: 'catalog/adjustStock', productId: 'drink-wine', delta: 1 }, { id: 'simulator-kitchen', name: 'Cocina (simulada)', role: 'kitchen' })
    const human = await (await get('/api/audit', manager)).json() as { entries: Array<{ simulated: boolean; action: string }> }
    const all = await (await get('/api/audit?simulated=1', manager)).json() as { entries: Array<{ simulated: boolean }> }
    expect(human.entries.every((entry) => !entry.simulated)).toBe(true)
    expect(all.entries.some((entry) => entry.simulated)).toBe(true)
    expect(human.entries.some((entry) => /Mesa 07/.test(entry.action))).toBe(true)
  })

  it('serialises concurrent commands into gap-free revisions', async () => {
    const token = await login('waiter')
    const start = (await (await get('/api/state', token)).json() as { revision: number }).revision
    const results = await Promise.all(Array.from({ length: 6 }, (_, index) => post('/api/commands', {
      id: commandId(), command: { type: 'order/addProduct', orderId: 'api-o1', tableId: 'table-7', covers: 2, productId: 'drink-water', lineId: `api-c${index}` },
    }, token).then((response) => response.json() as Promise<{ revision: number }>)))
    expect(results.map((result) => result.revision).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6].map((step) => start + step))
  })

  it('resets the demo on request, with a cooldown', async () => {
    const token = await login('waiter')
    const response = await post('/api/demo/reset', {}, token)
    expect(response.status).toBe(200)
    expect(resets.length).toBeGreaterThan(0)
    const state = await (await get('/api/state', token)).json() as { state: { service: { orders: Array<{ id: string }> } } }
    expect(state.state.service.orders.some((order) => order.id === 'api-o1')).toBe(false)
    expect((await post('/api/demo/reset', {}, token)).status).toBe(429)
  })

  // Last on purpose: it uses up this address's login allowance.
  it('rate limits logins', async () => {
    const attempts = await Promise.all(Array.from({ length: 12 }, () => post('/api/auth/login', { email: 'nadie@marchando.demo', password: 'x' })))
    expect(attempts.some((response) => response.status === 429)).toBe(true)
  })

  it('regenerates the demo once a new day starts', async () => {
    expect(await store.resetIfNewDay(new Date('2026-03-15T03:00:00'), 5)).toBe(false)
    expect(await store.resetIfNewDay(new Date('2026-03-15T06:00:00'), 5)).toBe(true)
    expect(await store.resetIfNewDay(new Date('2026-03-15T09:00:00'), 5)).toBe(false)
  })
})
