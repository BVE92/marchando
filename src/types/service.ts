export type ProductCategory = 'drinks' | 'starters' | 'mains' | 'menus' | 'desserts'
export type OrderStatus = 'draft' | 'sent' | 'preparing' | 'ready' | 'served' | 'closed'
export type KitchenTicketStatus = 'sent' | 'preparing' | 'ready' | 'served'
export type PaymentMethod = 'card' | 'cash' | 'split'
export type ReservationStatus = 'booked' | 'seated' | 'completed' | 'cancelled'

export interface Product {
  id: string
  name: string
  category: ProductCategory
  price: number
  taxRate: number
  stock: number
  minimumStock: number
  available: boolean
  accent: string
  allergens?: string[]
  modifiers?: Array<{ name: string; price: number }>
}

export interface OrderLine {
  id: string
  productId: string
  quantity: number
  fulfilledQuantity?: number
  modifiers: Array<{ name: string; price: number }>
  note?: string
}

export interface OrderAdjustment {
  id: string
  lineId: string
  type: 'void' | 'complimentary'
  quantity: number
  reason: string
  createdAt: string
}

export interface PaymentItem {
  lineId: string
  quantity: number
}

export interface Payment {
  id: string
  method: PaymentMethod
  amount: number
  createdAt: string
  reference?: string
  items?: PaymentItem[]
}

export interface TableOrder {
  id: string
  tableId: string
  covers: number
  openedAt: string
  closedAt?: string
  status: OrderStatus
  lines: OrderLine[]
  notes: string
  discount: number
  payments: Payment[]
  adjustments: OrderAdjustment[]
  mergedIntoOrderId?: string
}

export interface KitchenTicket {
  id: string
  orderId: string
  tableId: string
  round: number
  station: 'kitchen' | 'bar'
  createdAt: string
  status: KitchenTicketStatus
  lines: OrderLine[]
  notes: string
}

export interface Reservation {
  id: string
  guestName: string
  phone: string
  partySize: number
  time: string
  tableId?: string
  notes: string
  status: ReservationStatus
}
