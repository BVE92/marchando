import type { Payment } from '../types/service.ts'
import type { VenueState } from '../types/venue.ts'
import type { Command, CommandContext, CommandOf } from './commands.ts'
import { ensure } from './errors.ts'
import { itemsAmount, openLineQuantity, orderRemaining, roundMoney, CENT } from './money.ts'
import {
  addProduct, adjustLine, advanceTicket, fireCourse, mergeOrders, moveOrder, openOrder, releaseOrder, sendOrder, setLineCourse,
  setLineNote, setLineQuantity, setOrderField, toggleModifier, transferItems,
} from './orderCommands.ts'
import { closeIfSettled, findOpenOrder, isLiveTicket, openOrderForTable, replaceOrder, tableExists } from './orders.ts'
import { salesSince } from './report.ts'

/**
 * Pure state transition shared by browser and server. Throws DomainError when the command is
 * not allowed; never reads the clock or generates ids, so every replica reaches the same state.
 */
export function applyCommand(state: VenueState, command: Command, ctx: CommandContext): VenueState {
  switch (command.type) {
    case 'order/open': return openOrder(state, command, ctx)
    case 'order/addProduct': return addProduct(state, command, ctx)
    case 'order/setLineQuantity': return setLineQuantity(state, command)
    case 'order/toggleModifier': return toggleModifier(state, command)
    case 'order/setLineNote': return setLineNote(state, command)
    case 'order/setLineCourse': return setLineCourse(state, command)
    case 'order/setNotes': return setOrderField(state, command.orderId, { notes: command.notes })
    case 'order/setCovers': return setOrderField(state, command.orderId, { covers: command.covers })
    case 'order/setDiscount': return setOrderField(state, command.orderId, { discount: command.discount })
    case 'order/send': return sendOrder(state, command, ctx)
    case 'order/fireCourse': return fireCourse(state, command, ctx)
    case 'order/adjust': return adjustLine(state, command, ctx)
    case 'order/payAmount': return payAmount(state, command, ctx)
    case 'order/payItems': return payItems(state, command, ctx)
    case 'order/transferItems': return transferItems(state, command, ctx)
    case 'order/merge': return mergeOrders(state, command, ctx)
    case 'order/move': return moveOrder(state, command)
    case 'order/release': return releaseOrder(state, command, ctx)
    case 'ticket/advance': return advanceTicket(state, command, ctx)
    case 'catalog/adjustStock': return updateProduct(state, command.productId, (product) => ({ ...product, stock: Math.max(0, product.stock + command.delta) }))
    case 'catalog/toggleAvailability': return updateProduct(state, command.productId, (product) => ({ ...product, available: !product.available }))
    case 'reservation/add': return addReservation(state, command)
    case 'reservation/assign': return assignReservation(state, command)
    case 'reservation/seat': return seatReservation(state, command, ctx)
    case 'reservation/cancel': return updateReservation(state, command.reservationId, (reservation) => {
      ensure(reservation.status === 'booked', 'Solo se cancelan reservas pendientes')
      return { ...reservation, status: 'cancelled' }
    })
    case 'cash/close': return closeCash(state, command, ctx)
    case 'floor/replace': return replaceFloor(state, command)
  }
}

function recordPayment(state: VenueState, orderId: string, payment: Payment, at: string): VenueState {
  const order = findOpenOrder(state, orderId)
  return closeIfSettled(replaceOrder(state, { ...order, payments: [...order.payments, payment] }), orderId, at)
}

function payAmount(state: VenueState, command: CommandOf<'order/payAmount'>, ctx: CommandContext): VenueState {
  const order = findOpenOrder(state, command.orderId)
  const remaining = orderRemaining(order, state.service.products)
  ensure(remaining > CENT, 'La cuenta ya está pagada')
  const amount = roundMoney(Math.min(remaining, command.amount))
  return recordPayment(state, order.id, { id: command.paymentId, method: command.method, amount, createdAt: ctx.at, ...(command.authCode ? { authCode: command.authCode } : {}) }, ctx.at)
}

function payItems(state: VenueState, command: CommandOf<'order/payItems'>, ctx: CommandContext): VenueState {
  const order = findOpenOrder(state, command.orderId)
  const items = command.items.map((item) => ({ lineId: item.lineId, quantity: Math.min(openLineQuantity(order, item.lineId), item.quantity) })).filter((item) => item.quantity > 0)
  ensure(items.length, 'Esos artículos ya están cobrados')
  const amount = itemsAmount(order, state.service.products, items)
  const remaining = orderRemaining(order, state.service.products)
  ensure(amount > 0 && amount <= remaining + CENT, 'La selección supera lo pendiente')
  const units = items.reduce((sum, item) => sum + item.quantity, 0)
  return recordPayment(state, order.id, {
    id: command.paymentId, method: command.method, amount: Math.min(amount, remaining), createdAt: ctx.at, items,
    reference: `${units} ${units === 1 ? 'artículo' : 'artículos'}`, ...(command.authCode ? { authCode: command.authCode } : {}),
  }, ctx.at)
}

const updateProduct = (state: VenueState, productId: string, update: (product: VenueState['service']['products'][number]) => VenueState['service']['products'][number]): VenueState => {
  ensure(state.service.products.some((product) => product.id === productId), 'Producto desconocido')
  return { ...state, service: { ...state.service, products: state.service.products.map((product) => product.id === productId ? update(product) : product) } }
}

type Reservation = VenueState['service']['reservations'][number]

const updateReservation = (state: VenueState, reservationId: string, update: (reservation: Reservation) => Reservation): VenueState => {
  const reservation = state.service.reservations.find((item) => item.id === reservationId)
  ensure(reservation, 'La reserva ya no existe')
  return { ...state, service: { ...state.service, reservations: state.service.reservations.map((item) => item.id === reservationId ? update(item) : item) } }
}

function addReservation(state: VenueState, command: CommandOf<'reservation/add'>): VenueState {
  ensure(!state.service.reservations.some((item) => item.id === command.reservationId), 'Identificador de reserva repetido')
  if (command.tableId) ensure(tableExists(state, command.tableId), 'Esa mesa ya no existe en el plano')
  const reservation: Reservation = {
    id: command.reservationId, guestName: command.guestName.trim(), phone: command.phone.trim(), partySize: command.partySize,
    time: command.time, notes: command.notes.trim(), status: 'booked', ...(command.tableId ? { tableId: command.tableId } : {}),
  }
  return { ...state, service: { ...state.service, reservations: [...state.service.reservations, reservation] } }
}

function assignReservation(state: VenueState, command: CommandOf<'reservation/assign'>): VenueState {
  if (command.tableId) ensure(tableExists(state, command.tableId), 'Esa mesa ya no existe en el plano')
  return updateReservation(state, command.reservationId, (reservation) => {
    ensure(reservation.status === 'booked', 'La reserva ya no está pendiente')
    const { tableId: _previous, ...rest } = reservation
    return command.tableId ? { ...rest, tableId: command.tableId } : rest
  })
}

function seatReservation(state: VenueState, command: CommandOf<'reservation/seat'>, ctx: CommandContext): VenueState {
  const reservation = state.service.reservations.find((item) => item.id === command.reservationId)
  ensure(reservation, 'La reserva ya no existe')
  ensure(reservation.status === 'booked', 'La reserva ya no está pendiente')
  ensure(reservation.tableId, 'Asigna una mesa antes de sentar')
  ensure(!openOrderForTable(state.service.orders, reservation.tableId), 'La mesa sigue ocupada')
  const opened = openOrder(state, { type: 'order/open', orderId: command.orderId, tableId: reservation.tableId, covers: reservation.partySize, simulated: command.simulated }, ctx)
  return updateReservation(opened, reservation.id, (item) => ({ ...item, status: 'seated', orderId: command.orderId }))
}

function closeCash(state: VenueState, command: CommandOf<'cash/close'>, ctx: CommandContext): VenueState {
  const last = state.service.closings.at(-1)
  const from = last?.closedAt ?? '1970-01-01T00:00:00.000Z'
  const sales = salesSince(state, from, ctx.at)
  ensure(sales.orders > 0, 'No hay ventas desde el último cierre')
  const closing = {
    id: command.closingId, number: (last?.number ?? 0) + 1, closedAt: ctx.at, closedBy: ctx.actor.name, from,
    orders: sales.orders, covers: sales.covers, gross: sales.gross, card: sales.byMethod.card + sales.byMethod.split, cash: sales.byMethod.cash,
  }
  return { ...state, service: { ...state.service, closings: [...state.service.closings, closing] } }
}

function replaceFloor(state: VenueState, command: CommandOf<'floor/replace'>): VenueState {
  const remaining = new Set(command.spaces.flatMap((space) => space.tables.map((table) => table.id)))
  const busy = state.service.orders.find((order) => order.status !== 'closed' && !remaining.has(order.tableId))
  ensure(!busy, 'No puedes quitar una mesa con la cuenta abierta')
  const live = state.service.kitchenTickets.find((ticket) => isLiveTicket(ticket) && !remaining.has(ticket.tableId))
  ensure(!live, 'No puedes quitar una mesa con comandas en marcha')
  return { ...state, floor: { spaces: command.spaces } }
}
