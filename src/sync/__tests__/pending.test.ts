import { describe, expect, it } from 'vitest'
import { emptyVenue, type Actor, type Command } from '../../domain/index.ts'
import { acknowledge, applyRemote, project, rebaseOnto, reject, type SyncSnapshot } from '../pending.ts'

const T0 = new Date('2026-03-14T12:00:00.000Z')
const me: Actor = { id: 'me', name: 'Álvaro', role: 'waiter' }
const openTable: Command = { type: 'order/open', orderId: 'o1', tableId: 'table-1', covers: 2 }
const addBeer: Command = { type: 'order/addProduct', orderId: 'o1', tableId: 'table-1', covers: 2, productId: 'drink-beer', lineId: 'l1' }

const base = (): SyncSnapshot => ({ confirmed: emptyVenue(T0), revision: 10, pending: [] })
const remote = (revision: number, id: string, command: Command) => ({ revision, id, command, at: T0.toISOString(), actor: { name: 'Lucía', role: 'waiter' as const } })

describe('optimistic projection', () => {
  it('shows local commands on top of the confirmed state', () => {
    const snapshot = { ...base(), pending: [{ id: 'c1', command: openTable, at: T0.toISOString() }, { id: 'c2', command: addBeer, at: T0.toISOString() }] }
    const view = project(snapshot, me)
    expect(view.service.orders[0].lines).toHaveLength(1)
    expect(snapshot.confirmed.service.orders).toHaveLength(0)
  })

  it('drops a local command that conflicts with what the server already has', () => {
    const confirmed = applyRemote(base(), remote(11, 'other', openTable))
    if (confirmed.kind !== 'applied') throw new Error('expected applied')
    const snapshot = { ...confirmed.snapshot, pending: [{ id: 'mine', command: { ...openTable, orderId: 'o2' }, at: T0.toISOString() }] }
    expect(project(snapshot, me).service.orders).toHaveLength(1)
  })
})

describe('remote events', () => {
  it('applies the next revision and clears the matching pending command', () => {
    const snapshot = { ...base(), pending: [{ id: 'c1', command: openTable, at: T0.toISOString() }] }
    const result = applyRemote(snapshot, remote(11, 'c1', openTable))
    expect(result.kind).toBe('applied')
    if (result.kind === 'applied') {
      expect(result.snapshot.revision).toBe(11)
      expect(result.snapshot.pending).toHaveLength(0)
      expect(result.snapshot.confirmed.service.orders).toHaveLength(1)
    }
  })

  it('ignores events it has already seen', () => {
    expect(applyRemote(base(), remote(10, 'x', openTable)).kind).toBe('stale')
  })

  it('asks for a refetch when a revision was missed', () => {
    expect(applyRemote(base(), remote(12, 'x', openTable)).kind).toBe('gap')
  })
})

describe('acknowledgements and refetches', () => {
  it('remembers the revision the server gave a command until the broadcast arrives', () => {
    const snapshot = { ...base(), pending: [{ id: 'c1', command: openTable, at: T0.toISOString() }] }
    expect(acknowledge(snapshot, 'c1', 11).pending[0].ackRevision).toBe(11)
    expect(acknowledge(snapshot, 'c1', 9).pending).toHaveLength(0)
  })

  it('forgets a rejected command', () => {
    const snapshot = { ...base(), pending: [{ id: 'c1', command: openTable, at: T0.toISOString() }] }
    expect(reject(snapshot, 'c1').pending).toHaveLength(0)
  })

  it('keeps unconfirmed commands across a refetch and drops the ones it already includes', () => {
    const snapshot: SyncSnapshot = { ...base(), pending: [
      { id: 'in', command: openTable, at: T0.toISOString(), ackRevision: 11 },
      { id: 'later', command: addBeer, at: T0.toISOString(), ackRevision: 13 },
      { id: 'unsent', command: addBeer, at: T0.toISOString() },
    ] }
    const rebased = rebaseOnto(snapshot, emptyVenue(T0), 12)
    expect(rebased.pending.map((entry) => entry.id)).toEqual(['later', 'unsent'])
    expect(rebaseOnto(null, emptyVenue(T0), 3)).toMatchObject({ revision: 3, pending: [] })
  })
})
