import type { PaymentMethod, ProductCategory } from '../types/service.ts'
import type { VenueState } from '../types/venue.ts'
import { adjustedLineQuantity, billableLineQuantity, lineUnitPrice, orderGross, orderTax, roundMoney } from './money.ts'

export interface SalesReport {
  from: string
  to: string
  orders: number
  covers: number
  gross: number
  tax: number
  averageTicket: number
  byMethod: Record<PaymentMethod, number>
  byCategory: Record<ProductCategory, number>
  /** Sales by local hour, only for hours with activity, oldest first. */
  byHour: Array<{ hour: number; label: string; gross: number }>
  topProducts: Array<{ productId: string; name: string; units: number; gross: number }>
  voided: { units: number; amount: number }
  complimentary: { units: number; amount: number }
}

const emptyCategories = (): Record<ProductCategory, number> => ({ drinks: 0, starters: 0, mains: 0, menus: 0, desserts: 0 })

/** Figures for orders closed in (from, to]; merged-away orders are counted in their target. */
export function salesSince(state: VenueState, from: string, to: string): SalesReport {
  const { products } = state.service
  const closed = state.service.orders.filter((order) => order.status === 'closed' && !order.mergedIntoOrderId && order.lines.length > 0 && order.closedAt && order.closedAt > from && order.closedAt <= to)
  const byMethod: Record<PaymentMethod, number> = { card: 0, cash: 0, split: 0 }
  const byCategory = emptyCategories()
  const hours = new Map<number, number>()
  const productTotals = new Map<string, { units: number; gross: number }>()
  const voided = { units: 0, amount: 0 }
  const complimentary = { units: 0, amount: 0 }
  let gross = 0
  let tax = 0
  let covers = 0
  for (const order of closed) {
    const orderTotal = orderGross(order, products)
    gross += orderTotal
    tax += orderTax(order, products)
    covers += order.covers
    for (const payment of order.payments) byMethod[payment.method] += payment.amount
    const hourStart = new Date(order.closedAt ?? order.openedAt)
    hourStart.setMinutes(0, 0, 0)
    hours.set(hourStart.getTime(), (hours.get(hourStart.getTime()) ?? 0) + orderTotal)
    for (const line of order.lines) {
      const product = products.find((item) => item.id === line.productId)
      const unit = lineUnitPrice(line, products)
      const billable = billableLineQuantity(order, line.id)
      const lineGross = unit * billable * (1 - order.discount / 100)
      if (product) byCategory[product.category] += lineGross
      const current = productTotals.get(line.productId) ?? { units: 0, gross: 0 }
      productTotals.set(line.productId, { units: current.units + billable, gross: current.gross + lineGross })
      const voidUnits = adjustedLineQuantity(order, line.id, 'void')
      const compUnits = adjustedLineQuantity(order, line.id, 'complimentary')
      voided.units += voidUnits
      voided.amount += voidUnits * unit
      complimentary.units += compUnits
      complimentary.amount += compUnits * unit
    }
  }
  const round = (record: Record<string, number>) => Object.fromEntries(Object.entries(record).map(([key, value]) => [key, roundMoney(value)]))
  return {
    from,
    to,
    orders: closed.length,
    covers,
    gross: roundMoney(gross),
    tax: roundMoney(tax),
    averageTicket: closed.length ? roundMoney(gross / closed.length) : 0,
    byMethod: round(byMethod) as Record<PaymentMethod, number>,
    byCategory: round(byCategory) as Record<ProductCategory, number>,
    byHour: [...hours.entries()].sort(([a], [b]) => a - b).map(([time, value]) => {
      const hour = new Date(time).getHours()
      return { hour, label: `${String(hour).padStart(2, '0')}h`, gross: roundMoney(value) }
    }),
    topProducts: [...productTotals.entries()]
      .map(([productId, totals]) => ({ productId, name: products.find((item) => item.id === productId)?.name ?? productId, units: totals.units, gross: roundMoney(totals.gross) }))
      .filter((item) => item.units > 0)
      .sort((a, b) => b.gross - a.gross)
      .slice(0, 6),
    voided: { units: voided.units, amount: roundMoney(voided.amount) },
    complimentary: { units: complimentary.units, amount: roundMoney(complimentary.amount) },
  }
}

export const lastClosingAt = (state: VenueState): string => state.service.closings.at(-1)?.closedAt ?? '1970-01-01T00:00:00.000Z'
