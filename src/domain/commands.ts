import { z } from 'zod'

/**
 * Every change to the venue is one of these commands. The client applies it optimistically,
 * the server validates the shape here, applies it with the same reducer inside a transaction
 * and broadcasts it, so every screen converges on the same state without sending snapshots.
 */

const id = z.string().min(1).max(80)
const text = (max: number) => z.string().max(max)
const quantity = z.number().int().min(0).max(999)
const course = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
const items = z.array(z.object({ lineId: id, quantity: quantity })).min(1).max(100)

const point = z.object({ x: z.number().finite(), y: z.number().finite() })
const placed = { id, name: text(60), x: z.number().finite(), y: z.number().finite(), width: z.number().positive().max(2000), height: z.number().positive().max(2000), rotation: z.number().finite() }
const floorTable = z.object({
  ...placed,
  entityType: z.literal('table'),
  shape: z.enum(['round', 'oval', 'square', 'rectangle']),
  status: z.enum(['free', 'occupied', 'reserved']),
  seats: z.number().int().min(1).max(40),
})
const floorFixture = z.object({ ...placed, entityType: z.literal('fixture'), kind: z.enum(['wall', 'door', 'window', 'column', 'bar', 'restricted']) })
const floorSpace = z.object({
  id,
  name: text(60),
  roomWidth: z.number().positive().max(4000),
  roomHeight: z.number().positive().max(4000),
  outlineMode: z.enum(['rectangle', 'custom']),
  outline: z.array(point).max(64),
  tables: z.array(floorTable).max(120),
  fixtures: z.array(floorFixture).max(200),
  tableGroups: z.array(z.object({ id, tableIds: z.array(id).max(20) })).max(60),
})

export const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('order/open'), orderId: id, tableId: id, covers: z.number().int().min(1).max(40), simulated: z.boolean().optional() }),
  z.object({ type: z.literal('order/addProduct'), orderId: id, tableId: id, covers: z.number().int().min(1).max(40), productId: id, lineId: id, quantity: z.number().int().min(1).max(20).optional() }),
  z.object({ type: z.literal('order/setLineQuantity'), orderId: id, lineId: id, quantity }),
  z.object({ type: z.literal('order/toggleModifier'), orderId: id, lineId: id, modifierName: text(60) }),
  z.object({ type: z.literal('order/setLineNote'), orderId: id, lineId: id, note: text(160) }),
  z.object({ type: z.literal('order/setLineCourse'), orderId: id, lineId: id, course }),
  z.object({ type: z.literal('order/setNotes'), orderId: id, notes: text(400) }),
  z.object({ type: z.literal('order/setCovers'), orderId: id, covers: z.number().int().min(1).max(40) }),
  z.object({ type: z.literal('order/setDiscount'), orderId: id, discount: z.number().min(0).max(100) }),
  z.object({ type: z.literal('order/send'), orderId: id }),
  z.object({ type: z.literal('order/fireCourse'), orderId: id, course }),
  z.object({ type: z.literal('order/adjust'), orderId: id, lineId: id, adjustmentId: id, adjustment: z.enum(['void', 'complimentary']), quantity: z.number().int().min(1).max(999), reason: text(160).min(1) }),
  z.object({ type: z.literal('order/payAmount'), orderId: id, paymentId: id, method: z.enum(['card', 'cash', 'split']), amount: z.number().positive().max(100_000), authCode: text(12).optional() }),
  z.object({ type: z.literal('order/payItems'), orderId: id, paymentId: id, method: z.enum(['card', 'cash', 'split']), items, authCode: text(12).optional() }),
  z.object({ type: z.literal('order/transferItems'), orderId: id, moveId: id, targetTableId: id, targetOrderId: id, items }),
  z.object({ type: z.literal('order/merge'), orderId: id, targetOrderId: id }),
  z.object({ type: z.literal('order/move'), orderId: id, tableId: id }),
  z.object({ type: z.literal('order/release'), orderId: id }),
  z.object({ type: z.literal('ticket/advance'), ticketId: id, status: z.enum(['sent', 'preparing', 'ready', 'served']) }),
  z.object({ type: z.literal('catalog/adjustStock'), productId: id, delta: z.number().int().min(-999).max(999) }),
  z.object({ type: z.literal('catalog/toggleAvailability'), productId: id }),
  z.object({
    type: z.literal('reservation/add'), reservationId: id, guestName: text(80).min(1), phone: text(30),
    partySize: z.number().int().min(1).max(40), time: z.iso.datetime(), tableId: id.optional(), notes: text(240),
  }),
  z.object({ type: z.literal('reservation/assign'), reservationId: id, tableId: id.optional() }),
  z.object({ type: z.literal('reservation/seat'), reservationId: id, orderId: id, simulated: z.boolean().optional() }),
  z.object({ type: z.literal('reservation/cancel'), reservationId: id }),
  z.object({ type: z.literal('cash/close'), closingId: id }),
  z.object({ type: z.literal('floor/replace'), spaces: z.array(floorSpace).min(1).max(12) }),
])

export type Command = z.infer<typeof commandSchema>
export type CommandType = Command['type']
export type CommandOf<T extends CommandType> = Extract<Command, { type: T }>

export type Role = 'manager' | 'waiter' | 'kitchen'

const kitchenCommands = new Set<CommandType>(['ticket/advance', 'catalog/adjustStock', 'catalog/toggleAvailability'])
const managerOnly = new Set<CommandType>(['cash/close', 'floor/replace'])

export const canIssue = (role: Role, type: CommandType): boolean => {
  if (role === 'manager') return true
  if (role === 'kitchen') return kitchenCommands.has(type)
  return !managerOnly.has(type)
}

export interface Actor { id: string; name: string; role: Role }

export interface CommandContext {
  /** Server-assigned timestamp; every replica uses it so the reducer stays deterministic. */
  at: string
  actor: Actor
}
