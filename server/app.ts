import bcrypt from 'bcryptjs'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import { canIssue, commandSchema } from '../src/domain/index.ts'
import { actorOf, authenticate, rateLimit, signToken, type AuthenticatedRequest } from './auth.ts'
import type { ServerConfig } from './config.ts'
import type { Pool } from './db.ts'
import { isDomainError, type VenueStore } from './venue.ts'

const RESET_COOLDOWN_MS = 15_000
const commandRequest = z.object({ id: z.string().min(8).max(80), command: commandSchema })

export function createApp({ pool, store, config }: { pool: Pool; store: VenueStore; config: ServerConfig }) {
  const app = express()
  const requireUser = authenticate(config.jwtSecret)
  const userOf = (req: Request) => (req as AuthenticatedRequest).user
  let lastReset = 0

  app.disable('x-powered-by')
  // nginx (and the host's proxy) sit on private networks; trust them so rate limits see the visitor's address.
  app.set('trust proxy', 'loopback, uniquelocal')
  app.use(cors({ origin: true, credentials: true }))
  app.use(express.json({ limit: '1mb' }))

  const issueSession = async (user: { id: string; name: string; email: string; role: 'manager' | 'waiter' | 'kitchen' }, action: string) => {
    await pool.query('INSERT INTO audit_log (venue_id, user_id, user_name, user_role, action) VALUES ($1,$2,$3,$4,$5)', [config.venueId, user.id, user.name, user.role, action])
    return { token: signToken(user, config.jwtSecret), user: { id: user.id, name: user.name, email: user.email, role: user.role } }
  }

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1')
      res.json({ status: 'ok', database: 'connected', realtime: true })
    } catch {
      res.status(503).json({ status: 'error', database: 'unavailable' })
    }
  })

  const loginLimit = rateLimit(10, 60_000, (req) => `login:${req.ip}`)

  app.post('/api/auth/login', loginLimit, async (req, res) => {
    const body = z.object({ email: z.string().email(), password: z.string().min(1).max(200) }).safeParse(req.body)
    if (!body.success) return void res.status(400).json({ error: 'Correo o contraseña incorrectos' })
    const result = await pool.query('SELECT id, name, email, password_hash, role FROM users WHERE email=$1 AND active=TRUE', [body.data.email.trim().toLowerCase()])
    const user = result.rows[0]
    if (!user || !(await bcrypt.compare(body.data.password, user.password_hash))) return void res.status(401).json({ error: 'Correo o contraseña incorrectos' })
    res.json(await issueSession(user, 'Inicio de sesión privado'))
  })

  app.post('/api/auth/demo', loginLimit, async (req, res) => {
    const body = z.object({ role: z.enum(['manager', 'waiter', 'kitchen']) }).safeParse(req.body)
    if (!body.success) return void res.status(400).json({ error: 'Perfil de demostración no válido' })
    const result = await pool.query('SELECT id, name, email, role FROM users WHERE role=$1 AND active=TRUE ORDER BY created_at LIMIT 1', [body.data.role])
    const user = result.rows[0]
    if (!user) return void res.status(404).json({ error: 'Perfil de demostración no disponible' })
    res.json(await issueSession(user, 'Acceso a demo pública'))
  })

  app.get('/api/me', requireUser, (req, res) => { res.json({ user: userOf(req) }) })

  app.get('/api/state', requireUser, async (_req, res) => {
    const { revision, state } = await store.read()
    res.json({ revision, state })
  })

  app.post('/api/commands', requireUser, rateLimit(40, 10_000, (req) => `cmd:${userOf(req).sub}:${req.ip}`), async (req, res) => {
    const body = commandRequest.safeParse(req.body)
    if (!body.success) return void res.status(400).json({ error: 'Operación no válida', issues: body.error.issues.slice(0, 3).map((issue) => issue.message) })
    const user = userOf(req)
    if (!canIssue(user.role, body.data.command.type)) return void res.status(403).json({ error: 'Tu perfil no puede hacer esta operación' })
    // Only the simulator may flag orders as simulated.
    const command = 'simulated' in body.data.command ? { ...body.data.command, simulated: undefined } : body.data.command
    try {
      const result = await store.execute(body.data.id, command, actorOf(user))
      res.json({ revision: result.revision, duplicate: result.duplicate })
    } catch (error) {
      if (isDomainError(error)) return void res.status(409).json({ error: error.message })
      throw error
    }
  })

  app.post('/api/demo/reset', requireUser, async (req, res) => {
    if (Date.now() - lastReset < RESET_COOLDOWN_MS) return void res.status(429).json({ error: 'La demo se acaba de restablecer' })
    lastReset = Date.now()
    const revision = await store.reset(actorOf(userOf(req)))
    res.json({ revision })
  })

  app.get('/api/audit', requireUser, async (req, res) => {
    if (userOf(req).role !== 'manager') return void res.status(403).json({ error: 'Solo gerencia puede consultar la actividad' })
    const includeSimulated = req.query.simulated === '1'
    const result = await pool.query(`SELECT id, user_name, user_role, action, simulated, created_at FROM audit_log
      WHERE venue_id=$1 ${includeSimulated ? '' : 'AND simulated = FALSE'} ORDER BY id DESC LIMIT 60`, [config.venueId])
    res.json({ entries: result.rows })
  })

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Request failed', error instanceof Error ? error.message : error)
    if (!res.headersSent) res.status(500).json({ error: 'Error interno del servidor' })
  })

  return app
}
