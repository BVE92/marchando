import { create } from 'zustand'
import type { VenueState } from '../types/venue.ts'

export type SyncStatus = 'offline' | 'connecting' | 'synced' | 'saving' | 'error'

export interface PresenceUser { id: string; name: string; role: 'manager' | 'waiter' | 'kitchen' }

interface VenueStoreState {
  /** What the screen shows: confirmed server state plus this device's pending commands. */
  venue: VenueState | null
  revision: number
  status: SyncStatus
  pendingCount: number
  presence: PresenceUser[]
}

export const useVenueStore = create<VenueStoreState>(() => ({ venue: null, revision: 0, status: 'offline', pendingCount: 0, presence: [] }))

/** Read the loaded venue inside components rendered after the initial sync. */
export function useVenue<T>(selector: (venue: VenueState) => T): T {
  return useVenueStore((state) => {
    if (!state.venue) throw new Error('Venue not loaded yet')
    return selector(state.venue)
  })
}
