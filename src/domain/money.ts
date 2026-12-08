import type { KitchenTicket, OrderAdjustment, OrderLine, Product, TableOrder } from '../types/service.ts'

/** Amounts below one cent are treated as settled. */
export const CENT = 0.01

export const roundMoney = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100

export const productById = (products: Product[], id: string): Product | undefined => products.find((product) => product.id === id)

export const lineUnitPrice = (line: OrderLine, products: Product[]): number =>
  (productById(products, line.productId)?.price ?? 0) + line.modifiers.reduce((sum, modifier) => sum + modifier.price, 0)

export const paidLineQuantity = (order: TableOrder, lineId: string): number =>
  order.payments.reduce((total, payment) => total + (payment.items?.find((item) => item.lineId === lineId)?.quantity ?? 0), 0)

export const adjustedLineQuantity = (order: TableOrder, lineId: string, type?: OrderAdjustment['type']): number =>
  order.adjustments
    .filter((adjustment) => adjustment.lineId === lineId && (!type || adjustment.type === type))
    .reduce((total, adjustment) => total + adjustment.quantity, 0)

export const billableLineQuantity = (order: TableOrder, lineId: string): number =>
  Math.max(0, (order.lines.find((line) => line.id === lineId)?.quantity ?? 0) - adjustedLineQuantity(order, lineId))

/** Units of a line that can still be paid for, moved or adjusted. */
export const openLineQuantity = (order: TableOrder, lineId: string): number =>
  Math.max(0, billableLineQuantity(order, lineId) - paidLineQuantity(order, lineId))

export const orderSubtotal = (order: TableOrder, products: Product[]): number =>
  roundMoney(order.lines.reduce((total, line) => total + lineUnitPrice(line, products) * billableLineQuantity(order, line.id), 0))

export const orderGross = (order: TableOrder, products: Product[]): number =>
  roundMoney(Math.max(0, orderSubtotal(order, products) * (1 - order.discount / 100)))

export const paidAmount = (order: TableOrder): number => roundMoney(order.payments.reduce((total, payment) => total + payment.amount, 0))

export const orderRemaining = (order: TableOrder, products: Product[]): number => roundMoney(Math.max(0, orderGross(order, products) - paidAmount(order)))

/** VAT contained in the gross amount, line by line so mixed rates stay correct. */
export const orderTax = (order: TableOrder, products: Product[]): number => roundMoney(order.lines.reduce((total, line) => {
  const rate = productById(products, line.productId)?.taxRate ?? 0
  const gross = lineUnitPrice(line, products) * billableLineQuantity(order, line.id) * (1 - order.discount / 100)
  return total + gross - gross / (1 + rate / 100)
}, 0))

export const itemsAmount = (order: TableOrder, products: Product[], items: Array<{ lineId: string; quantity: number }>): number =>
  roundMoney(items.reduce((total, item) => {
    const line = order.lines.find((entry) => entry.id === item.lineId)
    return total + (line ? lineUnitPrice(line, products) * item.quantity : 0)
  }, 0) * (1 - order.discount / 100))

/**
 * Splits what is left into `parts` shares that add up exactly to the remaining amount:
 * the first share absorbs the rounding cent so the last payer never owes 0.01.
 */
export const equalShare = (remaining: number, parts: number): number => {
  if (parts <= 1) return roundMoney(remaining)
  const base = Math.floor((remaining / parts) * 100) / 100
  return roundMoney(remaining - base * (parts - 1))
}

export const sentLineQuantity = (orderId: string, lineId: string, tickets: KitchenTicket[]): number =>
  tickets.filter((ticket) => ticket.orderId === orderId)
    .reduce((total, ticket) => total + (ticket.lines.find((item) => item.id === lineId)?.quantity ?? 0), 0)

/** Lines (with the quantity still to send) that have not reached kitchen or bar yet. */
export const pendingOrderLines = (order: TableOrder, tickets: KitchenTicket[]): OrderLine[] => order.lines.map((line) => {
  const sent = sentLineQuantity(order.id, line.id, tickets)
  const voided = adjustedLineQuantity(order, line.id, 'void')
  return { ...line, quantity: Math.max(0, line.quantity - voided - sent - (line.fulfilledQuantity ?? 0)) }
}).filter((line) => line.quantity > 0)

export const soldUnits = (order: TableOrder, productId: string): number => order.lines
  .filter((line) => line.productId === productId)
  .reduce((sum, line) => sum + line.quantity - adjustedLineQuantity(order, line.id, 'void'), 0)
