import { describe, expect, it } from 'vitest'
import {
  allTables, canIssue, commandSchema, createDemoState, describeCommand, DomainError, emptyVenue, lastClosingAt, liveTables, localDate,
  planSimulation, applyCommand, salesSince, simulatedKitchen, demoSpaces, type Command,
} from '../index.ts'
import { add, at, cook, manager, open, order, run, T0, tickets } from './helpers.ts'

const booking = (id: string, minutes: number, tableId?: string, partySize = 2): Command => ({
  type: 'reservation/add', reservationId: id, guestName: ` Ana Ruiz `, phone: '600 000 000', partySize, time: at(minutes), notes: '', ...(tableId ? { tableId } : {}),
})

describe('table status', () => {
  const statusOf = (state: ReturnType<typeof run>, tableId: string, minute = 0) =>
    liveTables(state, allTables(state), new Date(at(minute)).getTime()).find((entry) => entry.table.id === tableId)!.status

  it('is occupied while an order is open', () => {
    expect(statusOf(run([open()]), 'table-1')).toBe('occupied')
  })

  it('is reserved only within the hold window before a booking', () => {
    const state = run([booking('r1', 120, 'table-4')])
    expect(statusOf(state, 'table-4', 0)).toBe('free')
    expect(statusOf(state, 'table-4', 40)).toBe('reserved')
  })

  it('flags dishes waiting at the pass and courses on hold', () => {
    const state = run([open(), add('starter-bravas', 'l1'), add('main-rice', 'l2'), { type: 'order/send', orderId: 'o1' }])
    const ticketId = tickets(state).find((ticket) => ticket.course === 1)!.id
    const ready = run([[{ type: 'ticket/advance', ticketId, status: 'ready' }, cook]], state, 5)
    const entry = liveTables(ready, allTables(ready), Date.now()).find((item) => item.table.id === 'table-1')!
    expect(entry).toMatchObject({ hasReadyDishes: true, hasHeldCourse: true })
  })
})

describe('reservations', () => {
  it('seats a booking by opening its table with the party size', () => {
    const state = run([booking('r1', 30, 'table-3', 5), { type: 'reservation/seat', reservationId: 'r1', orderId: 'o1' }])
    expect(order(state)).toMatchObject({ tableId: 'table-3', covers: 5 })
    expect(state.service.reservations[0]).toMatchObject({ status: 'seated', orderId: 'o1', guestName: 'Ana Ruiz' })
  })

  it('will not seat a booking without a table or onto a busy one', () => {
    expect(() => run([booking('r1', 30), { type: 'reservation/seat', reservationId: 'r1', orderId: 'o1' }])).toThrow(DomainError)
    expect(() => run([open(), booking('r1', 30, 'table-1'), { type: 'reservation/seat', reservationId: 'r1', orderId: 'o2' }])).toThrow('La mesa sigue ocupada')
  })

  it('reassigns and cancels', () => {
    const state = run([booking('r1', 30, 'table-3'), { type: 'reservation/assign', reservationId: 'r1', tableId: 'table-5' }])
    expect(state.service.reservations[0].tableId).toBe('table-5')
    const cancelled = run([{ type: 'reservation/cancel', reservationId: 'r1' }], state, 3)
    expect(cancelled.service.reservations[0].status).toBe('cancelled')
    expect(() => run([{ type: 'reservation/assign', reservationId: 'r1', tableId: 'table-2' }], cancelled, 4)).toThrow(DomainError)
  })

  it('completes the booking when the bill closes', () => {
    const seated = run([booking('r1', 0, 'table-6'), { type: 'reservation/seat', reservationId: 'r1', orderId: 'o1' }, add('drink-water', 'l1', 1, 'o1', 'table-6')])
    const sent = run([{ type: 'order/send', orderId: 'o1' }], seated, 3)
    const served = run([[{ type: 'ticket/advance', ticketId: tickets(sent)[0].id, status: 'served' }, cook], { type: 'order/payAmount', orderId: 'o1', paymentId: 'p1', method: 'cash', amount: 2.2 }], sent, 4)
    expect(served.service.reservations[0].status).toBe('completed')
  })
})

describe('cash closing and sales report', () => {
  const sold = (() => {
    const sent = run([open(), add('drink-beer', 'l1', 2), add('starter-ham', 'l2'), { type: 'order/send', orderId: 'o1' }])
    const served = run(tickets(sent).map((ticket) => [{ type: 'ticket/advance', ticketId: ticket.id, status: 'served' }, cook] as [Command, typeof cook]), sent, 5)
    return run([
      { type: 'order/adjust', orderId: 'o1', lineId: 'l1', adjustmentId: 'a1', adjustment: 'complimentary', quantity: 1, reason: 'Cliente habitual' },
      { type: 'order/payItems', orderId: 'o1', paymentId: 'p1', method: 'card', items: [{ lineId: 'l2', quantity: 1 }] },
      { type: 'order/payAmount', orderId: 'o1', paymentId: 'p2', method: 'cash', amount: 10 },
    ], served, 30)
  })()

  it('summarises gross, methods, categories and comps', () => {
    const report = salesSince(sold, '1970-01-01T00:00:00.000Z', at(60))
    expect(report).toMatchObject({ orders: 1, covers: 2, gross: 21.2, byMethod: { card: 18.5, cash: 2.7, split: 0 } })
    expect(report.complimentary).toEqual({ units: 1, amount: 2.7 })
    expect(report.byCategory.starters).toBe(18.5)
    expect(report.topProducts[0].productId).toBe('starter-ham')
  })

  it('closes the till once and starts the next period from that moment', () => {
    const closed = run([[{ type: 'cash/close', closingId: 'z1' }, manager]], sold, 40)
    expect(closed.service.closings[0]).toMatchObject({ number: 1, orders: 1, gross: 21.2, card: 18.5, cash: 2.7, closedBy: 'Elena Martín' })
    expect(lastClosingAt(closed)).toBe(at(40))
    expect(() => run([[{ type: 'cash/close', closingId: 'z2' }, manager]], closed, 41)).toThrow('No hay ventas desde el último cierre')
  })
})

describe('catalogue and floor', () => {
  it('adjusts stock without going negative', () => {
    const state = run([[{ type: 'catalog/adjustStock', productId: 'drink-wine', delta: -999 }, cook]])
    expect(state.service.products.find((product) => product.id === 'drink-wine')!.stock).toBe(0)
  })

  it('refuses to drop a table that still has an open bill', () => {
    const state = run([open('o1', 'table-7')])
    const spaces = demoSpaces().map((space) => ({ ...space, tables: space.tables.filter((table) => table.id !== 'table-7') }))
    expect(() => run([[{ type: 'floor/replace', spaces }, manager]], state, 2)).toThrow(DomainError)
    expect(run([[{ type: 'floor/replace', spaces }, manager]]).floor.spaces[0].tables).toHaveLength(6)
  })
})

describe('commands and permissions', () => {
  it('validates shapes at the boundary', () => {
    expect(commandSchema.safeParse({ type: 'order/payAmount', orderId: 'o1', paymentId: 'p1', method: 'card', amount: -5 }).success).toBe(false)
    expect(commandSchema.safeParse({ type: 'order/hack', orderId: 'o1' }).success).toBe(false)
    expect(commandSchema.safeParse({ type: 'order/send', orderId: 'o1' }).success).toBe(true)
  })

  it('limits the kitchen to tickets and stock, and cash/floor to managers', () => {
    expect(canIssue('kitchen', 'ticket/advance')).toBe(true)
    expect(canIssue('kitchen', 'order/payAmount')).toBe(false)
    expect(canIssue('waiter', 'order/payAmount')).toBe(true)
    expect(canIssue('waiter', 'cash/close')).toBe(false)
    expect(canIssue('manager', 'floor/replace')).toBe(true)
  })

  it('describes commands in plain Spanish for the activity log', () => {
    const state = run([open()])
    expect(describeCommand(state, { type: 'order/send', orderId: 'o1' })).toMatch(/Mesa 01/)
    expect(describeCommand(state, { type: 'cash/close', closingId: 'z' })).toMatch(/caja/i)
  })
})

describe('demo seed', () => {
  const now = new Date('2026-03-14T14:30:00')
  const state = createDemoState(now)

  it('is stamped with the local day it was created', () => {
    expect(state.seededOn).toBe(localDate(now))
  })

  it('starts mid-service with live tables, closed sales and upcoming bookings', () => {
    const live = liveTables(state, allTables(state), now.getTime())
    expect(live.filter((entry) => entry.status === 'occupied').length).toBeGreaterThanOrEqual(4)
    expect(live.some((entry) => entry.hasHeldCourse)).toBe(true)
    expect(salesSince(state, '1970-01-01T00:00:00.000Z', now.toISOString()).orders).toBeGreaterThan(0)
    expect(state.service.reservations.filter((item) => item.status === 'booked').length).toBeGreaterThanOrEqual(3)
  })

  it('leaves at least one human-run table with a course to fire', () => {
    const humanTables = state.service.orders.filter((item) => item.status !== 'closed' && !item.simulated)
    expect(humanTables.some((item) => tickets(state, item.id).some((ticket) => ticket.status === 'held'))).toBe(true)
  })
})

describe('simulation', () => {
  /** Two simulated hours, ten seconds per tick, exactly as the server loop would run them. */
  function simulate(kitchenStaffed: boolean, minutes = 120) {
    let state = createDemoState(T0)
    let ids = 0
    let errors = 0
    const seededRandom = (() => { let seed = 42; return () => (seed = (seed * 16807) % 2147483647) / 2147483647 })()
    for (let tick = 0; tick < minutes * 6; tick++) {
      const now = T0.getTime() + tick * 10_000
      for (const step of planSimulation({ state, now, random: seededRandom, kitchenStaffed, newId: () => `sim-${ids++}` })) {
        try { state = applyCommand(state, step.command, { at: new Date(now).toISOString(), actor: step.actor }) } catch { errors++ }
      }
    }
    return { state, errors }
  }

  it('runs a full service without breaking any rule', () => {
    const { state, errors } = simulate(false)
    expect(errors).toBe(0)
    expect(state.service.orders.filter((item) => item.status === 'closed').length).toBeGreaterThan(10)
    expect(state.service.reservations.filter((item) => item.status === 'booked').length).toBeGreaterThanOrEqual(3)
  })

  it('leaves the cooking to a real cook when one is logged in', () => {
    const state = createDemoState(T0)
    const plan = planSimulation({ state, now: T0.getTime() + 30 * 60_000, random: () => 0.5, kitchenStaffed: true, newId: () => 'x' })
    expect(plan.some((step) => step.actor.id === simulatedKitchen.id)).toBe(false)
  })

  it('never issues more than a handful of commands per tick', () => {
    const state = createDemoState(T0)
    const plan = planSimulation({ state, now: T0.getTime() + 60 * 60_000, random: () => 0.5, kitchenStaffed: false, newId: () => `n${Math.random()}` })
    expect(plan.length).toBeLessThanOrEqual(4)
  })

  it('keeps the empty venue usable', () => {
    expect(() => planSimulation({ state: emptyVenue(T0), now: T0.getTime(), random: () => 0.1, kitchenStaffed: false, newId: () => 'z' })).not.toThrow()
  })
})
