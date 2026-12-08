import type { FloorSpace, FloorTable, TableShape } from '../types/floorPlan.ts'
import type { Course, PaymentMethod } from '../types/service.ts'
import { VENUE_STATE_VERSION, type VenueState } from '../types/venue.ts'
import { demoProducts } from './catalog.ts'
import type { Actor, Command } from './commands.ts'
import { orderRemaining } from './money.ts'
import { applyCommand } from './reducer.ts'

const table = (id: string, name: string, shape: TableShape, x: number, y: number, width: number, height: number, seats: number): FloorTable =>
  ({ entityType: 'table', id, name, shape, status: 'free', x, y, width, height, rotation: 0, seats })

export const demoSpaces = (): FloorSpace[] => [
  {
    id: 'space-main', name: 'Salón', roomWidth: 672, roomHeight: 456, outlineMode: 'rectangle', outline: [],
    tables: [
      table('table-1', 'Mesa 01', 'round', 96, 128, 92, 92, 4),
      table('table-2', 'Mesa 02', 'square', 246, 124, 96, 96, 4),
      table('table-3', 'Mesa 03', 'rectangle', 398, 128, 144, 88, 6),
      table('table-4', 'Mesa 04', 'round', 110, 300, 104, 104, 5),
      table('table-5', 'Mesa 05', 'rectangle', 290, 310, 160, 92, 8),
      table('table-6', 'Mesa 06', 'square', 500, 316, 80, 80, 2),
      table('table-7', 'Mesa 07', 'square', 576, 140, 80, 80, 2),
    ],
    fixtures: [
      { entityType: 'fixture', id: 'fixture-bar', name: 'Barra', kind: 'bar', x: 452, y: 34, width: 190, height: 44, rotation: 0 },
      { entityType: 'fixture', id: 'fixture-door', name: 'Entrada', kind: 'door', x: 40, y: 228, width: 72, height: 12, rotation: 90 },
      { entityType: 'fixture', id: 'fixture-column', name: 'Columna', kind: 'column', x: 220, y: 240, width: 36, height: 36, rotation: 0 },
    ],
    tableGroups: [],
  },
  {
    id: 'space-terrace', name: 'Terraza', roomWidth: 480, roomHeight: 336, outlineMode: 'rectangle', outline: [],
    tables: [
      table('table-t1', 'T1', 'round', 60, 70, 84, 84, 4),
      table('table-t2', 'T2', 'round', 200, 70, 84, 84, 4),
      table('table-t3', 'T3', 'round', 340, 70, 84, 84, 4),
      table('table-t4', 'T4', 'rectangle', 90, 210, 144, 86, 6),
      table('table-t5', 'T5', 'square', 320, 214, 80, 80, 2),
    ],
    fixtures: [{ entityType: 'fixture', id: 'fixture-terrace-door', name: 'Acceso', kind: 'door', x: 200, y: 6, width: 78, height: 12, rotation: 0 }],
    tableGroups: [],
  },
]

export const localDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export const emptyVenue = (now: Date): VenueState => ({
  version: VENUE_STATE_VERSION,
  seededOn: localDate(now),
  service: { products: demoProducts.map((product) => ({ ...product })), orders: [], kitchenTickets: [], reservations: [], closings: [] },
  floor: { spaces: demoSpaces() },
})

const waiter: Actor = { id: 'seed-waiter', name: 'Álvaro Ruiz', role: 'waiter' }
const kitchen: Actor = { id: 'seed-kitchen', name: 'Lucía Torres', role: 'kitchen' }

type Item = [productId: string, quantity: number, course?: Course]

interface ScriptedOrder {
  key: string
  tableId: string
  covers: number
  openedAgo: number
  items: Item[]
  /** Minutes ago each kitchen step happened, per round; omitted steps have not happened yet. */
  served?: boolean
  pay?: { ago: number; method: PaymentMethod }
  simulated?: boolean
}

/**
 * Builds a believable mid-service state by replaying real commands through the reducer, so
 * demo data obeys exactly the same rules as anything a visitor does.
 */
export function createDemoState(now: Date): VenueState {
  let state = emptyVenue(now)
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()
  const run = (command: Command, minutesAgo: number, actor: Actor = waiter) => { state = applyCommand(state, command, { at: at(minutesAgo), actor }) }
  const tickets = (orderId: string) => state.service.kitchenTickets.filter((ticket) => ticket.orderId === orderId)
  const advanceAll = (orderId: string, filter: (ticket: VenueState['service']['kitchenTickets'][number]) => boolean, status: 'preparing' | 'ready' | 'served', minutesAgo: number) => {
    for (const ticket of tickets(orderId).filter(filter)) run({ type: 'ticket/advance', ticketId: ticket.id, status }, minutesAgo, status === 'served' ? waiter : kitchen)
  }

  const order = ({ key, tableId, covers, openedAgo, items, served, pay, simulated }: ScriptedOrder) => {
    const orderId = `seed-${key}`
    run({ type: 'order/open', orderId, tableId, covers, ...(simulated ? { simulated } : {}) }, openedAgo)
    items.forEach(([productId, quantity, course], index) => {
      const lineId = `${orderId}-l${index}`
      run({ type: 'order/addProduct', orderId, tableId, covers, productId, lineId, quantity }, openedAgo - 1)
      if (course) run({ type: 'order/setLineCourse', orderId, lineId, course }, openedAgo - 1)
    })
    run({ type: 'order/send', orderId }, openedAgo - 2)
    if (served) {
      // Walk every course through the pass, firing held ones as the previous course is served.
      for (let step = 0; step < 4 && tickets(orderId).some((ticket) => ticket.status !== 'served'); step += 1) {
        const offset = openedAgo - 4 - step * 14
        advanceAll(orderId, (ticket) => ticket.status === 'sent', 'preparing', offset)
        advanceAll(orderId, (ticket) => ticket.status === 'preparing', 'ready', offset - 6)
        advanceAll(orderId, (ticket) => ticket.status === 'ready', 'served', offset - 8)
        const held = tickets(orderId).find((ticket) => ticket.status === 'held')
        if (held) run({ type: 'order/fireCourse', orderId, course: held.course }, offset - 9)
      }
    }
    if (pay) {
      const current = state.service.orders.find((item) => item.id === orderId)
      if (current) run({ type: 'order/payAmount', orderId, paymentId: `${orderId}-p`, method: pay.method, amount: orderRemaining(current, state.service.products), ...(pay.method === 'card' ? { authCode: '0' + key.length + '4817' } : {}) }, pay.ago)
    }
    return orderId
  }

  // Earlier today: closed bills that feed the cash report and the hourly chart.
  order({ key: 'c1', tableId: 'table-1', covers: 2, openedAgo: 330, items: [['drink-wine', 2], ['starter-salad', 1], ['main-cod', 2], ['dessert-coffee', 2]], served: true, pay: { ago: 270, method: 'card' } })
  order({ key: 'c2', tableId: 'table-5', covers: 6, openedAgo: 300, items: [['drink-beer', 6], ['starter-ham', 1], ['starter-croquette', 6], ['menu-daily', 6]], served: true, pay: { ago: 225, method: 'card' } })
  order({ key: 'c3', tableId: 'table-t1', covers: 3, openedAgo: 250, items: [['drink-vermouth', 3], ['starter-bravas', 1], ['main-burger', 3]], served: true, pay: { ago: 200, method: 'cash' } })
  const c4 = order({ key: 'c4', tableId: 'table-2', covers: 4, openedAgo: 210, items: [['drink-beer', 4], ['starter-croquette', 4], ['main-rice', 2], ['main-burger', 2], ['dessert-cheesecake', 2]], served: true })
  run({ type: 'order/adjust', orderId: c4, lineId: `${c4}-l3`, adjustmentId: `${c4}-a1`, adjustment: 'void', quantity: 1, reason: 'Pasada de punto, se repite' }, 150)
  run({ type: 'order/adjust', orderId: c4, lineId: `${c4}-l4`, adjustmentId: `${c4}-a2`, adjustment: 'complimentary', quantity: 1, reason: 'Cumpleaños' }, 150)
  run({ type: 'order/payAmount', orderId: c4, paymentId: `${c4}-p1`, method: 'card', amount: 30, authCode: '552190' }, 146)
  const c4Order = state.service.orders.find((item) => item.id === c4)
  if (c4Order) run({ type: 'order/payAmount', orderId: c4, paymentId: `${c4}-p2`, method: 'cash', amount: orderRemaining(c4Order, state.service.products) }, 145)
  order({ key: 'c5', tableId: 'table-7', covers: 2, openedAgo: 150, items: [['drink-water', 2], ['menu-tasting', 2], ['dessert-coffee', 2]], served: true, pay: { ago: 95, method: 'card' } })
  order({ key: 'c6', tableId: 'table-t4', covers: 5, openedAgo: 120, items: [['drink-beer', 5], ['starter-bravas', 2], ['main-burger', 3], ['menu-kids', 2]], served: true, pay: { ago: 64, method: 'split' } })

  // Now: tables at different moments of their meal.
  order({ key: 'o1', tableId: 'table-1', covers: 4, openedAgo: 48, items: [['drink-beer', 3], ['drink-water', 1], ['starter-croquette', 4], ['main-cod', 2], ['main-rice', 2]], simulated: true })
  const o1 = 'seed-o1'
  advanceAll(o1, (ticket) => ticket.status === 'sent', 'preparing', 44)
  advanceAll(o1, (ticket) => ticket.status === 'preparing', 'ready', 36)
  advanceAll(o1, (ticket) => ticket.status === 'ready', 'served', 33)
  run({ type: 'order/fireCourse', orderId: o1, course: 2 }, 14)
  advanceAll(o1, (ticket) => ticket.status === 'sent', 'preparing', 11)

  const o2 = order({ key: 'o2', tableId: 'table-2', covers: 2, openedAgo: 9, items: [['drink-vermouth', 2], ['starter-bravas', 1], ['main-burger', 2]] })
  advanceAll(o2, (ticket) => ticket.station === 'bar', 'preparing', 5)

  order({ key: 'o3', tableId: 'table-5', covers: 7, openedAgo: 26, items: [['drink-beer', 5], ['drink-wine', 2], ['starter-ham', 1], ['starter-salad', 2], ['menu-daily', 4], ['main-burger', 3]], simulated: true })
  advanceAll('seed-o3', (ticket) => ticket.status === 'sent', 'preparing', 22)
  advanceAll('seed-o3', (ticket) => ticket.status === 'preparing', 'ready', 2)
  advanceAll('seed-o3', (ticket) => ticket.station === 'bar' && ticket.status === 'ready', 'served', 1)

  order({ key: 'o4', tableId: 'table-t2', covers: 3, openedAgo: 14, items: [['drink-beer', 2], ['drink-water', 1], ['starter-croquette', 6]], simulated: true })
  advanceAll('seed-o4', (ticket) => ticket.station === 'bar', 'preparing', 12)
  advanceAll('seed-o4', (ticket) => ticket.station === 'bar', 'ready', 11)
  advanceAll('seed-o4', (ticket) => ticket.station === 'bar', 'served', 10)
  advanceAll('seed-o4', (ticket) => ticket.station === 'kitchen', 'preparing', 6)

  // Mesa 03: a reservation that arrived, ate and is on coffee.
  run({ type: 'reservation/add', reservationId: 'seed-r0', guestName: 'Familia Ortega', phone: '611 402 977', partySize: 6, time: at(75), tableId: 'table-3', notes: 'Una persona celíaca.' }, 600)
  run({ type: 'reservation/seat', reservationId: 'seed-r0', orderId: 'seed-o5', simulated: true }, 72)
  const o5Items: Item[] = [['drink-wine', 4], ['drink-water', 2], ['starter-ham', 1], ['main-rice', 3], ['main-cod', 3], ['dessert-cheesecake', 3], ['dessert-coffee', 4]]
  o5Items.forEach(([productId, quantity], index) => run({ type: 'order/addProduct', orderId: 'seed-o5', tableId: 'table-3', covers: 6, productId, lineId: `seed-o5-l${index}`, quantity }, 70))
  run({ type: 'order/send', orderId: 'seed-o5' }, 69)
  for (const [ago, fire] of [[60, 2], [30, 3]] as const) {
    advanceAll('seed-o5', (ticket) => ticket.status === 'sent', 'preparing', ago + 6)
    advanceAll('seed-o5', (ticket) => ticket.status === 'preparing', 'ready', ago + 2)
    advanceAll('seed-o5', (ticket) => ticket.status === 'ready', 'served', ago)
    run({ type: 'order/fireCourse', orderId: 'seed-o5', course: fire }, ago - 1)
  }
  advanceAll('seed-o5', (ticket) => ticket.status === 'sent', 'preparing', 20)
  advanceAll('seed-o5', (ticket) => ticket.status === 'preparing', 'ready', 4)

  // Bookings still to come.
  const quarter = (minutesAhead: number) => {
    const time = new Date(now.getTime() + minutesAhead * 60_000)
    time.setMinutes(Math.round(time.getMinutes() / 15) * 15, 0, 0)
    return time.toISOString()
  }
  run({ type: 'reservation/add', reservationId: 'seed-r1', guestName: 'Laura Gómez', phone: '612 340 821', partySize: 2, time: quarter(40), tableId: 'table-6', notes: '' }, 900)
  run({ type: 'reservation/add', reservationId: 'seed-r2', guestName: 'Carlos Martín', phone: '633 208 117', partySize: 5, time: quarter(80), tableId: 'table-4', notes: 'Cumpleaños: traen tarta.' }, 800)
  run({ type: 'reservation/add', reservationId: 'seed-r3', guestName: 'Ana Ruiz', phone: '654 910 332', partySize: 4, time: quarter(110), notes: 'Prefiere terraza.' }, 700)
  run({ type: 'reservation/add', reservationId: 'seed-r4', guestName: 'Jorge Peña', phone: '699 120 554', partySize: 2, time: quarter(150), notes: '' }, 650)
  return state
}
