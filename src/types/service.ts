export type ProductCategory = 'drinks' | 'starters' | 'mains' | 'menus' | 'desserts'
export type OrderStatus = 'draft' | 'sent' | 'preparing' | 'ready' | 'served' | 'closed'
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
}

export interface OrderLine {
  productId: string
  quantity: number
  note?: string
}

export interface Payment {
  id: string
  method: PaymentMethod
  amount: number
  createdAt: string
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
