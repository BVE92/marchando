export type ProductCategory = 'drinks' | 'starters' | 'mains' | 'menus' | 'desserts'
export type OrderStatus = 'draft' | 'sent' | 'preparing' | 'ready' | 'served' | 'closed'
/** `held` tickets wait for the waiter to fire their course ("marchar segundos"). */
export type KitchenTicketStatus = 'held' | 'sent' | 'preparing' | 'ready' | 'served'
export type PaymentMethod = 'card' | 'cash' | 'split'
export type ReservationStatus = 'booked' | 'seated' | 'completed' | 'cancelled'
export type Station = 'kitchen' | 'bar'
/** 0 = drinks (always immediate), 1 = primeros, 2 = segundos, 3 = postres. */
export type Course = 0 | 1 | 2 | 3

export interface Modifier { name: string; price: number }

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
  modifiers?: Modifier[]
}

export interface OrderLine {
  id: string
  productId: string
  quantity: number
  fulfilledQuantity?: number
  modifiers: Modifier[]
  note?: string
  course?: Course
}

export interface OrderAdjustment {
  id: string
  lineId: string
  type: 'void' | 'complimentary'
  quantity: number
  reason: string
  createdAt: string
}

export interface PaymentItem { lineId: string; quantity: number }

export interface Payment {
  id: string
  method: PaymentMethod
  amount: number
  createdAt: string
  reference?: string
  items?: PaymentItem[]
  /** Authorisation code returned by the (simulated) card terminal. */
  authCode?: string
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
  /** Orders driven by the demo simulator rather than a person. */
  simulated?: boolean
}

export interface KitchenTicket {
  id: string
  orderId: string
  tableId: string
  round: number
  station: Station
  course: Course
  createdAt: string
  /** When the ticket last changed status; the KDS timer counts from here once fired. */
  updatedAt: string
  firedAt?: string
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
  /** The order opened when the party was seated. */
  orderId?: string
}

export interface CashClosing {
  id: string
  number: number
  closedAt: string
  closedBy: string
  from: string
  orders: number
  covers: number
  gross: number
  card: number
  cash: number
}
