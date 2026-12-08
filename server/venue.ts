import { applyCommand, createDemoState, describeCommand, DomainError, localDate, type Actor, type Command } from '../src/domain/index.ts'
import { VENUE_STATE_VERSION, type VenueState } from '../src/types/venue.ts'
import { transaction, type Client, type Pool } from './db.ts'

export interface AppliedCommand {
  revision: number
  id: string
  command: Command
  at: string
  actor: Pick<Actor, 'name' | 'role'>
}

export interface CommandResult { revision: number; duplicate: boolean; applied?: AppliedCommand }

export interface VenueEvents {
  applied: (event: AppliedCommand) => void
  reset: (revision: number) => void
}

/** User ids are UUIDs; simulated actors are not real users and are stored without one. */
const userIdOf = (actor: Actor) => (/^[0-9a-f-]{36}$/i.test(actor.id) ? actor.id : null)
const isSimulated = (actor: Actor) => actor.id.startsWith('simulator-')

/**
 * Owns the venue's state. Commands are serialised in-process (one API instance) and inside a
 * row lock, so revisions are gap-free and broadcast in order; every client replays the same
 * commands with the same reducer and timestamp, and converges on the same state.
 */
export class VenueStore {
  private readonly pool: Pool
  private readonly venueId: string
  private readonly events: VenueEvents
  private queue: Promise<unknown> = Promise.resolve()

  constructor(pool: Pool, venueId: string, events: VenueEvents) {
    this.pool = pool
    this.venueId = venueId
    this.events = events
  }

  private serialise<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work)
    this.queue = run.catch(() => undefined)
    return run
  }

  private async load(client: Client, lock: boolean): Promise<{ revision: number; state: VenueState } | null> {
    const result = await client.query(`SELECT revision, snapshot FROM venue_state WHERE venue_id=$1${lock ? ' FOR UPDATE' : ''}`, [this.venueId])
    const row = result.rows[0]
    return row ? { revision: Number(row.revision), state: row.snapshot as VenueState } : null
  }

  async read(): Promise<{ revision: number; state: VenueState }> {
    const client = await this.pool.connect()
    try {
      const current = await this.load(client, false)
      if (!current) throw new Error('Venue state not initialised')
      return current
    } finally {
      client.release()
    }
  }

  /** Creates the demo on first boot and replaces snapshots written by older app versions. */
  async ensureInitialised(now = new Date()): Promise<void> {
    const current = await this.read().catch(() => null)
    if (current && current.state.version === VENUE_STATE_VERSION) return
    await this.reset({ id: 'system', name: 'Sistema', role: 'manager' }, now, current ? 'Datos migrados a la nueva versión' : 'Demo inicial creada')
  }

  /** Regenerates the demo once per day after the configured hour. */
  async resetIfNewDay(now: Date, resetHour: number): Promise<boolean> {
    if (now.getHours() < resetHour) return false
    const { state } = await this.read()
    if (state.seededOn === localDate(now)) return false
    await this.reset({ id: 'system', name: 'Sistema', role: 'manager' }, now, 'Demo restablecida para el nuevo día')
    return true
  }

  reset(actor: Actor, now = new Date(), reason = 'Demo restablecida'): Promise<number> {
    return this.serialise(async () => {
      const state = createDemoState(now)
      const revision = await transaction(this.pool, async (client) => {
        const result = await client.query(`INSERT INTO venue_state (venue_id, revision, snapshot, updated_by) VALUES ($1, 1, $2, $3)
          ON CONFLICT (venue_id) DO UPDATE SET revision = venue_state.revision + 1, snapshot = EXCLUDED.snapshot, updated_by = EXCLUDED.updated_by, updated_at = NOW()
          RETURNING revision`, [this.venueId, state, userIdOf(actor)])
        await client.query(`DELETE FROM audit_log WHERE venue_id = $1 AND created_at < NOW() - INTERVAL '2 days'`, [this.venueId])
        await client.query('INSERT INTO audit_log (venue_id, user_id, user_name, user_role, action) VALUES ($1,$2,$3,$4,$5)', [this.venueId, userIdOf(actor), actor.name, actor.role, reason])
        return Number(result.rows[0].revision)
      })
      this.events.reset(revision)
      return revision
    })
  }

  /**
   * Applies one command. Idempotent by command id: a client retrying after a dropped response
   * gets the original revision back instead of applying the command twice.
   */
  execute(id: string, command: Command, actor: Actor, now = new Date()): Promise<CommandResult> {
    return this.serialise(async () => {
      const at = now.toISOString()
      const result = await transaction(this.pool, async (client): Promise<CommandResult> => {
        const previous = await client.query('SELECT revision FROM audit_log WHERE command_id = $1', [id])
        if (previous.rows[0]) return { revision: Number(previous.rows[0].revision), duplicate: true }
        const current = await this.load(client, true)
        if (!current) throw new Error('Venue state not initialised')
        const next = applyCommand(current.state, command, { at, actor })
        const revision = current.revision + 1
        await client.query('UPDATE venue_state SET revision = $2, snapshot = $3, updated_by = $4, updated_at = NOW() WHERE venue_id = $1', [this.venueId, revision, next, userIdOf(actor)])
        await client.query(`INSERT INTO audit_log (venue_id, user_id, user_name, user_role, action, metadata, command_id, revision, simulated)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [this.venueId, userIdOf(actor), actor.name, actor.role, describeCommand(current.state, command), { type: command.type }, id, revision, isSimulated(actor)])
        return { revision, duplicate: false, applied: { revision, id, command, at, actor: { name: actor.name, role: actor.role } } }
      })
      if (result.applied) this.events.applied(result.applied)
      return result
    })
  }
}

export const isDomainError = (error: unknown): error is DomainError => error instanceof DomainError
