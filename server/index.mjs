import http from 'node:http'
import bcrypt from 'bcryptjs'
import cors from 'cors'
import express from 'express'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import { Server } from 'socket.io'

const { Pool } = pg
const port = Number(process.env.PORT ?? 3001)
const jwtSecret = process.env.JWT_SECRET ?? 'marchando-local-development-secret'
const databaseUrl = process.env.DATABASE_URL ?? 'postgres://marchando:marchando@127.0.0.1:5432/marchando'
const pool = new Pool({ connectionString: databaseUrl })
// Idle clients can be dropped by Postgres (restart, admin termination). Without this
// listener the pool's 'error' event is unhandled and takes the whole API down; with it
// the broken client is discarded and the pool opens a new connection on next use.
// Log only code and message: the error object carries connection parameters.
pool.on('error', (error) => console.error(`Idle database client error: ${error.code ?? 'unknown'} ${error.message}`))
const app = express()
const server = http.createServer(app)
const io = new Server(server, { cors: { origin: true, credentials: true } })

app.use(cors({ origin: true, credentials: true }))
app.use(express.json({ limit: '4mb' }))

const demoUsers = [
  { name: 'Elena Martín', email: 'gerencia@marchando.demo', password: process.env.MANAGER_PASSWORD ?? 'Marchando2026!', role: 'manager' },
  { name: 'Álvaro Ruiz', email: 'sala@marchando.demo', password: process.env.WAITER_PASSWORD ?? 'Marchando2026!', role: 'waiter' },
  { name: 'Lucía Torres', email: 'cocina@marchando.demo', password: process.env.KITCHEN_PASSWORD ?? 'Marchando2026!', role: 'kitchen' },
]

async function initialiseDatabase() {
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
  `)
  for (const user of demoUsers) {
    const passwordHash = await bcrypt.hash(user.password, 11)
    await pool.query(`INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)
      ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name, password_hash=EXCLUDED.password_hash, role=EXCLUDED.role, active=TRUE`, [user.name, user.email, passwordHash, user.role])
  }
}

function tokenFor(user) {
  return jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role }, jwtSecret, { expiresIn: '12h' })
}

async function issueSession(user, action) {
  const publicUser = { id: user.id, name: user.name, email: user.email, role: user.role }
  await pool.query('INSERT INTO audit_log (venue_id,user_id,user_name,user_role,action) VALUES ($1,$2,$3,$4,$5)', ['la-esquina', user.id, user.name, user.role, action])
  return { token: tokenFor(publicUser), user: publicUser }
}

function readToken(value = '') {
  return jwt.verify(value.replace(/^Bearer\s+/i, ''), jwtSecret)
}

function authenticate(req, res, next) {
  try {
    req.user = readToken(req.headers.authorization ?? '')
    next()
  } catch {
    res.status(401).json({ error: 'Sesión no válida o caducada' })
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ok', database: 'connected', realtime: true })
  } catch (error) {
    res.status(503).json({ status: 'error', database: 'unavailable', detail: error.message })
  }
})

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')
  const result = await pool.query('SELECT id,name,email,password_hash,role FROM users WHERE email=$1 AND active=TRUE', [email])
  const user = result.rows[0]
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Correo o contraseña incorrectos' })
  res.json(await issueSession(user, 'Inicio de sesión privado'))
})

app.post('/api/auth/demo', async (req, res) => {
  const role = String(req.body?.role ?? '')
  if (!['manager', 'waiter', 'kitchen'].includes(role)) return res.status(400).json({ error: 'Perfil de demostración no válido' })
  const result = await pool.query('SELECT id,name,email,role FROM users WHERE role=$1 AND active=TRUE ORDER BY created_at LIMIT 1', [role])
  const user = result.rows[0]
  if (!user) return res.status(404).json({ error: 'Perfil de demostración no disponible' })
  res.json(await issueSession(user, 'Acceso a demo pública'))
})

app.get('/api/me', authenticate, (req, res) => res.json({ user: req.user }))

app.get('/api/state', authenticate, async (_req, res) => {
  const result = await pool.query('SELECT revision,snapshot,updated_at FROM venue_state WHERE venue_id=$1', ['la-esquina'])
  if (!result.rows[0]) return res.json({ revision: 0, snapshot: null, updatedAt: null })
  res.json({ revision: Number(result.rows[0].revision), snapshot: result.rows[0].snapshot, updatedAt: result.rows[0].updated_at })
})

app.put('/api/state', authenticate, async (req, res) => {
  const snapshot = req.body?.snapshot
  if (!snapshot?.service || !snapshot?.floor) return res.status(400).json({ error: 'Estado operativo incompleto' })
  const action = String(req.body?.action ?? 'Actualización operativa').slice(0, 120)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await client.query(`INSERT INTO venue_state (venue_id,revision,snapshot,updated_by)
      VALUES ($1,1,$2,$3)
      ON CONFLICT (venue_id) DO UPDATE SET revision=venue_state.revision+1,snapshot=EXCLUDED.snapshot,updated_by=EXCLUDED.updated_by,updated_at=NOW()
      RETURNING revision,updated_at`, ['la-esquina', snapshot, req.user.sub])
    await client.query('INSERT INTO audit_log (venue_id,user_id,user_name,user_role,action,metadata) VALUES ($1,$2,$3,$4,$5,$6)', ['la-esquina', req.user.sub, req.user.name, req.user.role, action, { clientRevision: req.body?.revision ?? 0 }])
    await client.query('COMMIT')
    const revision = Number(result.rows[0].revision)
    io.to('la-esquina').emit('state:updated', { revision, actorId: req.user.sub, actorName: req.user.name, action })
    res.json({ revision, updatedAt: result.rows[0].updated_at })
  } catch (error) {
    await client.query('ROLLBACK')
    res.status(500).json({ error: 'No se pudo guardar el estado', detail: error.message })
  } finally {
    client.release()
  }
})

app.get('/api/audit', authenticate, async (req, res) => {
  if (req.user.role !== 'manager') return res.status(403).json({ error: 'Solo gerencia puede consultar la auditoría' })
  const result = await pool.query('SELECT id,user_name,user_role,action,metadata,created_at FROM audit_log WHERE venue_id=$1 ORDER BY id DESC LIMIT 60', ['la-esquina'])
  res.json({ entries: result.rows })
})

io.use((socket, next) => {
  try {
    socket.user = readToken(socket.handshake.auth?.token ?? '')
    next()
  } catch {
    next(new Error('unauthorized'))
  }
})

const presence = new Map()
function emitPresence() {
  io.to('la-esquina').emit('presence:updated', [...presence.values()])
}

io.on('connection', (socket) => {
  socket.join('la-esquina')
  presence.set(socket.id, { id: socket.user.sub, name: socket.user.name, role: socket.user.role })
  emitPresence()
  socket.on('disconnect', () => { presence.delete(socket.id); emitPresence() })
})

initialiseDatabase()
  .then(() => server.listen(port, '0.0.0.0', () => console.log(`Marchando API listening on ${port}`)))
  .catch((error) => { console.error('Database initialisation failed', error); process.exit(1) })

async function shutdown() {
  await pool.end()
  server.close(() => process.exit(0))
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
