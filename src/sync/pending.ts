import { applyCommand, type Actor, type Command } from '../domain/index.ts'
import type { VenueState } from '../types/venue.ts'

/**
 * Client-side reconciliation, kept pure so it can be tested without a browser.
 *
 * `confirmed` is the last state the server has acknowledged (revision N). Local commands wait
 * in `pending` until the server broadcasts them back; the screen shows `confirmed` with the
 * pending commands replayed on top, so the UI reacts instantly and still converges on
 * whatever order the server decided.
 */

export interface PendingCommand {
  id: string
  command: Command
  /** Local timestamp used only for the optimistic projection; the server's wins on confirm. */
  at: string
  /** Revision the server reported for this command, once its HTTP response arrived. */
  ackRevision?: number
}

export interface SyncSnapshot {
  confirmed: VenueState
  revision: number
  pending: PendingCommand[]
}

export interface RemoteEvent {
  revision: number
  id: string
  command: Command
  at: string
  actor: Pick<Actor, 'name' | 'role'>
}

export function project(snapshot: SyncSnapshot, actor: Actor): VenueState {
  return snapshot.pending.reduce((state, entry) => {
    try {
      return applyCommand(state, entry.command, { at: entry.at, actor })
    } catch {
      // Conflicts with something that happened remotely; the server will reject it and the
      // sender will be told, so the projection simply leaves it out.
      return state
    }
  }, snapshot.confirmed)
}

export type RemoteResult = { kind: 'applied'; snapshot: SyncSnapshot } | { kind: 'stale' } | { kind: 'gap' }

/** Applies a broadcast command; asks for a full refetch if one was missed. */
export function applyRemote(snapshot: SyncSnapshot, event: RemoteEvent): RemoteResult {
  if (event.revision <= snapshot.revision) return { kind: 'stale' }
  if (event.revision !== snapshot.revision + 1) return { kind: 'gap' }
  const actor: Actor = { id: 'remote', ...event.actor }
  return {
    kind: 'applied',
    snapshot: {
      confirmed: applyCommand(snapshot.confirmed, event.command, { at: event.at, actor }),
      revision: event.revision,
      pending: snapshot.pending.filter((entry) => entry.id !== event.id),
    },
  }
}

/** Records the server's answer to one of our commands. */
export function acknowledge(snapshot: SyncSnapshot, id: string, revision: number): SyncSnapshot {
  // Already folded into `confirmed` (the broadcast or a refetch got here first).
  if (revision <= snapshot.revision) return { ...snapshot, pending: snapshot.pending.filter((entry) => entry.id !== id) }
  return { ...snapshot, pending: snapshot.pending.map((entry) => entry.id === id ? { ...entry, ackRevision: revision } : entry) }
}

export const reject = (snapshot: SyncSnapshot, id: string): SyncSnapshot => ({ ...snapshot, pending: snapshot.pending.filter((entry) => entry.id !== id) })

/** Replaces the confirmed state after a refetch, keeping only commands it does not include yet. */
export const rebaseOnto = (snapshot: SyncSnapshot | null, confirmed: VenueState, revision: number): SyncSnapshot => ({
  confirmed,
  revision,
  pending: (snapshot?.pending ?? []).filter((entry) => !(entry.ackRevision !== undefined && entry.ackRevision <= revision)),
})
