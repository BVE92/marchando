import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import type { Actor } from '../src/domain/index.ts'

const tokenPayload = z.object({ sub: z.string(), name: z.string(), email: z.string(), role: z.enum(['manager', 'waiter', 'kitchen']) })
export type TokenUser = z.infer<typeof tokenPayload>

export interface AuthenticatedRequest extends Request { user: TokenUser }

export const signToken = (user: { id: string; name: string; email: string; role: TokenUser['role'] }, secret: string): string =>
  jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role }, secret, { expiresIn: '12h' })

export const readToken = (value: string, secret: string): TokenUser => tokenPayload.parse(jwt.verify(value.replace(/^Bearer\s+/i, ''), secret))

export const actorOf = (user: TokenUser): Actor => ({ id: user.sub, name: user.name, role: user.role })

export const authenticate = (secret: string) => (req: Request, res: Response, next: NextFunction): void => {
  try {
    (req as AuthenticatedRequest).user = readToken(req.headers.authorization ?? '', secret)
    next()
  } catch {
    res.status(401).json({ error: 'Sesión no válida o caducada' })
  }
}

/**
 * Fixed-window limiter keyed by caller. Enough for a single-instance demo; a multi-instance
 * deployment would move this to Redis or the reverse proxy.
 */
export function rateLimit(limit: number, windowMs: number, keyOf: (req: Request) => string) {
  const windows = new Map<string, { start: number; count: number }>()
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now()
    const key = keyOf(req)
    const current = windows.get(key)
    const window = current && now - current.start < windowMs ? { ...current, count: current.count + 1 } : { start: now, count: 1 }
    windows.set(key, window)
    if (windows.size > 5000) windows.clear()
    if (window.count > limit) {
      res.status(429).json({ error: 'Demasiadas peticiones seguidas, espera un momento' })
      return
    }
    next()
  }
}
