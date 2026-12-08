import type { TableStatus } from '../../types/floorPlan.ts'
import type { PaymentMethod, ProductCategory } from '../../types/service.ts'

export const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

const clock = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })
export const timeOf = (iso: string) => clock.format(new Date(iso))

const MINUTES_BEFORE_DATE = 12 * 60

export function elapsedLabel(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 60) return `${minutes} min`
  if (minutes < MINUTES_BEFORE_DATE) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
  return `desde ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(iso))}`
}

/** "Mesa 07" → "07", "T2" → "T2". */
export const tableNumber = (name: string) => name.replace(/^mesa\s*/i, '').slice(0, 3)

export const methodLabels: Record<PaymentMethod, string> = { card: 'Tarjeta', cash: 'Efectivo', split: 'Mixto' }

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export const categoryLabels: Record<ProductCategory, string> = { drinks: 'Bebidas', starters: 'Entrantes', mains: 'Principales', menus: 'Menús', desserts: 'Postres y café' }

export const statusLabels: Record<TableStatus, string> = { free: 'Libre', occupied: 'Ocupada', reserved: 'Reservada' }
