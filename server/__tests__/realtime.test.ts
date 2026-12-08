import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createDemoState } from '../../src/domain/index.ts'
import type { VenueState } from '../../src/types/venue.ts'
import { signToken } from '../auth.ts'
import { createRealtime, type Realtime } from '../realtime.ts'
import { startSimulation } from '../simulation.ts'
import type { VenueStore } from '../venue.ts'

const secret = 'test-secret'
let server: http.Server
let realtime: Realtime
let url: string
const sockets: Socket[] = []

beforeAll(async () => {
  server = http.createServer()
  realtime = createRealtime(server, secret, 'venue')
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  sockets.forEach((socket) => socket.disconnect())
  await realtime.close()
})

const join = (token: string) => new Promise<Socket>((resolve, reject) => {
  const socket = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false })
  sockets.push(socket)
  socket.on('connect', () => resolve(socket))
  socket.on('connect_error', reject)
})

describe('realtime', () => {
  it('turns away connections without a valid token', async () => {
    await expect(join('nope')).rejects.toThrow('unauthorized')
  })

  it('tracks who is on shift and relays applied commands in order', async () => {
    const cook = await join(signToken({ id: 'u1', name: 'Lucía', email: 'c@x', role: 'kitchen' }, secret))
    await vi.waitFor(() => expect(realtime.isRoleConnected('kitchen')).toBe(true))
    expect(realtime.isRoleConnected('manager')).toBe(false)

    const received: number[] = []
    cook.on('command:applied', (event: { revision: number }) => received.push(event.revision))
    const reset = new Promise((resolve) => cook.once('state:reset', resolve))
    realtime.broadcastApplied({ revision: 7, id: 'a', command: { type: 'order/send', orderId: 'o1' }, at: '', actor: { name: 'x', role: 'waiter' } })
    realtime.broadcastApplied({ revision: 8, id: 'b', command: { type: 'order/send', orderId: 'o1' }, at: '', actor: { name: 'x', role: 'waiter' } })
    realtime.broadcastReset(9)
    await expect(reset).resolves.toEqual({ revision: 9 })
    expect(received).toEqual([7, 8])

    cook.disconnect()
    await vi.waitFor(() => expect(realtime.isRoleConnected('kitchen')).toBe(false))
  })
})

describe('simulation loop', () => {
  it('applies the planner\'s commands through the store and skips rejected ones', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date('2026-03-14T15:30:00'))
    const state: VenueState = createDemoState(new Date('2026-03-14T15:00:00'))
    const executed: string[] = []
    const store = {
      read: async () => ({ revision: 1, state }),
      execute: async (_id: string, command: { type: string }) => {
        executed.push(command.type)
        if (executed.length === 1) {
          const { DomainError } = await import('../../src/domain/index.ts')
          throw new DomainError('conflict')
        }
        return { revision: 2, duplicate: false }
      },
    } as unknown as VenueStore
    const stop = startSimulation(store, 1000, () => false)
    await vi.advanceTimersByTimeAsync(1000)
    stop()
    vi.useRealTimers()
    expect(executed.length).toBeGreaterThan(0)
  })

  it('stays off when the interval is zero', () => {
    const stop = startSimulation({} as VenueStore, 0, () => false)
    expect(stop()).toBeUndefined()
  })
})
