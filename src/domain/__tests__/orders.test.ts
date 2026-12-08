import { describe, expect, it } from 'vitest'
import { applyCommand, DomainError, emptyVenue, pendingOrderLines, salesSince } from '../index.ts'
import { add, at, cook, open, order, run, T0, tickets, waiter } from './helpers.ts'

describe('opening and editing an order', () => {
  it('refuses a second open order on the same table', () => {
    const state = run([open()])
    expect(() => run([open('o2')], state)).toThrow(DomainError)
  })

  it('refuses an unknown table', () => {
    expect(() => run([open('o1', 'table-99')])).toThrow('Esa mesa ya no existe en el plano')
  })

  it('opens the order implicitly when the first product is added', () => {
    const state = run([add('drink-beer', 'l1')])
    expect(order(state).tableId).toBe('table-1')
    expect(order(state).lines).toHaveLength(1)
  })

  it('removes a line when its quantity drops to zero before it is sent', () => {
    const state = run([open(), add('drink-beer', 'l1', 2), { type: 'order/setLineQuantity', orderId: 'o1', lineId: 'l1', quantity: 0 }])
    expect(order(state).lines).toHaveLength(0)
  })

  it('does not let a line drop below what the kitchen already has', () => {
    const state = run([open(), add('starter-bravas', 'l1', 2), { type: 'order/send', orderId: 'o1' }])
    const after = run([{ type: 'order/setLineQuantity', orderId: 'o1', lineId: 'l1', quantity: 1 }], state, 5)
    expect(order(after).lines[0].quantity).toBe(2)
  })

  it('refuses products marked unavailable', () => {
    const state = run([{ type: 'catalog/toggleAvailability', productId: 'main-cod' }])
    expect(() => run([open(), add('main-cod', 'l1')], state)).toThrow(DomainError)
  })

  it('never takes a modifier price from the client', () => {
    expect(() => run([open(), add('drink-beer', 'l1'), { type: 'order/toggleModifier', orderId: 'o1', lineId: 'l1', modifierName: 'Oro' }])).toThrow(DomainError)
  })
})

describe('courses', () => {
  const ordered = run([
    open(),
    add('drink-wine', 'l0', 2),
    add('starter-croquette', 'l1', 4),
    add('main-rice', 'l2', 2),
    add('dessert-cheesecake', 'l3', 1),
    { type: 'order/send', orderId: 'o1' },
  ])

  it('sends drinks and the first course at once and holds the rest', () => {
    const byKey = Object.fromEntries(tickets(ordered).map((ticket) => [`${ticket.station}:${ticket.course}`, ticket.status]))
    expect(byKey).toEqual({ 'bar:0': 'sent', 'kitchen:1': 'sent', 'kitchen:2': 'held', 'kitchen:3': 'held' })
  })

  it('leaves nothing pending once everything has a ticket, held or not', () => {
    expect(pendingOrderLines(order(ordered), ordered.service.kitchenTickets)).toHaveLength(0)
  })

  it('fires a held course on demand and starts its clock then', () => {
    const fired = run([{ type: 'order/fireCourse', orderId: 'o1', course: 2 }], ordered, 20)
    const mains = tickets(fired).find((ticket) => ticket.course === 2)!
    expect(mains.status).toBe('sent')
    expect(mains.firedAt).toBe(at(20))
  })

  it('refuses to fire a course with nothing held', () => {
    expect(() => run([{ type: 'order/fireCourse', orderId: 'o1', course: 1 }], ordered, 20)).toThrow(DomainError)
  })

  it('lets a waiter move a line to another course before sending', () => {
    const state = run([open(), add('main-burger', 'l1'), { type: 'order/setLineCourse', orderId: 'o1', lineId: 'l1', course: 1 }, { type: 'order/send', orderId: 'o1' }])
    expect(tickets(state)[0]).toMatchObject({ course: 1, status: 'sent' })
  })

  it('fires a later round straight away when that course is already on the go', () => {
    const fired = run([{ type: 'order/fireCourse', orderId: 'o1', course: 2 }], ordered, 20)
    const more = run([add('main-rice', 'l4'), { type: 'order/send', orderId: 'o1' }], fired, 25)
    const extra = tickets(more).find((ticket) => ticket.round === 2)!
    expect(extra.status).toBe('sent')
  })
})

describe('kitchen tickets', () => {
  const sent = run([open(), add('starter-bravas', 'l1'), { type: 'order/send', orderId: 'o1' }])
  const id = tickets(sent)[0].id

  it('moves forward through the line', () => {
    const state = run([
      [{ type: 'ticket/advance', ticketId: id, status: 'preparing' }, cook],
      [{ type: 'ticket/advance', ticketId: id, status: 'ready' }, cook],
    ], sent, 5)
    expect(tickets(state)[0].status).toBe('ready')
    expect(order(state).status).toBe('ready')
  })

  it('refuses to advance a held ticket', () => {
    const state = run([add('main-burger', 'l2'), { type: 'order/send', orderId: 'o1' }], sent, 2)
    const held = tickets(state).find((ticket) => ticket.status === 'held')!
    expect(() => applyCommand(state, { type: 'ticket/advance', ticketId: held.id, status: 'preparing' }, { at: at(10), actor: cook })).toThrow(DomainError)
  })
})

describe('closing rule', () => {
  const sent = run([open(), add('starter-bravas', 'l1'), { type: 'order/send', orderId: 'o1' }])
  const ticketId = tickets(sent)[0].id

  it('keeps a paid table open while the kitchen is still cooking', () => {
    const paid = run([{ type: 'order/payAmount', orderId: 'o1', paymentId: 'p1', method: 'card', amount: 100, authCode: '123456' }], sent, 5)
    expect(order(paid).status).not.toBe('closed')
    expect(order(paid).payments[0]).toMatchObject({ amount: 7.9, authCode: '123456' })
  })

  it('closes it as soon as the last dish is served', () => {
    const paid = run([{ type: 'order/payAmount', orderId: 'o1', paymentId: 'p1', method: 'cash', amount: 7.9 }], sent, 5)
    const served = run([[{ type: 'ticket/advance', ticketId, status: 'served' }, cook]], paid, 10)
    expect(order(served).status).toBe('closed')
    expect(served.service.products.find((product) => product.id === 'starter-bravas')!.stock)
      .toBe(sent.service.products.find((product) => product.id === 'starter-bravas')!.stock - 1)
  })

  it('closes immediately when everything was already served', () => {
    const served = run([[{ type: 'ticket/advance', ticketId, status: 'served' }, cook]], sent, 3)
    const paid = run([{ type: 'order/payItems', orderId: 'o1', paymentId: 'p1', method: 'card', items: [{ lineId: 'l1', quantity: 1 }] }], served, 5)
    expect(order(paid).status).toBe('closed')
  })

  it('refuses to charge an already settled bill', () => {
    const served = run([[{ type: 'ticket/advance', ticketId, status: 'served' }, cook], { type: 'order/payAmount', orderId: 'o1', paymentId: 'p1', method: 'cash', amount: 7.9 }], sent, 3)
    expect(() => run([{ type: 'order/payAmount', orderId: 'o1', paymentId: 'p2', method: 'cash', amount: 1 }], served, 9)).toThrow(DomainError)
  })

  it('locks the discount after the first payment', () => {
    const paid = run([{ type: 'order/payAmount', orderId: 'o1', paymentId: 'p1', method: 'cash', amount: 2 }], sent, 5)
    expect(() => run([{ type: 'order/setDiscount', orderId: 'o1', discount: 10 }], paid, 6)).toThrow(DomainError)
  })
})

describe('adjustments', () => {
  const sent = run([open(), add('main-burger', 'l1', 2), { type: 'order/send', orderId: 'o1' }])

  it('voids units with a reason and takes them off the bill', () => {
    const state = run([{ type: 'order/adjust', orderId: 'o1', lineId: 'l1', adjustmentId: 'a1', adjustment: 'void', quantity: 1, reason: 'Se equivocó la mesa' }], sent, 4)
    expect(order(state).adjustments).toHaveLength(1)
    expect(order(state).adjustments[0]).toMatchObject({ type: 'void', quantity: 1, reason: 'Se equivocó la mesa' })
  })

  it('caps an adjustment at the units still open', () => {
    const state = run([{ type: 'order/adjust', orderId: 'o1', lineId: 'l1', adjustmentId: 'a1', adjustment: 'complimentary', quantity: 3, reason: 'Cumpleaños' }], sent, 4)
    expect(order(state).adjustments[0].quantity).toBe(2)
    expect(() => run([{ type: 'order/adjust', orderId: 'o1', lineId: 'l1', adjustmentId: 'a2', adjustment: 'void', quantity: 1, reason: 'x' }], state, 5)).toThrow(DomainError)
  })

  it('takes voided units out of a held course so the kitchen never cooks them', () => {
    const state = run([open(), add('starter-bravas', 's1'), add('main-rice', 'm1', 2), { type: 'order/send', orderId: 'o1' },
      { type: 'order/adjust', orderId: 'o1', lineId: 'm1', adjustmentId: 'a1', adjustment: 'void', quantity: 2, reason: 'Ya no quieren' }])
    expect(tickets(state).filter((ticket) => ticket.status === 'held')).toHaveLength(0)
  })
})

describe('moving accounts', () => {
  const base = run([open(), add('drink-beer', 'l1', 4), open('o2', 'table-2'), add('drink-water', 'l2', 1, 'o2', 'table-2')])

  it('moves an order to a free table', () => {
    const moved = run([{ type: 'order/move', orderId: 'o1', tableId: 'table-7' }], base, 5)
    expect(order(moved).tableId).toBe('table-7')
  })

  it('refuses to move onto an occupied table', () => {
    expect(() => run([{ type: 'order/move', orderId: 'o1', tableId: 'table-2' }], base, 5)).toThrow(DomainError)
  })

  it('merges two bills into one', () => {
    const merged = run([{ type: 'order/merge', orderId: 'o2', targetOrderId: 'o1' }], base, 5)
    expect(order(merged).lines.map((line) => line.productId)).toEqual(expect.arrayContaining(['drink-beer', 'drink-water']))
    expect(order(merged, 'o2').status).toBe('closed')
  })

  it('transfers some units to another table', () => {
    const moved = run([{ type: 'order/transferItems', orderId: 'o1', moveId: 'm1', targetTableId: 'table-3', targetOrderId: 'o3', items: [{ lineId: 'l1', quantity: 2 }] }], base, 5)
    expect(order(moved).lines[0].quantity).toBe(2)
    expect(order(moved, 'o3').lines[0]).toMatchObject({ productId: 'drink-beer', quantity: 2 })
  })

  it('releases an empty table without leaving a sale behind', () => {
    const released = run([open('o9', 'table-6'), { type: 'order/release', orderId: 'o9' }])
    expect(order(released, 'o9').status).toBe('closed')
    expect(salesSince(released, '1970-01-01T00:00:00.000Z', '2100-01-01T00:00:00.000Z').orders).toBe(0)
  })
})

describe('determinism', () => {
  it('produces identical states from identical commands', () => {
    const script = [open(), add('drink-beer', 'l1', 2), { type: 'order/send' as const, orderId: 'o1' }]
    expect(run(script)).toEqual(run(script))
  })

  it('does not mutate the previous state', () => {
    const before = emptyVenue(T0)
    const snapshot = JSON.stringify(before)
    applyCommand(before, open(), { at: at(0), actor: waiter })
    expect(JSON.stringify(before)).toBe(snapshot)
  })
})
