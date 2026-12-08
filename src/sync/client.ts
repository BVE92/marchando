import { io, type Socket } from 'socket.io-client'
import { applyCommand, DomainError, type Actor, type Command } from '../domain/index.ts'
import { useAuthStore, type SessionUser } from '../store/authStore.ts'
import { toast } from '../store/toastStore.ts'
import { useVenueStore } from '../store/venueStore.ts'
import type { VenueState } from '../types/venue.ts'
import { announce } from './alerts.ts'
import { acknowledge, applyRemote, project, rebaseOnto, reject, type PendingCommand, type RemoteEvent, type SyncSnapshot } from './pending.ts'

const RETRY_MS = 2500
/** After this many server errors in a row a command is dropped so it cannot block the queue. */
const MAX_SERVER_FAILURES = 5
/** Statuses worth retrying; any other 4xx means the server refused the command for good. */
const RETRYABLE = new Set([408, 429])
const MAX_BUFFERED = 500

interface Session {
  token: string
  actor: Actor
  role: SessionUser['role']
  snapshot: SyncSnapshot | null
  sending: boolean
  disposed: boolean
  /** Bumped by every refetch; only the latest one may install its result. */
  generation: number
  /** Refetches in flight; broadcasts that arrive meanwhile are buffered, not dropped. */
  loading: number
  buffered: RemoteEvent[]
  serverFailures: number
  socket?: Socket
  retryTimer?: ReturnType<typeof setTimeout>
}

let session: Session | null = null

const headers = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' })

function publish(current: Session) {
  if (!current.snapshot) return
  useVenueStore.setState({
    venue: project(current.snapshot, current.actor),
    revision: current.snapshot.revision,
    pendingCount: current.snapshot.pending.length,
  })
}

const setStatus = (status: ReturnType<typeof useVenueStore.getState>['status']) => useVenueStore.setState({ status })

async function resync(current: Session) {
  const generation = ++current.generation
  current.loading++
  try {
    const response = await fetch('/api/state', { headers: headers(current.token) })
    if (current.disposed) return
    if (response.status === 401) return useAuthStore.getState().logout()
    if (!response.ok) throw new Error('No se pudo recuperar el estado')
    const data = await response.json() as { revision: number; state: VenueState }
    // A newer refetch is on its way, or broadcasts already moved us past this answer.
    if (current.disposed || generation !== current.generation) return
    if (!current.snapshot || data.revision >= current.snapshot.revision) current.snapshot = rebaseOnto(current.snapshot, data.state, data.revision)
  } finally {
    current.loading--
  }
  drainBuffered(current)
  publish(current)
  setStatus(current.snapshot?.pending.length ? 'saving' : 'synced')
  void flush(current)
}

/** Replays broadcasts that arrived while the state was being fetched. */
function drainBuffered(current: Session) {
  if (current.loading > 0 || !current.snapshot) return
  const events = current.buffered.sort((a, b) => a.revision - b.revision)
  current.buffered = []
  events.forEach((event) => onRemote(current, event))
}

/** Sends pending commands one at a time, in order, retrying while the network is down. */
async function flush(current: Session) {
  if (current.sending || current.disposed) return
  const next = current.snapshot?.pending.find((entry) => entry.ackRevision === undefined)
  if (!next) {
    setStatus('synced')
    return
  }
  current.sending = true
  setStatus('saving')
  try {
    const response = await fetch('/api/commands', { method: 'POST', headers: headers(current.token), body: JSON.stringify({ id: next.id, command: next.command }) })
    if (current.disposed) return
    if (response.status === 401) return useAuthStore.getState().logout()
    if (response.ok) {
      const { revision } = await response.json() as { revision: number }
      current.serverFailures = 0
      if (current.snapshot) current.snapshot = acknowledge(current.snapshot, next.id, revision)
    } else if (RETRYABLE.has(response.status)) {
      throw new Error('busy')
    } else if (response.status >= 500 && ++current.serverFailures < MAX_SERVER_FAILURES) {
      throw new Error('server')
    } else {
      const { error } = await response.json().catch(() => ({ error: undefined })) as { error?: string }
      current.serverFailures = 0
      if (current.snapshot) current.snapshot = reject(current.snapshot, next.id)
      toast(error ?? 'No se pudo guardar el cambio', 'error')
    }
    if (current.disposed) return
    publish(current)
    current.sending = false
    void flush(current)
  } catch {
    current.sending = false
    if (current.disposed) return
    setStatus(navigator.onLine ? 'error' : 'offline')
    clearTimeout(current.retryTimer)
    current.retryTimer = setTimeout(() => void flush(current), RETRY_MS)
  }
}

function onRemote(current: Session, event: RemoteEvent) {
  if (!current.snapshot || current.loading > 0) {
    // Bounded: if this many pile up, the gap check after the refetch asks for a fresh copy anyway.
    current.buffered = [...current.buffered, event].slice(-MAX_BUFFERED)
    return
  }
  const before = current.snapshot.confirmed
  const result = applyRemote(current.snapshot, event)
  if (result.kind === 'gap') return void resync(current).catch(() => setStatus('error'))
  if (result.kind === 'stale') return
  current.snapshot = result.snapshot
  publish(current)
  if (event.actor.name !== current.actor.name) announce(event, before, current.role)
}

export function startSync(token: string, user: SessionUser): () => void {
  const current: Session = { token, actor: { id: user.id, name: user.name, role: user.role }, role: user.role, snapshot: null, sending: false, disposed: false,
    generation: 0, loading: 0, buffered: [], serverFailures: 0,
  }
  session = current
  setStatus('connecting')
  const socket = io({ auth: { token }, transports: ['websocket', 'polling'] })
  current.socket = socket
  // Every (re)connection refetches: commands broadcast while we were away are not replayed.
  socket.on('connect', () => void resync(current).catch(() => setStatus('error')))
  socket.on('disconnect', () => useVenueStore.setState({ status: 'offline', presence: [] }))
  socket.on('presence:updated', (presence) => useVenueStore.setState({ presence }))
  socket.on('command:applied', (event: RemoteEvent) => onRemote(current, event))
  socket.on('state:reset', () => {
    if (current.snapshot) current.snapshot = { ...current.snapshot, pending: [] }
    toast('La demo se ha restablecido')
    void resync(current).catch(() => setStatus('error'))
  })
  socket.on('connect_error', (error) => {
    if (error.message === 'unauthorized') useAuthStore.getState().logout()
    else setStatus('offline')
  })
  return () => {
    current.disposed = true
    clearTimeout(current.retryTimer)
    socket.disconnect()
    if (session === current) session = null
    useVenueStore.setState({ venue: null, revision: 0, status: 'offline', pendingCount: 0, presence: [] })
  }
}

/**
 * Applies a command locally right away and queues it for the server. Returns false (and tells
 * the user why) when the command is not valid in the current state.
 */
export function dispatch(command: Command): boolean {
  const current = session
  const view = useVenueStore.getState().venue
  if (!current?.snapshot || !view) {
    toast('Todavía conectando con el servidor', 'error')
    return false
  }
  const entry: PendingCommand = { id: crypto.randomUUID(), command, at: new Date().toISOString() }
  try {
    applyCommand(view, command, { at: entry.at, actor: current.actor })
  } catch (error) {
    toast(error instanceof DomainError ? error.message : 'Operación no válida', 'error')
    return false
  }
  current.snapshot = { ...current.snapshot, pending: [...current.snapshot.pending, entry] }
  publish(current)
  void flush(current)
  return true
}

export async function resetDemo(): Promise<void> {
  const current = session
  if (!current) return
  const response = await fetch('/api/demo/reset', { method: 'POST', headers: headers(current.token) })
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({ error: undefined })) as { error?: string }
    toast(error ?? 'No se pudo restablecer la demo', 'error')
  }
}
