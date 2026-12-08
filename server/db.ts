import bcrypt from 'bcryptjs'
import pg from 'pg'
import type { ServerConfig } from './config.ts'

export type Pool = pg.Pool
export type Client = pg.PoolClient

export function createPool(databaseUrl: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: databaseUrl })
  // Idle clients can be dropped by Postgres (restart, admin termination). Without this
  // listener the pool's 'error' event is unhandled and takes the whole API down; with it
  // the broken client is discarded and the pool opens a new connection on next use.
  // Log only code and message: the error object carries connection parameters.
  pool.on('error', (error: Error & { code?: string }) => console.error(`Idle database client error: ${error.code ?? 'unknown'} ${error.message}`))
  return pool
}

const demoUsers = (config: ServerConfig) => [
  { name: 'Elena Martín', email: 'gerencia@marchando.demo', password: config.demoPasswords.manager, role: 'manager' },
  { name: 'Álvaro Ruiz', email: 'sala@marchando.demo', password: config.demoPasswords.waiter, role: 'waiter' },
  { name: 'Lucía Torres', email: 'cocina@marchando.demo', password: config.demoPasswords.kitchen, role: 'kitchen' },
]

export async function migrate(pool: pg.Pool, config: ServerConfig): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('manager', 'waiter', 'kitchen')),
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS venue_state (
      venue_id TEXT PRIMARY KEY,
      revision BIGINT NOT NULL DEFAULT 1,
      snapshot JSONB NOT NULL,
      updated_by UUID REFERENCES users(id),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id BIGSERIAL PRIMARY KEY,
      venue_id TEXT NOT NULL,
      user_id UUID REFERENCES users(id),
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS command_id TEXT;
    ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS revision BIGINT;
    ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS simulated BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE UNIQUE INDEX IF NOT EXISTS audit_log_command_id ON audit_log (command_id) WHERE command_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS audit_log_venue_recent ON audit_log (venue_id, id DESC);
  `)
  for (const user of demoUsers(config)) {
    const passwordHash = await bcrypt.hash(user.password, 11)
    await pool.query(`INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)
      ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name, password_hash=EXCLUDED.password_hash, role=EXCLUDED.role, active=TRUE`, [user.name, user.email, passwordHash, user.role])
  }
}

/** Runs `work` in a transaction, rolling back on any error. */
export async function transaction<T>(pool: pg.Pool, work: (client: Client) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
