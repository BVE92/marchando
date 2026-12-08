import type { Course, KitchenTicket, OrderStatus, Product, ProductCategory, TableOrder } from '../types/service.ts'
import type { VenueState } from '../types/venue.ts'
import { ensure } from './errors.ts'
import { orderGross, orderRemaining, paidAmount, pendingOrderLines, soldUnits, CENT } from './money.ts'

export const defaultCourse: Record<ProductCategory, Course> = { drinks: 0, starters: 1, menus: 1, mains: 2, desserts: 3 }

export const courseLabels: Record<Course, string> = { 0: 'Bebida', 1: 'Primeros', 2: 'Segundos', 3: 'Postres' }

export const lineCourse = (line: { productId: string; course?: Course }, products: Product[]): Course => {
  const category = products.find((product) => product.id === line.productId)?.category ?? 'mains'
  if (category === 'drinks') return 0
  return line.course ?? defaultCourse[category]
}

export const isLiveTicket = (ticket: KitchenTicket): boolean => ticket.status !== 'served'

export const openOrderForTable = (orders: TableOrder[], tableId: string): TableOrder | undefined =>
  orders.findLast((order) => order.tableId === tableId && order.status !== 'closed')

export const findOrder = (state: VenueState, orderId: string): TableOrder => {
  const order = state.service.orders.find((item) => item.id === orderId)
  ensure(order, 'La cuenta ya no existe')
  return order
}

export const findOpenOrder = (state: VenueState, orderId: string): TableOrder => {
  const order = findOrder(state, orderId)
  ensure(order.status !== 'closed', 'La cuenta ya está cerrada')
  return order
}

export const tableExists = (state: VenueState, tableId: string): boolean =>
  state.floor.spaces.some((space) => space.tables.some((table) => table.id === tableId))

export const replaceOrder = (state: VenueState, order: TableOrder): VenueState => ({
  ...state,
  service: { ...state.service, orders: state.service.orders.map((item) => item.id === order.id ? order : item) },
})

export const ticketsOf = (state: VenueState, orderId: string): KitchenTicket[] =>
  state.service.kitchenTickets.filter((ticket) => ticket.orderId === orderId)

/** The order's headline status, derived from what is still unsent and where its tickets are. */
export const deriveOrderStatus = (order: TableOrder, tickets: KitchenTicket[]): Exclude<OrderStatus, 'closed'> => {
  if (pendingOrderLines(order, tickets).length) return 'draft'
  const related = tickets.filter((ticket) => ticket.orderId === order.id)
  if (related.some((ticket) => ticket.status === 'preparing')) return 'preparing'
  if (related.some((ticket) => ticket.status === 'sent')) return 'sent'
  if (related.some((ticket) => ticket.status === 'ready')) return 'ready'
  return 'served'
}

export const refreshOrderStatus = (state: VenueState, orderId: string): VenueState => {
  const order = state.service.orders.find((item) => item.id === orderId)
  if (!order || order.status === 'closed') return state
  const status = deriveOrderStatus(order, state.service.kitchenTickets)
  return status === order.status ? state : replaceOrder(state, { ...order, status })
}

export const isSettled = (order: TableOrder, products: Product[]): boolean =>
  orderRemaining(order, products) <= CENT && (order.payments.length > 0 || order.adjustments.length > 0) && order.lines.length > 0

/**
 * Closes the order once it is fully paid (or fully voided/comped) AND nothing is still
 * cooking. A table that pays before its desserts are out stays open until the pass is clear,
 * so the kitchen never loses a ticket for a table that has already gone.
 */
export const closeIfSettled = (state: VenueState, orderId: string, at: string): VenueState => {
  const order = state.service.orders.find((item) => item.id === orderId)
  if (!order || order.status === 'closed') return state
  if (!isSettled(order, state.service.products)) return state
  if (ticketsOf(state, orderId).some(isLiveTicket)) return state
  return closeOrder(state, order, at)
}

export const closeOrder = (state: VenueState, order: TableOrder, at: string): VenueState => {
  const { products, reservations, orders } = state.service
  return {
    ...state,
    service: {
      ...state.service,
      orders: orders.map((item) => item.id === order.id ? { ...order, status: 'closed', closedAt: at } : item),
      products: products.map((product) => {
        const sold = soldUnits(order, product.id)
        return sold > 0 ? { ...product, stock: Math.max(0, product.stock - sold) } : product
      }),
      reservations: reservations.map((reservation) => reservation.status === 'seated' && (reservation.orderId === order.id || (!reservation.orderId && reservation.tableId === order.tableId))
        ? { ...reservation, status: 'completed' }
        : reservation),
    },
  }
}

export const newOrder = (id: string, tableId: string, covers: number, at: string, simulated?: boolean): TableOrder => ({
  id, tableId, covers, openedAt: at, status: 'draft', lines: [], notes: '', discount: 0, payments: [], adjustments: [], ...(simulated ? { simulated } : {}),
})

export const orderDue = (order: TableOrder, products: Product[]) => ({ gross: orderGross(order, products), paid: paidAmount(order), remaining: orderRemaining(order, products) })
