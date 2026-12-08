import type { KitchenTicket, PaymentMethod, Product, TableOrder } from '../types/service.ts'
import type { VenueState } from '../types/venue.ts'
import type { Actor, Command } from './commands.ts'
import { equalShare, orderRemaining } from './money.ts'
import { isLiveTicket } from './orders.ts'
import { allTables, liveTables } from './tables.ts'

/**
 * The demo restaurant keeps working when nobody is watching: simulated guests arrive, order,
 * eat and pay, and a simulated kitchen cooks whatever is sent while no cook is logged in.
 * Pure function of (state, clock, randomness): the server applies its output as ordinary
 * commands, so simulated activity follows exactly the same rules as real staff.
 */

export const simulatedWaiter: Actor = { id: 'simulator-floor', name: 'Sala (simulada)', role: 'waiter' }
export const simulatedKitchen: Actor = { id: 'simulator-kitchen', name: 'Cocina (simulada)', role: 'kitchen' }

export interface SimulationInput {
  state: VenueState
  now: number
  random: () => number
  /** True while a person with the kitchen role is connected: then the simulator never cooks. */
  kitchenStaffed: boolean
  newId: () => string
}

export interface SimulatedCommand { command: Command; actor: Actor }

const MINUTE = 60_000
/** Orders nobody has touched for this long are finished by the simulator, so demos never stall. */
export const ADOPT_IDLE_MINUTES = 30
const TARGET_OCCUPANCY = 0.6
const MIN_FUTURE_BOOKINGS = 3
/** Cap per tick so the activity feed reads like a real service, not a flood. */
const MAX_COMMANDS_PER_TICK = 4

/** Stable pseudo-random number in [0, 1) for an id, so delays do not depend on tick timing. */
export function hashUnit(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) / 4294967296
}

const between = (seed: string, min: number, max: number) => (min + hashUnit(seed) * (max - min)) * MINUTE
const elapsed = (iso: string, now: number) => now - new Date(iso).getTime()

const lastActivity = (order: TableOrder, tickets: KitchenTicket[]): number => Math.max(
  new Date(order.openedAt).getTime(),
  ...tickets.map((ticket) => new Date(ticket.updatedAt).getTime()),
  ...order.payments.map((payment) => new Date(payment.createdAt).getTime()),
  ...order.adjustments.map((adjustment) => new Date(adjustment.createdAt).getTime()),
)

const pick = <T>(items: T[], random: () => number): T | undefined => items[Math.floor(random() * items.length)]

function kitchenSteps(state: VenueState, now: number): SimulatedCommand[] {
  return state.service.kitchenTickets.filter(isLiveTicket).flatMap((ticket): SimulatedCommand[] => {
    const fast = ticket.station === 'bar'
    if (ticket.status === 'sent' && elapsed(ticket.firedAt ?? ticket.createdAt, now) > between(`${ticket.id}:start`, fast ? 0.3 : 1, fast ? 1 : 3)) {
      return [{ command: { type: 'ticket/advance', ticketId: ticket.id, status: 'preparing' }, actor: simulatedKitchen }]
    }
    if (ticket.status === 'preparing' && elapsed(ticket.updatedAt, now) > between(`${ticket.id}:cook`, fast ? 0.5 : 4, fast ? 1.5 : 9)) {
      return [{ command: { type: 'ticket/advance', ticketId: ticket.id, status: 'ready' }, actor: simulatedKitchen }]
    }
    return []
  })
}

const productsIn = (products: Product[], category: Product['category']) => products.filter((product) => product.category === category && product.available && product.stock > 0)

function orderItems(order: TableOrder, products: Product[], random: () => number, newId: () => string): Command[] {
  const add = (product: Product | undefined, quantity: number): Command[] => product && quantity > 0
    ? [{ type: 'order/addProduct', orderId: order.id, tableId: order.tableId, covers: order.covers, productId: product.id, lineId: newId(), quantity: Math.min(quantity, product.stock) }]
    : []
  const drinks = productsIn(products, 'drinks')
  const firstDrink = Math.ceil(order.covers * 0.6)
  return [
    ...add(pick(drinks, random), firstDrink),
    ...add(pick(drinks, random), order.covers - firstDrink),
    ...add(pick(productsIn(products, 'starters'), random), Math.max(1, Math.floor(order.covers / 2))),
    ...add(pick([...productsIn(products, 'mains'), ...productsIn(products, 'menus')], random), Math.ceil(order.covers / 2)),
    ...add(pick(productsIn(products, 'mains'), random), Math.floor(order.covers / 2)),
    { type: 'order/send', orderId: order.id },
  ]
}

function payCommands(order: TableOrder, products: Product[], newId: () => string): Command[] {
  const remaining = orderRemaining(order, products)
  const roll = hashUnit(`${order.id}:pay`)
  const method: PaymentMethod = roll < 0.6 ? 'card' : roll < 0.85 ? 'cash' : 'split'
  const authCode = () => String(100000 + Math.floor(hashUnit(`${order.id}:${method}`) * 899999))
  if (method === 'split' && remaining > 2) {
    const first = equalShare(remaining, 2)
    return [
      { type: 'order/payAmount', orderId: order.id, paymentId: newId(), method: 'card', amount: first, authCode: authCode() },
      { type: 'order/payAmount', orderId: order.id, paymentId: newId(), method: 'card', amount: remaining - first, authCode: authCode() },
    ]
  }
  return [{ type: 'order/payAmount', orderId: order.id, paymentId: newId(), method, amount: remaining, ...(method === 'card' ? { authCode: authCode() } : {}) }]
}

/** The next thing a simulated waiter does at one table, if anything is due. */
function waiterStep(state: VenueState, order: TableOrder, now: number, random: () => number, newId: () => string): Command[] {
  const { products } = state.service
  const tickets = state.service.kitchenTickets.filter((ticket) => ticket.orderId === order.id)
  const sinceOpen = elapsed(order.openedAt, now)
  if (!order.lines.length) return sinceOpen > between(`${order.id}:order`, 1, 3) ? orderItems(order, products, random, newId) : []
  if (order.status === 'draft' && tickets.every((ticket) => !isLiveTicket(ticket))) return [{ type: 'order/send', orderId: order.id }]
  const ready = tickets.find((ticket) => ticket.status === 'ready' && elapsed(ticket.updatedAt, now) > between(`${ticket.id}:serve`, 0.5, 2.5))
  if (ready) return [{ type: 'ticket/advance', ticketId: ready.id, status: 'served' }]
  const cooking = tickets.some((ticket) => ['sent', 'preparing', 'ready'].includes(ticket.status))
  if (cooking) return []
  const quietFor = now - lastActivity(order, tickets)
  const held = tickets.filter((ticket) => ticket.status === 'held').sort((a, b) => a.course - b.course)[0]
  if (held) return quietFor > between(`${held.id}:fire`, 3, 7) ? [{ type: 'order/fireCourse', orderId: order.id, course: held.course }] : []
  const hadDessert = order.lines.some((line) => products.find((product) => product.id === line.productId)?.category === 'desserts')
  if (!hadDessert && hashUnit(`${order.id}:dessert`) < 0.55 && quietFor > between(`${order.id}:dessert-time`, 5, 10)) {
    const dessert = pick(productsIn(products, 'desserts'), random)
    return dessert ? [
      { type: 'order/addProduct', orderId: order.id, tableId: order.tableId, covers: order.covers, productId: dessert.id, lineId: newId(), quantity: Math.max(1, Math.ceil(order.covers / 2)) },
      { type: 'order/send', orderId: order.id },
    ] : []
  }
  if (orderRemaining(order, products) > 0 && quietFor > between(`${order.id}:bill`, 5, 11)) return payCommands(order, products, newId)
  return []
}

function floorSteps(state: VenueState, now: number, random: () => number, newId: () => string): Command[] {
  const tables = liveTables(state, allTables(state), now)
  const booked = state.service.reservations.filter((reservation) => reservation.status === 'booked')
  for (const reservation of booked) {
    const due = new Date(reservation.time).getTime() - now
    if (due < -20 * MINUTE) return [{ type: 'reservation/cancel', reservationId: reservation.id }]
    const table = tables.find((entry) => entry.table.id === reservation.tableId)
    if (reservation.tableId && due < 2 * MINUTE && table && !table.order) return [{ type: 'reservation/seat', reservationId: reservation.id, orderId: newId(), simulated: true }]
    if (!reservation.tableId && due < 20 * MINUTE) {
      const fit = tables.filter((entry) => !entry.order && !entry.booking && entry.table.seats >= reservation.partySize).sort((a, b) => a.table.seats - b.table.seats)[0]
      if (fit) return [{ type: 'reservation/assign', reservationId: reservation.id, tableId: fit.table.id }]
    }
  }
  const futureBookings = booked.filter((reservation) => new Date(reservation.time).getTime() > now).length
  if (futureBookings < MIN_FUTURE_BOOKINGS) {
    const time = new Date(now + (60 + Math.floor(random() * 8) * 15) * MINUTE)
    time.setMinutes(Math.round(time.getMinutes() / 15) * 15, 0, 0)
    const guest = pick(GUESTS, random) ?? GUESTS[0]
    return [{ type: 'reservation/add', reservationId: newId(), guestName: guest, phone: `6${Math.floor(10_000_000 + random() * 89_999_999)}`.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3'), partySize: 2 + Math.floor(random() * 5), time: time.toISOString(), notes: '' }]
  }
  const occupied = tables.filter((entry) => entry.order).length
  const lastSeat = Math.max(0, ...state.service.orders.filter((order) => order.simulated).map((order) => new Date(order.openedAt).getTime()))
  if (occupied / Math.max(1, tables.length) < TARGET_OCCUPANCY && now - lastSeat > 3 * MINUTE && random() < 0.5) {
    const free = tables.filter((entry) => entry.status === 'free' && (!entry.booking || new Date(entry.booking.time).getTime() - now > 120 * MINUTE))
    const target = pick(free, random)
    if (target) return [{ type: 'order/open', orderId: newId(), tableId: target.table.id, covers: 1 + Math.floor(random() * target.table.seats), simulated: true }]
  }
  return []
}

function restock(state: VenueState): Command[] {
  const low = state.service.products.find((product) => product.stock <= product.minimumStock)
  return low ? [{ type: 'catalog/adjustStock', productId: low.id, delta: low.minimumStock * 3 - low.stock }] : []
}

const GUESTS = ['Marta Iglesias', 'Pablo Serrano', 'Lucía Navarro', 'Diego Castro', 'Elena Vidal', 'Sergio Molina', 'Nuria Herrera', 'Iván Romero', 'Paula Cano', 'Raúl Ortiz']

export function planSimulation({ state, now, random, kitchenStaffed, newId }: SimulationInput): SimulatedCommand[] {
  const planned: SimulatedCommand[] = []
  const asWaiter = (commands: Command[]) => commands.map((command) => ({ command, actor: simulatedWaiter }))
  if (!kitchenStaffed) planned.push(...kitchenSteps(state, now).slice(0, 2))
  const driven = state.service.orders.filter((order) => order.status !== 'closed' && (order.simulated
    || now - lastActivity(order, state.service.kitchenTickets.filter((ticket) => ticket.orderId === order.id)) > ADOPT_IDLE_MINUTES * MINUTE))
  for (const order of driven) {
    if (planned.length >= MAX_COMMANDS_PER_TICK) break
    planned.push(...asWaiter(waiterStep(state, order, now, random, newId)))
  }
  if (planned.length < MAX_COMMANDS_PER_TICK) planned.push(...asWaiter(floorSteps(state, now, random, newId)))
  if (!planned.length) planned.push(...asWaiter(restock(state)))
  return planned
}
