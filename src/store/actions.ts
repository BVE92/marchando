import { openOrderForTable, type Command } from '../domain/index.ts'
import { dispatch } from '../sync/client.ts'
import type { Course, PaymentItem, PaymentMethod, Reservation } from '../types/service.ts'
import { useVenueStore } from './venueStore.ts'

/**
 * UI-facing actions. Each one builds a command (with ids generated here, so the reducer stays
 * pure) and hands it to the sync client, which applies it optimistically and sends it.
 */

const newId = () => crypto.randomUUID()
const venue = () => useVenueStore.getState().venue
const send = (command: Command) => dispatch(command)

export const openTable = (tableId: string, covers: number) => send({ type: 'order/open', orderId: newId(), tableId, covers })

/** Adds one unit, merging into the last untouched line of the same product when possible. */
export function addProduct(tableId: string, productId: string, covers: number): string | undefined {
  const state = venue()
  const order = state ? openOrderForTable(state.service.orders, tableId) : undefined
  const sentIds = new Set(state?.service.kitchenTickets.filter((ticket) => ticket.orderId === order?.id).flatMap((ticket) => ticket.lines.map((line) => line.id)))
  const mergeable = order?.lines.findLast((line) => line.productId === productId && !line.modifiers.length && !line.note && !line.course && !sentIds.has(line.id) && !line.fulfilledQuantity
    && !order.payments.some((payment) => payment.items?.some((item) => item.lineId === line.id)) && !order.adjustments.some((adjustment) => adjustment.lineId === line.id))
  const lineId = mergeable?.id ?? newId()
  return send({ type: 'order/addProduct', orderId: order?.id ?? newId(), tableId, covers, productId, lineId }) ? lineId : undefined
}

export const setLineQuantity = (orderId: string, lineId: string, quantity: number) => send({ type: 'order/setLineQuantity', orderId, lineId, quantity: Math.max(0, quantity) })
export const toggleModifier = (orderId: string, lineId: string, modifierName: string) => send({ type: 'order/toggleModifier', orderId, lineId, modifierName })
export const setLineNote = (orderId: string, lineId: string, note: string) => send({ type: 'order/setLineNote', orderId, lineId, note })
export const setLineCourse = (orderId: string, lineId: string, course: Course) => send({ type: 'order/setLineCourse', orderId, lineId, course })
export const setOrderNotes = (orderId: string, notes: string) => send({ type: 'order/setNotes', orderId, notes })
export const setCovers = (orderId: string, covers: number) => send({ type: 'order/setCovers', orderId, covers })
export const setDiscount = (orderId: string, discount: number) => send({ type: 'order/setDiscount', orderId, discount })
export const sendOrder = (orderId: string) => send({ type: 'order/send', orderId })
export const fireCourse = (orderId: string, course: Course) => send({ type: 'order/fireCourse', orderId, course })
export const adjustLine = (orderId: string, lineId: string, adjustment: 'void' | 'complimentary', quantity: number, reason: string) =>
  send({ type: 'order/adjust', orderId, lineId, adjustmentId: newId(), adjustment, quantity, reason })
export const payAmount = (orderId: string, method: PaymentMethod, amount: number, authCode?: string) =>
  send({ type: 'order/payAmount', orderId, paymentId: newId(), method, amount, ...(authCode ? { authCode } : {}) })
export const payItems = (orderId: string, method: PaymentMethod, items: PaymentItem[], authCode?: string) =>
  send({ type: 'order/payItems', orderId, paymentId: newId(), method, items, ...(authCode ? { authCode } : {}) })
export const transferItems = (orderId: string, targetTableId: string, items: PaymentItem[]) =>
  send({ type: 'order/transferItems', orderId, moveId: newId(), targetTableId, targetOrderId: newId(), items })
export const mergeOrders = (orderId: string, targetOrderId: string) => send({ type: 'order/merge', orderId, targetOrderId })
export const moveOrder = (orderId: string, tableId: string) => send({ type: 'order/move', orderId, tableId })
export const releaseOrder = (orderId: string) => send({ type: 'order/release', orderId })
export const advanceTicket = (ticketId: string, status: 'sent' | 'preparing' | 'ready' | 'served') => send({ type: 'ticket/advance', ticketId, status })
export const adjustStock = (productId: string, delta: number) => send({ type: 'catalog/adjustStock', productId, delta })
export const toggleAvailability = (productId: string) => send({ type: 'catalog/toggleAvailability', productId })
export const addReservation = (reservation: Omit<Reservation, 'id' | 'status' | 'orderId'>) =>
  send({ type: 'reservation/add', reservationId: newId(), ...reservation, tableId: reservation.tableId || undefined })
export const assignReservation = (reservationId: string, tableId?: string) => send({ type: 'reservation/assign', reservationId, tableId })
export const seatReservation = (reservationId: string) => send({ type: 'reservation/seat', reservationId, orderId: newId() })
export const cancelReservation = (reservationId: string) => send({ type: 'reservation/cancel', reservationId })
export const closeCash = () => send({ type: 'cash/close', closingId: newId() })
