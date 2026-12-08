import type { VenueState } from '../types/venue.ts'
import type { Command } from './commands.ts'
import { courseLabels } from './orders.ts'

const money = (value: number) => `${value.toFixed(2).replace('.', ',')} €`

/** One line, in the staff's own words, for the activity log. Uses the state *before* the command. */
export function describeCommand(state: VenueState, command: Command): string {
  const tableName = (tableId?: string) => state.floor.spaces.flatMap((space) => space.tables).find((table) => table.id === tableId)?.name ?? 'Mesa'
  const orderTable = (orderId: string) => tableName(state.service.orders.find((order) => order.id === orderId)?.tableId)
  const productName = (productId: string) => state.service.products.find((product) => product.id === productId)?.name ?? 'producto'
  const lineProduct = (orderId: string, lineId: string) => {
    const line = state.service.orders.find((order) => order.id === orderId)?.lines.find((item) => item.id === lineId)
    return line ? productName(line.productId) : 'artículo'
  }
  const guest = (reservationId: string) => state.service.reservations.find((item) => item.id === reservationId)?.guestName ?? 'reserva'
  switch (command.type) {
    case 'order/open': return `${tableName(command.tableId)}: abierta para ${command.covers} pax`
    case 'order/addProduct': return `${tableName(command.tableId)}: +${command.quantity ?? 1} ${productName(command.productId)}`
    case 'order/setLineQuantity': return `${orderTable(command.orderId)}: ${lineProduct(command.orderId, command.lineId)} × ${command.quantity}`
    case 'order/toggleModifier': return `${orderTable(command.orderId)}: ${command.modifierName} en ${lineProduct(command.orderId, command.lineId)}`
    case 'order/setLineNote': return `${orderTable(command.orderId)}: nota en ${lineProduct(command.orderId, command.lineId)}`
    case 'order/setLineCourse': return `${orderTable(command.orderId)}: ${lineProduct(command.orderId, command.lineId)} a ${courseLabels[command.course].toLowerCase()}`
    case 'order/setNotes': return `${orderTable(command.orderId)}: nota para cocina`
    case 'order/setCovers': return `${orderTable(command.orderId)}: ${command.covers} comensales`
    case 'order/setDiscount': return `${orderTable(command.orderId)}: descuento ${command.discount} %`
    case 'order/send': return `${orderTable(command.orderId)}: comanda marchada`
    case 'order/fireCourse': return `${orderTable(command.orderId)}: marchan ${courseLabels[command.course].toLowerCase()}`
    case 'order/adjust': return `${orderTable(command.orderId)}: ${command.adjustment === 'void' ? 'anulación' : 'invitación'} de ${command.quantity} ${lineProduct(command.orderId, command.lineId)} (${command.reason})`
    case 'order/payAmount': return `${orderTable(command.orderId)}: cobro ${money(command.amount)} ${command.method === 'cash' ? 'en efectivo' : 'con tarjeta'}`
    case 'order/payItems': return `${orderTable(command.orderId)}: cobro por artículos`
    case 'order/transferItems': return `${orderTable(command.orderId)}: artículos movidos a ${tableName(command.targetTableId)}`
    case 'order/merge': return `${orderTable(command.orderId)}: unida con ${orderTable(command.targetOrderId)}`
    case 'order/move': return `${orderTable(command.orderId)}: trasladada a ${tableName(command.tableId)}`
    case 'order/release': return `${orderTable(command.orderId)}: liberada sin consumo`
    case 'ticket/advance': {
      const ticket = state.service.kitchenTickets.find((item) => item.id === command.ticketId)
      const label = { sent: 'devuelta a nuevas', preparing: 'en marcha', ready: 'al pase', served: 'servida' }[command.status]
      return `${tableName(ticket?.tableId)}: ${ticket?.station === 'bar' ? 'barra' : 'cocina'} ${label}`
    }
    case 'catalog/adjustStock': return `Stock de ${productName(command.productId)} ${command.delta > 0 ? '+' : ''}${command.delta}`
    case 'catalog/toggleAvailability': return `${productName(command.productId)} ${state.service.products.find((item) => item.id === command.productId)?.available ? 'fuera de carta' : 'de vuelta en carta'}`
    case 'reservation/add': return `Reserva nueva: ${command.guestName}, ${command.partySize} pax`
    case 'reservation/assign': return `Reserva de ${guest(command.reservationId)}: ${command.tableId ? tableName(command.tableId) : 'sin mesa'}`
    case 'reservation/seat': return `${guest(command.reservationId)} sentados`
    case 'reservation/cancel': return `Reserva de ${guest(command.reservationId)} cancelada`
    case 'cash/close': return `Cierre de caja Z-${String(state.service.closings.length + 1).padStart(3, '0')}`
    case 'floor/replace': return 'Plano del local actualizado'
  }
}
