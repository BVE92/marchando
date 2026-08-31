import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { KitchenTicket, KitchenTicketStatus, OrderAdjustment, OrderStatus, PaymentItem, PaymentMethod, Product, ProductCategory, Reservation, ReservationStatus, TableOrder } from '../types/service'

const initialProducts: Product[] = [
  { id: 'drink-beer', name: 'Caña de barril', category: 'drinks', price: 2.7, taxRate: 10, stock: 48, minimumStock: 18, available: true, accent: '#d39a3d', allergens: ['Gluten'], modifiers: [{ name: 'Sin alcohol', price: 0 }, { name: 'Con limón', price: 0 }, { name: 'Jarra grande', price: 2 }] },
  { id: 'drink-wine', name: 'Copa de Ribera', category: 'drinks', price: 3.6, taxRate: 10, stock: 22, minimumStock: 8, available: true, accent: '#8b3042' },
  { id: 'drink-water', name: 'Agua mineral', category: 'drinks', price: 2.2, taxRate: 10, stock: 36, minimumStock: 12, available: true, accent: '#4b8da1' },
  { id: 'drink-vermouth', name: 'Vermut de la casa', category: 'drinks', price: 4.2, taxRate: 10, stock: 11, minimumStock: 6, available: true, accent: '#a65c31' },
  { id: 'starter-croquette', name: 'Croqueta de jamón', category: 'starters', price: 1.9, taxRate: 10, stock: 64, minimumStock: 20, available: true, accent: '#be8037', allergens: ['Gluten', 'Leche', 'Huevo'], modifiers: [{ name: 'Sin salsa', price: 0 }, { name: 'Ración de 6', price: 7.5 }] },
  { id: 'starter-bravas', name: 'Patatas bravas', category: 'starters', price: 7.9, taxRate: 10, stock: 18, minimumStock: 8, available: true, accent: '#c45b3d', allergens: ['Huevo'], modifiers: [{ name: 'Sin picante', price: 0 }, { name: 'Salsa aparte', price: 0 }, { name: 'Extra salsa', price: .8 }] },
  { id: 'starter-salad', name: 'Ensaladilla rusa', category: 'starters', price: 8.5, taxRate: 10, stock: 9, minimumStock: 5, available: true, accent: '#7c9a55' },
  { id: 'starter-ham', name: 'Tabla de ibéricos', category: 'starters', price: 18.5, taxRate: 10, stock: 7, minimumStock: 4, available: true, accent: '#91473f' },
  { id: 'main-burger', name: 'Burger La Esquina', category: 'mains', price: 13.9, taxRate: 10, stock: 12, minimumStock: 5, available: true, accent: '#9b5c35', allergens: ['Gluten', 'Leche', 'Huevo'], modifiers: [{ name: 'Poco hecha', price: 0 }, { name: 'Al punto', price: 0 }, { name: 'Muy hecha', price: 0 }, { name: 'Extra queso', price: 1.5 }, { name: 'Sin gluten', price: 1 }] },
  { id: 'main-cod', name: 'Bacalao confitado', category: 'mains', price: 17.5, taxRate: 10, stock: 6, minimumStock: 4, available: true, accent: '#4f8292', allergens: ['Pescado', 'Leche'], modifiers: [{ name: 'Sin guarnición', price: 0 }, { name: 'Verduras extra', price: 2 }] },
  { id: 'main-rice', name: 'Arroz meloso', category: 'mains', price: 15.5, taxRate: 10, stock: 8, minimumStock: 4, available: true, accent: '#b98235' },
  { id: 'menu-daily', name: 'Menú del día', category: 'menus', price: 16.9, taxRate: 10, stock: 30, minimumStock: 8, available: true, accent: '#6f1d36' },
  { id: 'menu-tasting', name: 'Menú degustación', category: 'menus', price: 32, taxRate: 10, stock: 16, minimumStock: 5, available: true, accent: '#a1753e' },
  { id: 'menu-kids', name: 'Menú infantil', category: 'menus', price: 10.5, taxRate: 10, stock: 18, minimumStock: 6, available: true, accent: '#668b78' },
  { id: 'dessert-cheesecake', name: 'Tarta de queso', category: 'desserts', price: 6.5, taxRate: 10, stock: 9, minimumStock: 5, available: true, accent: '#b68b68', allergens: ['Leche', 'Huevo', 'Gluten'], modifiers: [{ name: 'Sin coulis', price: 0 }, { name: 'Extra helado', price: 1.5 }] },
  { id: 'dessert-chocolate', name: 'Coulant de chocolate', category: 'desserts', price: 6.9, taxRate: 10, stock: 5, minimumStock: 4, available: true, accent: '#69443d' },
  { id: 'dessert-coffee', name: 'Café espresso', category: 'desserts', price: 1.8, taxRate: 10, stock: 80, minimumStock: 24, available: true, accent: '#765446' },
]

const initialOrders: TableOrder[] = [
  {
    id: 'order-table-2', tableId: 'table-2', covers: 4,
    openedAt: new Date(Date.now() - 34 * 60_000).toISOString(), status: 'sent', notes: '', discount: 0, payments: [], adjustments: [],
    lines: [
      { id: 'line-beer-1', productId: 'drink-beer', quantity: 3, modifiers: [] },
      { id: 'line-bravas-1', productId: 'starter-bravas', quantity: 1, modifiers: [{ name: 'Sin picante', price: 0 }] },
      { id: 'line-croquette-1', productId: 'starter-croquette', quantity: 4, modifiers: [] },
    ],
  },
]

const initialKitchenTickets: KitchenTicket[] = [
  { id: 'ticket-table-2-1-bar', orderId: 'order-table-2', tableId: 'table-2', round: 1, station: 'bar', createdAt: initialOrders[0].openedAt, status: 'sent', notes: '', lines: initialOrders[0].lines.filter((line) => line.productId === 'drink-beer').map((line) => ({ ...line })) },
  { id: 'ticket-table-2-1-kitchen', orderId: 'order-table-2', tableId: 'table-2', round: 1, station: 'kitchen', createdAt: initialOrders[0].openedAt, status: 'sent', notes: 'Sin picante en una ración.', lines: initialOrders[0].lines.filter((line) => line.productId !== 'drink-beer').map((line) => ({ ...line })) },
]

const todayAt = (hours: number, minutes: number) => {
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date.toISOString()
}

const initialReservations: Reservation[] = [
  { id: 'reservation-1', guestName: 'Laura Gómez', phone: '612 340 821', partySize: 6, time: todayAt(20, 30), tableId: 'table-3', notes: 'Celebración de cumpleaños.', status: 'booked' },
  { id: 'reservation-2', guestName: 'Carlos Martín', phone: '633 208 117', partySize: 4, time: todayAt(21, 0), notes: 'Prefiere una mesa tranquila.', status: 'booked' },
  { id: 'reservation-3', guestName: 'Ana Ruiz', phone: '654 910 332', partySize: 2, time: todayAt(21, 30), notes: '', status: 'booked' },
]

export const orderGross = (order: TableOrder, products: Product[]) => {
  const subtotal = order.lines.reduce((total, line) => total + lineUnitPrice(line, products) * billableLineQuantity(order, line.id), 0)
  return Math.max(0, subtotal * (1 - order.discount / 100))
}

export const paidAmount = (order: TableOrder) => order.payments.reduce((total, payment) => total + payment.amount, 0)

export const lineUnitPrice = (line: TableOrder['lines'][number], products: Product[]) => (products.find((product) => product.id === line.productId)?.price ?? 0) + line.modifiers.reduce((sum, modifier) => sum + modifier.price, 0)

export const paidLineQuantity = (order: TableOrder, lineId: string) => order.payments.reduce((total, payment) => total + (payment.items?.find((item) => item.lineId === lineId)?.quantity ?? 0), 0)

export const adjustedLineQuantity = (order: TableOrder, lineId: string, type?: OrderAdjustment['type']) => order.adjustments.filter((adjustment) => adjustment.lineId === lineId && (!type || adjustment.type === type)).reduce((total, adjustment) => total + adjustment.quantity, 0)

export const billableLineQuantity = (order: TableOrder, lineId: string) => Math.max(0, (order.lines.find((line) => line.id === lineId)?.quantity ?? 0) - adjustedLineQuantity(order, lineId))

export const pendingOrderLines = (order: TableOrder, tickets: KitchenTicket[]) => order.lines.map((line) => {
  const sent = tickets.filter((ticket) => ticket.orderId === order.id).reduce((total, ticket) => total + (ticket.lines.find((item) => item.id === line.id)?.quantity ?? 0), 0)
  const voided = adjustedLineQuantity(order, line.id, 'void')
  return { ...line, quantity: Math.max(0, line.quantity - voided - sent - (line.fulfilledQuantity ?? 0)) }
}).filter((line) => line.quantity > 0)

interface ServiceState {
  products: Product[]
  orders: TableOrder[]
  kitchenTickets: KitchenTicket[]
  reservations: Reservation[]
  openOrder: (tableId: string, covers: number) => string
  addProduct: (tableId: string, productId: string, covers: number) => string | undefined
  updateLine: (orderId: string, lineId: string, quantity: number) => void
  toggleLineModifier: (orderId: string, lineId: string, modifier: { name: string; price: number }) => void
  setLineNote: (orderId: string, lineId: string, note: string) => void
  setOrderStatus: (orderId: string, status: Exclude<OrderStatus, 'closed'>) => void
  sendOrderToKitchen: (orderId: string) => void
  setKitchenTicketStatus: (ticketId: string, status: KitchenTicketStatus) => void
  setOrderNotes: (orderId: string, notes: string) => void
  setDiscount: (orderId: string, discount: number) => void
  recordAdjustment: (orderId: string, lineId: string, type: OrderAdjustment['type'], quantity: number, reason: string) => void
  recordPayment: (orderId: string, method: PaymentMethod, amount: number) => void
  recordItemPayment: (orderId: string, method: PaymentMethod, items: PaymentItem[]) => void
  transferItems: (orderId: string, tableId: string, covers: number, items: PaymentItem[]) => string | undefined
  mergeOrders: (orderId: string, targetOrderId: string) => void
  transferOrder: (orderId: string, tableId: string) => void
  adjustStock: (productId: string, delta: number) => void
  toggleAvailability: (productId: string) => void
  addReservation: (reservation: Omit<Reservation, 'id' | 'status'>) => void
  assignReservation: (reservationId: string, tableId?: string) => void
  setReservationStatus: (reservationId: string, status: ReservationStatus) => void
}

export const useServiceStore = create<ServiceState>()(
  persist(
    (set, get) => ({
      products: initialProducts,
      orders: initialOrders,
      kitchenTickets: initialKitchenTickets,
      reservations: initialReservations,
      openOrder: (tableId, covers) => {
        const existing = get().orders.find((order) => order.tableId === tableId && order.status !== 'closed')
        if (existing) return existing.id
        const id = crypto.randomUUID()
        const order: TableOrder = { id, tableId, covers, openedAt: new Date().toISOString(), status: 'draft', lines: [], notes: '', discount: 0, payments: [], adjustments: [] }
        set({ orders: [...get().orders, order] })
        return id
      },
      addProduct: (tableId, productId, covers) => {
        const product = get().products.find((item) => item.id === productId)
        if (!product?.available || product.stock <= 0) return undefined
        const orderId = get().openOrder(tableId, covers)
        const order = get().orders.find((item) => item.id === orderId)
        if (!order) return undefined
        const pendingIds = new Set(pendingOrderLines(order, get().kitchenTickets).map((line) => line.id))
        const existing = order.lines.find((line) => line.productId === productId && !line.modifiers.length && !line.note && !adjustedLineQuantity(order, line.id) && !paidLineQuantity(order, line.id) && pendingIds.has(line.id))
        const lineId = existing?.id ?? crypto.randomUUID()
        set({ orders: get().orders.map((order) => {
          if (order.id !== orderId) return order
          return { ...order, status: 'draft', lines: existing
            ? order.lines.map((item) => item.id === lineId ? { ...item, quantity: item.quantity + 1 } : item)
            : [...order.lines, { id: lineId, productId, quantity: 1, modifiers: [] }] }
        }) })
        return lineId
      },
      updateLine: (orderId, lineId, quantity) => {
        const order = get().orders.find((item) => item.id === orderId)
        if (!order) return
        const sent = get().kitchenTickets.filter((ticket) => ticket.orderId === orderId).reduce((total, ticket) => total + (ticket.lines.find((line) => line.id === lineId)?.quantity ?? 0), 0)
        const protectedQuantity = paidLineQuantity(order, lineId) + adjustedLineQuantity(order, lineId)
        const fulfilled = order.lines.find((line) => line.id === lineId)?.fulfilledQuantity ?? 0
        const nextQuantity = Math.max(sent + fulfilled, protectedQuantity, quantity)
        set({ orders: get().orders.map((order) => order.id !== orderId ? order : {
          ...order,
          lines: nextQuantity <= 0 ? order.lines.filter((line) => line.id !== lineId) : order.lines.map((line) => line.id === lineId ? { ...line, quantity: nextQuantity } : line),
        }) })
      },
      toggleLineModifier: (orderId, lineId, modifier) => set({ orders: get().orders.map((order) => order.id === orderId ? { ...order, lines: order.lines.map((line) => line.id === lineId ? { ...line, modifiers: line.modifiers.some((item) => item.name === modifier.name) ? line.modifiers.filter((item) => item.name !== modifier.name) : [...line.modifiers, modifier] } : line) } : order) }),
      setLineNote: (orderId, lineId, note) => set({ orders: get().orders.map((order) => order.id === orderId ? { ...order, lines: order.lines.map((line) => line.id === lineId ? { ...line, note } : line) } : order) }),
      setOrderStatus: (orderId, status) => set({ orders: get().orders.map((order) => order.id === orderId ? { ...order, status } : order) }),
      sendOrderToKitchen: (orderId) => {
        const { orders, kitchenTickets, products } = get()
        const order = orders.find((item) => item.id === orderId)
        if (!order) return
        const lines = pendingOrderLines(order, kitchenTickets)
        if (!lines.length) return
        const round = Math.max(0, ...kitchenTickets.filter((ticket) => ticket.orderId === orderId).map((ticket) => ticket.round)) + 1
        const createdAt = new Date().toISOString()
        const barLines = lines.filter((line) => products.find((product) => product.id === line.productId)?.category === 'drinks')
        const kitchenLines = lines.filter((line) => products.find((product) => product.id === line.productId)?.category !== 'drinks')
        const tickets: KitchenTicket[] = [
          ...(barLines.length ? [{ id: crypto.randomUUID(), orderId, tableId: order.tableId, round, station: 'bar' as const, createdAt, status: 'sent' as const, lines: barLines, notes: order.notes }] : []),
          ...(kitchenLines.length ? [{ id: crypto.randomUUID(), orderId, tableId: order.tableId, round, station: 'kitchen' as const, createdAt, status: 'sent' as const, lines: kitchenLines, notes: order.notes }] : []),
        ]
        set({ kitchenTickets: [...kitchenTickets, ...tickets], orders: orders.map((item) => item.id === orderId ? { ...item, status: 'sent', notes: '' } : item) })
      },
      setKitchenTicketStatus: (ticketId, status) => {
        const { kitchenTickets, orders } = get()
        const nextTickets = kitchenTickets.map((ticket) => ticket.id === ticketId ? { ...ticket, status } : ticket)
        const target = nextTickets.find((ticket) => ticket.id === ticketId)
        if (!target) return
        set({
          kitchenTickets: nextTickets,
          orders: orders.map((order) => {
            if (order.id !== target.orderId) return order
            if (pendingOrderLines(order, nextTickets).length) return { ...order, status: 'draft' }
            const related = nextTickets.filter((ticket) => ticket.orderId === order.id)
            const nextStatus: Exclude<OrderStatus, 'closed'> = related.some((ticket) => ticket.status === 'preparing') ? 'preparing'
              : related.some((ticket) => ticket.status === 'sent') ? 'sent'
                : related.some((ticket) => ticket.status === 'ready') ? 'ready' : 'served'
            return { ...order, status: nextStatus }
          }),
        })
      },
      setOrderNotes: (orderId, notes) => set({ orders: get().orders.map((order) => order.id === orderId ? { ...order, notes } : order) }),
      setDiscount: (orderId, discount) => set({ orders: get().orders.map((order) => order.id === orderId && !order.payments.length ? { ...order, discount: Math.min(100, Math.max(0, discount)) } : order) }),
      recordAdjustment: (orderId, lineId, type, quantity, reason) => {
        const { orders, products, reservations } = get()
        const order = orders.find((item) => item.id === orderId)
        const line = order?.lines.find((item) => item.id === lineId)
        if (!order || !line || order.status === 'closed' || !reason.trim()) return
        const available = Math.max(0, line.quantity - paidLineQuantity(order, lineId) - adjustedLineQuantity(order, lineId))
        const accepted = Math.min(available, Math.max(0, Math.floor(quantity)))
        if (!accepted) return
        const adjustment: OrderAdjustment = { id: crypto.randomUUID(), lineId, type, quantity: accepted, reason: reason.trim(), createdAt: new Date().toISOString() }
        const nextOrder = { ...order, adjustments: [...order.adjustments, adjustment] }
        const closesOrder = orderGross(nextOrder, products) - paidAmount(nextOrder) <= .01
        set({
          orders: orders.map((item) => item.id === orderId ? { ...nextOrder, status: closesOrder ? 'closed' : nextOrder.status, closedAt: closesOrder ? new Date().toISOString() : nextOrder.closedAt } : item),
          products: closesOrder ? products.map((product) => {
            const sold = nextOrder.lines.filter((item) => item.productId === product.id).reduce((sum, item) => sum + item.quantity - adjustedLineQuantity(nextOrder, item.id, 'void'), 0)
            return sold ? { ...product, stock: Math.max(0, product.stock - sold) } : product
          }) : products,
          reservations: closesOrder ? reservations.map((reservation) => reservation.tableId === order.tableId && reservation.status === 'seated' ? { ...reservation, status: 'completed' } : reservation) : reservations,
        })
      },
      recordPayment: (orderId, method, amount) => {
        const { orders, products, reservations } = get()
        const order = orders.find((item) => item.id === orderId)
        if (!order || order.status === 'closed') return
        const remaining = Math.max(0, orderGross(order, products) - paidAmount(order))
        const accepted = Math.min(remaining, Math.max(0, amount))
        if (accepted <= 0) return
        const payment = { id: crypto.randomUUID(), method, amount: accepted, createdAt: new Date().toISOString() }
        const closesOrder = remaining - accepted <= .01
        set({
          orders: orders.map((item) => item.id === orderId ? { ...item, payments: [...item.payments, payment], status: closesOrder ? 'closed' : item.status, closedAt: closesOrder ? new Date().toISOString() : item.closedAt } : item),
          products: closesOrder ? products.map((product) => {
            const sold = order.lines.filter((line) => line.productId === product.id).reduce((sum, line) => sum + line.quantity - adjustedLineQuantity(order, line.id, 'void'), 0)
            return sold ? { ...product, stock: Math.max(0, product.stock - sold) } : product
          }) : products,
          reservations: closesOrder ? reservations.map((reservation) => reservation.tableId === order.tableId && reservation.status === 'seated' ? { ...reservation, status: 'completed' } : reservation) : reservations,
        })
      },
      recordItemPayment: (orderId, method, items) => {
        const { orders, products, reservations } = get()
        const order = orders.find((item) => item.id === orderId)
        if (!order || order.status === 'closed') return
        const validItems = items.map((selection) => {
          const line = order.lines.find((item) => item.id === selection.lineId)
          const available = line ? Math.max(0, billableLineQuantity(order, line.id) - paidLineQuantity(order, line.id)) : 0
          return { lineId: selection.lineId, quantity: Math.min(available, Math.max(0, Math.floor(selection.quantity))) }
        }).filter((selection) => selection.quantity > 0)
        const amount = validItems.reduce((total, selection) => {
          const line = order.lines.find((item) => item.id === selection.lineId)
          return total + (line ? lineUnitPrice(line, products) * selection.quantity : 0)
        }, 0) * (1 - order.discount / 100)
        const remaining = Math.max(0, orderGross(order, products) - paidAmount(order))
        if (amount <= 0 || amount > remaining + .01) return
        const closesOrder = remaining - amount <= .01
        const units = validItems.reduce((sum, item) => sum + item.quantity, 0)
        const payment = { id: crypto.randomUUID(), method, amount, createdAt: new Date().toISOString(), reference: `${units} ${units === 1 ? 'artículo' : 'artículos'}`, items: validItems }
        set({
          orders: orders.map((item) => item.id === orderId ? { ...item, payments: [...item.payments, payment], status: closesOrder ? 'closed' : item.status, closedAt: closesOrder ? new Date().toISOString() : item.closedAt } : item),
          products: closesOrder ? products.map((product) => {
            const sold = order.lines.filter((line) => line.productId === product.id).reduce((sum, line) => sum + line.quantity - adjustedLineQuantity(order, line.id, 'void'), 0)
            return sold ? { ...product, stock: Math.max(0, product.stock - sold) } : product
          }) : products,
          reservations: closesOrder ? reservations.map((reservation) => reservation.tableId === order.tableId && reservation.status === 'seated' ? { ...reservation, status: 'completed' } : reservation) : reservations,
        })
      },
      transferItems: (orderId, tableId, covers, items) => {
        const { orders } = get()
        const source = orders.find((order) => order.id === orderId)
        if (!source || source.status === 'closed' || source.tableId === tableId) return undefined
        let target = [...orders].reverse().find((order) => order.tableId === tableId && order.status !== 'closed')
        if (!target) target = { id: crypto.randomUUID(), tableId, covers, openedAt: new Date().toISOString(), status: 'served', lines: [], notes: '', discount: source.discount, payments: [], adjustments: [] }
        const accepted = items.map((selection) => {
          const line = source.lines.find((item) => item.id === selection.lineId)
          const available = line ? Math.max(0, billableLineQuantity(source, line.id) - paidLineQuantity(source, line.id)) : 0
          return { lineId: selection.lineId, quantity: Math.min(available, Math.max(0, Math.floor(selection.quantity))) }
        }).filter((selection) => selection.quantity > 0)
        if (!accepted.length) return undefined
        const movedLines = accepted.flatMap((selection) => {
          const line = source.lines.find((item) => item.id === selection.lineId)
          return line ? [{ ...line, id: crypto.randomUUID(), quantity: selection.quantity, fulfilledQuantity: selection.quantity }] : []
        })
        const nextSource = { ...source, lines: source.lines.map((line) => {
          const moved = accepted.find((item) => item.lineId === line.id)?.quantity ?? 0
          return moved ? { ...line, quantity: line.quantity - moved } : line
        }).filter((line) => line.quantity > 0) }
        const nextTarget = { ...target, lines: [...target.lines, ...movedLines] }
        set({ orders: [...orders.filter((order) => order.id !== source.id && order.id !== target.id), nextSource, nextTarget] })
        return target.id
      },
      mergeOrders: (orderId, targetOrderId) => {
        const { orders, kitchenTickets, products } = get()
        const source = orders.find((order) => order.id === orderId)
        const target = orders.find((order) => order.id === targetOrderId)
        if (!source || !target || source.id === target.id || source.status === 'closed' || target.status === 'closed') return
        const combinedLines = [...target.lines, ...source.lines]
        const combinedAdjustments = [...target.adjustments, ...source.adjustments]
        const combinedRaw = combinedLines.reduce((total, line) => total + lineUnitPrice(line, products) * Math.max(0, line.quantity - combinedAdjustments.filter((adjustment) => adjustment.lineId === line.id).reduce((sum, adjustment) => sum + adjustment.quantity, 0)), 0)
        const combinedDiscount = combinedRaw > 0 ? Math.max(0, Math.min(100, (1 - (orderGross(target, products) + orderGross(source, products)) / combinedRaw) * 100)) : 0
        const nextTarget: TableOrder = { ...target, covers: target.covers + source.covers, lines: combinedLines, payments: [...target.payments, ...source.payments], adjustments: combinedAdjustments, notes: [target.notes, source.notes].filter(Boolean).join(' · '), discount: combinedDiscount }
        const nextSource: TableOrder = { ...source, status: 'closed', closedAt: new Date().toISOString(), payments: [], mergedIntoOrderId: target.id }
        set({
          orders: orders.map((order) => order.id === target.id ? nextTarget : order.id === source.id ? nextSource : order),
          kitchenTickets: kitchenTickets.map((ticket) => ticket.orderId === source.id && ticket.status !== 'served' ? { ...ticket, orderId: target.id, tableId: target.tableId } : ticket),
        })
      },
      transferOrder: (orderId, tableId) => set({
        orders: get().orders.map((order) => order.id === orderId ? { ...order, tableId } : order),
        kitchenTickets: get().kitchenTickets.map((ticket) => ticket.orderId === orderId && ticket.status !== 'served' ? { ...ticket, tableId } : ticket),
      }),
      adjustStock: (productId, delta) => set({ products: get().products.map((product) => product.id === productId ? { ...product, stock: Math.max(0, product.stock + delta) } : product) }),
      toggleAvailability: (productId) => set({ products: get().products.map((product) => product.id === productId ? { ...product, available: !product.available } : product) }),
      addReservation: (reservation) => set({ reservations: [...get().reservations, { ...reservation, id: crypto.randomUUID(), status: 'booked' }] }),
      assignReservation: (reservationId, tableId) => set({ reservations: get().reservations.map((reservation) => reservation.id === reservationId ? { ...reservation, tableId } : reservation) }),
      setReservationStatus: (reservationId, status) => set({ reservations: get().reservations.map((reservation) => reservation.id === reservationId ? { ...reservation, status } : reservation) }),
    }),
    { name: 'marchando-service-v8', partialize: ({ products, orders, kitchenTickets, reservations }) => ({ products, orders, kitchenTickets, reservations }) },
  ),
)

export const categoryLabels: Record<ProductCategory, string> = { drinks: 'Bebidas', starters: 'Entrantes', mains: 'Comida', menus: 'Menús', desserts: 'Postres y café' }
