import { describe, expect, it } from 'vitest'
import {
  equalShare, itemsAmount, lineUnitPrice, orderGross, orderRemaining, orderSubtotal, orderTax, paidAmount, roundMoney,
} from '../index.ts'
import { add, open, order, run } from './helpers.ts'

describe('roundMoney', () => {
  it('rounds half cents up instead of down because of binary floats', () => {
    expect(roundMoney(1.005)).toBe(1.01)
    expect(roundMoney(0.1 + 0.2)).toBe(0.3)
  })
})

describe('equalShare', () => {
  it('gives the rounding cent to the first share so the parts add up exactly', () => {
    const remaining = 10
    const first = equalShare(remaining, 3)
    expect(first).toBe(3.34)
    expect(roundMoney(first + equalShare(remaining - first, 2) * 2)).toBe(10)
  })

  it('returns the whole amount for one part', () => {
    expect(equalShare(12.5, 1)).toBe(12.5)
  })
})

describe('order totals', () => {
  const state = run([open(), add('drink-beer', 'l1', 3), add('main-burger', 'l2', 1)])
  const products = state.service.products

  it('adds line prices', () => {
    expect(orderSubtotal(order(state), products)).toBe(roundMoney(2.7 * 3 + 13.9))
  })

  it('includes paid modifiers in the unit price', () => {
    const withJar = run([{ type: 'order/toggleModifier', orderId: 'o1', lineId: 'l1', modifierName: 'Jarra grande' }], state)
    const line = order(withJar).lines.find((item) => item.id === 'l1')!
    expect(lineUnitPrice(line, products)).toBe(4.7)
  })

  it('applies the discount to the gross total and extracts VAT from it', () => {
    const discounted = run([{ type: 'order/setDiscount', orderId: 'o1', discount: 10 }], state)
    const gross = orderGross(order(discounted), products)
    expect(gross).toBe(roundMoney(22 * 0.9))
    expect(orderTax(order(discounted), products)).toBeCloseTo(gross - gross / 1.1, 1)
  })

  it('prices a selection of items', () => {
    expect(itemsAmount(order(state), products, [{ lineId: 'l1', quantity: 2 }])).toBe(5.4)
  })

  it('subtracts payments from what is left', () => {
    const paid = run([{ type: 'order/payAmount', orderId: 'o1', paymentId: 'p1', method: 'cash', amount: 10 }], state, 10)
    expect(paidAmount(order(paid))).toBe(10)
    expect(orderRemaining(order(paid), products)).toBe(12)
  })
})
