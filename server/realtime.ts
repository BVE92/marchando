import type http from 'node:http'
import { Server } from 'socket.io'
import { readToken, type TokenUser } from './auth.ts'
import type { AppliedCommand } from './venue.ts'

export interface Realtime {
  broadcastApplied: (event: AppliedCommand) => void
  broadcastReset: (revision: number) => void
  isRoleConnected: (role: TokenUser['role']) => boolean
  close: () => Promise<void>
}

export function createRealtime(server: http.Server, jwtSecret: string, room: string): Realtime {
  const io = new Server(server, { cors: { origin: true, credentials: true } })
  const presence = new Map<string, { id: string; name: string; role: TokenUser['role'] }>()
  const emitPresence = () => io.to(room).emit('presence:updated', [...presence.values()])

  io.use((socket, next) => {
    try {
      socket.data.user = readToken(String(socket.handshake.auth?.token ?? ''), jwtSecret)
      next()
    } catch {
      next(new Error('unauthorized'))
    }
  })

  io.on('connection', (socket) => {
    const user = socket.data.user as TokenUser
    void socket.join(room)
    presence.set(socket.id, { id: user.sub, name: user.name, role: user.role })
    emitPresence()
    socket.on('disconnect', () => { presence.delete(socket.id); emitPresence() })
  })

  return {
    broadcastApplied: (event) => { io.to(room).emit('command:applied', event) },
    broadcastReset: (revision) => { io.to(room).emit('state:reset', { revision }) },
    isRoleConnected: (role) => [...presence.values()].some((person) => person.role === role),
    close: () => new Promise((resolve) => { void io.close(() => resolve()) }),
  }
}
