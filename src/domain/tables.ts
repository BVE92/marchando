import type { FloorTable, TableStatus } from '../types/floorPlan.ts'
import type { KitchenTicket, Reservation, TableOrder } from '../types/service.ts'
import type { VenueState } from '../types/venue.ts'
import { openOrderForTable } from './orders.ts'

/** A booked table shows as reserved this long before the guests are due. */
export const RESERVATION_HOLD_MINUTES = 90

export interface LiveTable {
  table: FloorTable
  status: TableStatus
  order?: TableOrder
  booking?: Reservation
  hasReadyDishes: boolean
  hasHeldCourse: boolean
}

export const nextBookingFor = (reservations: Reservation[], tableId: string): Reservation | undefined => reservations
  .filter((item) => item.tableId === tableId && item.status === 'booked')
  .sort((a, b) => a.time.localeCompare(b.time))[0]

/** Table status is derived from service data, never stored: it cannot drift from reality. */
export function liveTables(state: Pick<VenueState, 'service'>, tables: FloorTable[], now: number): LiveTable[] {
  const { orders, reservations, kitchenTickets } = state.service
  return tables.map((table) => {
    const order = openOrderForTable(orders, table.id)
    const booking = nextBookingFor(reservations, table.id)
    const tickets: KitchenTicket[] = order ? kitchenTickets.filter((ticket) => ticket.orderId === order.id) : []
    const dueSoon = booking ? new Date(booking.time).getTime() - now <= RESERVATION_HOLD_MINUTES * 60_000 : false
    const status: TableStatus = order ? 'occupied' : dueSoon ? 'reserved' : 'free'
    return {
      table, status, order, booking,
      hasReadyDishes: tickets.some((ticket) => ticket.status === 'ready'),
      hasHeldCourse: tickets.some((ticket) => ticket.status === 'held'),
    }
  })
}

export const allTables = (state: Pick<VenueState, 'floor'>): FloorTable[] => state.floor.spaces.flatMap((space) => space.tables)
