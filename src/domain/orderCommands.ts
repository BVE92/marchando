import type { Course, KitchenTicket, OrderLine, Station } from '../types/service.ts'
import type { VenueState } from '../types/venue.ts'
import type { CommandContext, CommandOf } from './commands.ts'
import { ensure } from './errors.ts'
import { adjustedLineQuantity, openLineQuantity, orderGross, paidAmount, paidLineQuantity, pendingOrderLines, sentLineQuantity, CENT } from './money.ts'
import {
  closeIfSettled, closeOrder, findOpenOrder, isLiveTicket, lineCourse, newOrder, openOrderForTable, refreshOrderStatus, replaceOrder, tableExists, ticketsOf,
} from './orders.ts'

export function openOrder(state: VenueState, command: CommandOf<'order/open'>, ctx: CommandContext): VenueState {
  ensure(tableExists(state, command.tableId), 'Esa mesa ya no existe en el plano')
  ensure(!openOrderForTable(state.service.orders, command.tableId), 'La mesa ya tiene una cuenta abierta')
  ensure(!state.service.orders.some((order) => order.id === command.orderId), 'Identificador de cuenta repetido')
  const order = newOrder(command.orderId, command.tableId, command.covers, ctx.at, command.simulated)
  return { ...state, service: { ...state.service, orders: [...state.service.orders, order] } }
}

export function addProduct(state: VenueState, command: CommandOf<'order/addProduct'>, ctx: CommandContext): VenueState {
  const product = state.service.products.find((item) => item.id === command.productId)
  ensure(product, 'Producto desconocido')
  ensure(product.available && product.stock > 0, `${product.name} está agotado`)
  let next = state
  let order = openOrderForTable(state.service.orders, command.tableId)
  if (!order) {
    next = openOrder(state, { type: 'order/open', orderId: command.orderId, tableId: command.tableId, covers: command.covers }, ctx)
    order = findOpenOrder(next, command.orderId)
  }
  const units = command.quantity ?? 1
  const existing = order.lines.find((line) => line.id === command.lineId)
  if (existing) {
    ensure(existing.productId === command.productId, 'La línea pertenece a otro producto')
    return replaceOrder(next, { ...order, status: 'draft', lines: order.lines.map((line) => line.id === existing.id ? { ...line, quantity: line.quantity + units } : line) })
  }
  const line: OrderLine = { id: command.lineId, productId: command.productId, quantity: units, modifiers: [] }
  return replaceOrder(next, { ...order, status: 'draft', lines: [...order.lines, line] })
}

/** Lines already sent, paid, served or adjusted cannot drop below what has happened to them. */
export function setLineQuantity(state: VenueState, command: CommandOf<'order/setLineQuantity'>): VenueState {
  const order = findOpenOrder(state, command.orderId)
  const line = order.lines.find((item) => item.id === command.lineId)
  ensure(line, 'La línea ya no existe')
  const sent = sentLineQuantity(order.id, line.id, state.service.kitchenTickets)
  const floor = Math.max(sent + (line.fulfilledQuantity ?? 0), paidLineQuantity(order, line.id) + adjustedLineQuantity(order, line.id))
  const quantity = Math.max(floor, command.quantity)
  const lines = quantity <= 0 ? order.lines.filter((item) => item.id !== line.id) : order.lines.map((item) => item.id === line.id ? { ...item, quantity } : item)
  return refreshOrderStatus(replaceOrder(state, { ...order, lines }), order.id)
}

const editableLine = (state: VenueState, orderId: string, lineId: string) => {
  const order = findOpenOrder(state, orderId)
  const line = order.lines.find((item) => item.id === lineId)
  ensure(line, 'La línea ya no existe')
  ensure(sentLineQuantity(order.id, line.id, state.service.kitchenTickets) === 0 && !line.fulfilledQuantity, 'Lo que ya está en cocina no se puede modificar')
  return { order, line }
}

const updateLine = (state: VenueState, orderId: string, lineId: string, patch: Partial<OrderLine>): VenueState => {
  const { order } = editableLine(state, orderId, lineId)
  return replaceOrder(state, { ...order, lines: order.lines.map((line) => line.id === lineId ? { ...line, ...patch } : line) })
}

export function toggleModifier(state: VenueState, command: CommandOf<'order/toggleModifier'>): VenueState {
  const { line } = editableLine(state, command.orderId, command.lineId)
  const product = state.service.products.find((item) => item.id === line.productId)
  // The price always comes from the catalogue, never from the client.
  const modifier = product?.modifiers?.find((item) => item.name === command.modifierName)
  ensure(modifier, 'Ese extra no existe para este producto')
  const active = line.modifiers.some((item) => item.name === modifier.name)
  return updateLine(state, command.orderId, command.lineId, { modifiers: active ? line.modifiers.filter((item) => item.name !== modifier.name) : [...line.modifiers, modifier] })
}

export const setLineNote = (state: VenueState, command: CommandOf<'order/setLineNote'>): VenueState =>
  updateLine(state, command.orderId, command.lineId, { note: command.note.trim() ? command.note : undefined })

export function setLineCourse(state: VenueState, command: CommandOf<'order/setLineCourse'>): VenueState {
  const { line } = editableLine(state, command.orderId, command.lineId)
  ensure(lineCourse(line, state.service.products) !== 0, 'Las bebidas salen siempre al momento')
  ensure(command.course !== 0, 'Elige primeros, segundos o postres')
  return updateLine(state, command.orderId, command.lineId, { course: command.course })
}

export function setOrderField(state: VenueState, orderId: string, patch: { notes?: string; covers?: number; discount?: number }): VenueState {
  const order = findOpenOrder(state, orderId)
  if (patch.discount !== undefined) ensure(!order.payments.length, 'El descuento queda bloqueado tras el primer cobro')
  return replaceOrder(state, { ...order, ...patch })
}

const stationFor = (state: VenueState, productId: string): Station =>
  state.service.products.find((product) => product.id === productId)?.category === 'drinks' ? 'bar' : 'kitchen'

/**
 * Sends everything pending as one round, split by station and course. Drinks and the first
 * course still to come go straight to the pass; later courses wait as `held` until the waiter
 * fires them ("marchar segundos"), unless that course is already being cooked.
 */
export function sendOrder(state: VenueState, command: CommandOf<'order/send'>, ctx: CommandContext): VenueState {
  const order = findOpenOrder(state, command.orderId)
  const pending = pendingOrderLines(order, state.service.kitchenTickets)
  ensure(pending.length, 'No hay nada nuevo que marchar')
  const existing = ticketsOf(state, order.id)
  const round = Math.max(0, ...existing.map((ticket) => ticket.round)) + 1
  const groups = new Map<string, { station: Station; course: Course; lines: OrderLine[] }>()
  for (const line of pending) {
    const station = stationFor(state, line.productId)
    const course = lineCourse(line, state.service.products)
    const key = `${station}:${course}`
    const group = groups.get(key) ?? { station, course, lines: [] }
    groups.set(key, { ...group, lines: [...group.lines, line] })
  }
  const foodCourses = [...groups.values()].filter((group) => group.station === 'kitchen').map((group) => group.course)
  const lowestNew = Math.min(...foodCourses)
  const unservedEarlier = (course: Course) => existing.some((ticket) => ticket.station === 'kitchen' && ticket.course < course && isLiveTicket(ticket))
  const alreadyFired = (course: Course) => existing.some((ticket) => ticket.station === 'kitchen' && ticket.course === course && ticket.status !== 'held')
  const fires = (station: Station, course: Course) => station === 'bar' || alreadyFired(course) || (course <= lowestNew && !unservedEarlier(course))
  const tickets: KitchenTicket[] = [...groups.values()].map(({ station, course, lines }) => {
    const fired = fires(station, course)
    return {
      id: `${order.id}:${round}:${station}:${course}`, orderId: order.id, tableId: order.tableId, round, station, course,
      createdAt: ctx.at, updatedAt: ctx.at, ...(fired ? { firedAt: ctx.at } : {}), status: fired ? 'sent' : 'held', lines, notes: order.notes,
    }
  })
  const next: VenueState = {
    ...state,
    service: {
      ...state.service,
      kitchenTickets: [...state.service.kitchenTickets, ...tickets],
      orders: state.service.orders.map((item) => item.id === order.id ? { ...item, notes: '' } : item),
    },
  }
  return refreshOrderStatus(next, order.id)
}

export function fireCourse(state: VenueState, command: CommandOf<'order/fireCourse'>, ctx: CommandContext): VenueState {
  const order = findOpenOrder(state, command.orderId)
  const held = ticketsOf(state, order.id).filter((ticket) => ticket.status === 'held' && ticket.course === command.course)
  ensure(held.length, 'No hay nada en espera para ese tiempo')
  const ids = new Set(held.map((ticket) => ticket.id))
  const next: VenueState = {
    ...state,
    service: {
      ...state.service,
      kitchenTickets: state.service.kitchenTickets.map((ticket) => ids.has(ticket.id) ? { ...ticket, status: 'sent', firedAt: ctx.at, updatedAt: ctx.at } : ticket),
    },
  }
  return refreshOrderStatus(next, order.id)
}

export function advanceTicket(state: VenueState, command: CommandOf<'ticket/advance'>, ctx: CommandContext): VenueState {
  const ticket = state.service.kitchenTickets.find((item) => item.id === command.ticketId)
  ensure(ticket, 'La comanda ya no existe')
  ensure(ticket.status !== 'held', 'Esta comanda está en espera: se marcha desde sala')
  ensure(ticket.status !== command.status, 'La comanda ya estaba en ese estado')
  const next: VenueState = {
    ...state,
    service: {
      ...state.service,
      kitchenTickets: state.service.kitchenTickets.map((item) => item.id === ticket.id ? { ...item, status: command.status, updatedAt: ctx.at } : item),
    },
  }
  return closeIfSettled(refreshOrderStatus(next, ticket.orderId), ticket.orderId, ctx.at)
}

/**
 * Voids or comps units. Voiding units that are still held also removes them from the held
 * ticket, so the kitchen never cooks something the table no longer wants.
 */
export function adjustLine(state: VenueState, command: CommandOf<'order/adjust'>, ctx: CommandContext): VenueState {
  const order = findOpenOrder(state, command.orderId)
  const line = order.lines.find((item) => item.id === command.lineId)
  ensure(line, 'La línea ya no existe')
  const available = openLineQuantity(order, line.id)
  ensure(available > 0, 'No quedan unidades que ajustar')
  const quantity = Math.min(available, command.quantity)
  const adjustment = { id: command.adjustmentId, lineId: line.id, type: command.adjustment, quantity, reason: command.reason.trim(), createdAt: ctx.at }
  let tickets = state.service.kitchenTickets
  if (command.adjustment === 'void') {
    let toRemove = quantity
    tickets = tickets.map((ticket) => {
      if (ticket.orderId !== order.id || ticket.status !== 'held' || toRemove <= 0) return ticket
      const lines = ticket.lines.map((item) => {
        if (item.id !== line.id || toRemove <= 0) return item
        const removed = Math.min(item.quantity, toRemove)
        toRemove -= removed
        return { ...item, quantity: item.quantity - removed }
      }).filter((item) => item.quantity > 0)
      return { ...ticket, lines }
    }).filter((ticket) => ticket.lines.length > 0)
  }
  const next: VenueState = {
    ...state,
    service: {
      ...state.service,
      kitchenTickets: tickets,
      orders: state.service.orders.map((item) => item.id === order.id ? { ...order, adjustments: [...order.adjustments, adjustment] } : item),
    },
  }
  return closeIfSettled(refreshOrderStatus(next, order.id), order.id, ctx.at)
}

export function transferItems(state: VenueState, command: CommandOf<'order/transferItems'>, ctx: CommandContext): VenueState {
  const source = findOpenOrder(state, command.orderId)
  ensure(source.tableId !== command.targetTableId, 'Elige otra mesa de destino')
  ensure(tableExists(state, command.targetTableId), 'Esa mesa ya no existe en el plano')
  const accepted = command.items.map((item) => {
    const line = source.lines.find((entry) => entry.id === item.lineId)
    return { line, quantity: line ? Math.min(openLineQuantity(source, line.id), item.quantity) : 0 }
  }).filter((item): item is { line: OrderLine; quantity: number } => !!item.line && item.quantity > 0)
  ensure(accepted.length, 'No hay artículos pendientes que mover')
  let next = state
  let target = openOrderForTable(next.service.orders, command.targetTableId)
  if (!target) {
    next = openOrder(next, { type: 'order/open', orderId: command.targetOrderId, tableId: command.targetTableId, covers: source.covers }, ctx)
    target = { ...findOpenOrder(next, command.targetOrderId), discount: source.discount }
  }
  const moved: OrderLine[] = accepted.map(({ line, quantity }, index) => ({ ...line, id: `${command.moveId}-${index}`, quantity, fulfilledQuantity: quantity }))
  const nextSource = {
    ...source,
    lines: source.lines.map((line) => {
      const taken = accepted.find((item) => item.line.id === line.id)?.quantity ?? 0
      return taken ? { ...line, quantity: line.quantity - taken } : line
    }).filter((line) => line.quantity > 0),
  }
  const nextTarget = { ...target, lines: [...target.lines, ...moved] }
  next = replaceOrder(replaceOrder(next, nextSource), nextTarget)
  next = refreshOrderStatus(refreshOrderStatus(next, nextSource.id), nextTarget.id)
  return releaseIfEmpty(next, nextSource.id, ctx.at)
}

/** Combines two open bills, keeping the discount each one already had. */
export function mergeOrders(state: VenueState, command: CommandOf<'order/merge'>, ctx: CommandContext): VenueState {
  const source = findOpenOrder(state, command.orderId)
  const target = findOpenOrder(state, command.targetOrderId)
  ensure(source.id !== target.id, 'Elige otra cuenta')
  const { products } = state.service
  const lines = [...target.lines, ...source.lines]
  const adjustments = [...target.adjustments, ...source.adjustments]
  const combined = { ...target, lines, adjustments, discount: 0 }
  const raw = orderGross(combined, products)
  const discount = raw > 0 ? Math.max(0, Math.min(100, (1 - (orderGross(target, products) + orderGross(source, products)) / raw) * 100)) : 0
  const nextTarget = { ...combined, covers: target.covers + source.covers, payments: [...target.payments, ...source.payments], notes: [target.notes, source.notes].filter(Boolean).join(' · '), discount }
  const nextSource = { ...source, status: 'closed' as const, closedAt: ctx.at, payments: [], mergedIntoOrderId: target.id }
  const next: VenueState = {
    ...state,
    service: {
      ...state.service,
      orders: state.service.orders.map((order) => order.id === target.id ? nextTarget : order.id === source.id ? nextSource : order),
      kitchenTickets: state.service.kitchenTickets.map((ticket) => ticket.orderId === source.id && isLiveTicket(ticket) ? { ...ticket, orderId: target.id, tableId: target.tableId } : ticket),
    },
  }
  return refreshOrderStatus(next, target.id)
}

export function moveOrder(state: VenueState, command: CommandOf<'order/move'>): VenueState {
  const order = findOpenOrder(state, command.orderId)
  ensure(tableExists(state, command.tableId), 'Esa mesa ya no existe en el plano')
  ensure(!openOrderForTable(state.service.orders, command.tableId), 'La mesa de destino ya tiene cuenta')
  return {
    ...state,
    service: {
      ...state.service,
      orders: state.service.orders.map((item) => item.id === order.id ? { ...item, tableId: command.tableId } : item),
      kitchenTickets: state.service.kitchenTickets.map((ticket) => ticket.orderId === order.id && isLiveTicket(ticket) ? { ...ticket, tableId: command.tableId } : ticket),
    },
  }
}

/** Frees a table opened by mistake: only when nothing is owed, paid or cooking. */
export function releaseOrder(state: VenueState, command: CommandOf<'order/release'>, ctx: CommandContext): VenueState {
  const order = findOpenOrder(state, command.orderId)
  ensure(paidAmount(order) <= CENT, 'La cuenta tiene cobros: termina de cobrarla')
  ensure(orderGross(order, state.service.products) <= CENT, 'La cuenta tiene consumo pendiente de cobro')
  ensure(!ticketsOf(state, order.id).some(isLiveTicket), 'Hay comandas en marcha para esta mesa')
  return closeOrder(state, order, ctx.at)
}

const releaseIfEmpty = (state: VenueState, orderId: string, at: string): VenueState => {
  const order = state.service.orders.find((item) => item.id === orderId)
  if (!order || order.status === 'closed' || order.lines.length || order.payments.length) return state
  return closeOrder(state, order, at)
}
