import { create } from 'zustand'

export interface PresenceUser { id: string; name: string; role: 'manager' | 'waiter' | 'kitchen' }

interface SyncState {
  status: 'offline' | 'connecting' | 'synced' | 'saving' | 'error'
  revision: number
  lastActor?: string
  presence: PresenceUser[]
  setSync: (patch: Partial<Omit<SyncState, 'setSync'>>) => void
}

export const useSyncStore = create<SyncState>((set) => ({
  status: 'offline',
  revision: 0,
  presence: [],
  setSync: (patch) => set(patch),
}))
