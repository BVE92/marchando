import type { FloorSpace } from './floorPlan.ts'
import type { CashClosing, KitchenTicket, Product, Reservation, TableOrder } from './service.ts'

/** Bumped whenever the snapshot shape changes; older snapshots are replaced by fresh demo data. */
export const VENUE_STATE_VERSION = 2

export interface ServiceData {
  products: Product[]
  orders: TableOrder[]
  kitchenTickets: KitchenTicket[]
  reservations: Reservation[]
  closings: CashClosing[]
}

export interface VenueState {
  version: number
  /** Local date (YYYY-MM-DD) the demo data was generated for; drives the daily reset. */
  seededOn: string
  service: ServiceData
  floor: { spaces: FloorSpace[] }
}
