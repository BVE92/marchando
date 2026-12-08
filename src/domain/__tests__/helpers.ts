import { applyCommand, emptyVenue, type Actor, type Command } from '../index.ts'
import type { VenueState } from '../../types/venue.ts'

export const waiter: Actor = { id: 'u-waiter', name: 'Álvaro Ruiz', role: 'waiter' }
export const cook: Actor = { id: 'u-kitchen', name: 'Lucía Torres', role: 'kitchen' }
export const manager: Actor = { id: 'u-manager', name: 'Elena Martín', role: 'manager' }

export const T0 = new Date('2026-03-14T12:00:00.000Z')
export const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000).toISOString()

/** A tiny script runner: each step is applied with an advancing clock, like the server would. */
export function run(commands: Array<Command | [Command, Actor]>, start: VenueState = emptyVenue(T0), fromMinute = 0): VenueState {
  return commands.reduce((state, entry, index) => {
    const [command, actor] = Array.isArray(entry) ? entry : [entry, waiter]
    return applyCommand(state, command, { at: at(fromMinute + index), actor })
  }, start)
}

export const open = (orderId = 'o1', tableId = 'table-1', covers = 2): Command => ({ type: 'order/open', orderId, tableId, covers })
export const add = (productId: string, lineId: string, quantity = 1, orderId = 'o1', tableId = 'table-1'): Command =>
  ({ type: 'order/addProduct', orderId, tableId, covers: 2, productId, lineId, quantity })

export const order = (state: VenueState, id = 'o1') => {
  const found = state.service.orders.find((item) => item.id === id)
  if (!found) throw new Error(`order ${id} missing`)
  return found
}
export const tickets = (state: VenueState, orderId = 'o1') => state.service.kitchenTickets.filter((ticket) => ticket.orderId === orderId)
