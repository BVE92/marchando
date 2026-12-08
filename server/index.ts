import http from 'node:http'
import { createApp } from './app.ts'
import { loadConfig } from './config.ts'
import { createPool, migrate } from './db.ts'
import { createRealtime, type Realtime } from './realtime.ts'
import { startSimulation } from './simulation.ts'
import { VenueStore } from './venue.ts'

const DAILY_RESET_CHECK_MS = 60_000

async function main() {
  const config = loadConfig()
  const pool = createPool(config.databaseUrl)
  await migrate(pool, config)

  let realtime: Realtime | undefined
  const store = new VenueStore(pool, config.venueId, {
    applied: (event) => realtime?.broadcastApplied(event),
    reset: (revision) => realtime?.broadcastReset(revision),
  })
  await store.ensureInitialised()

  const server = http.createServer(createApp({ pool, store, config }))
  realtime = createRealtime(server, config.jwtSecret, config.venueId)
  const live = realtime
  const stopSimulation = startSimulation(store, config.simulationIntervalMs, () => live.isRoleConnected('kitchen'))
  const dailyReset = setInterval(() => {
    store.resetIfNewDay(new Date(), config.dailyResetHour).catch((error: Error) => console.error('Daily reset failed', error.message))
  }, DAILY_RESET_CHECK_MS)

  server.listen(config.port, '0.0.0.0', () => console.log(`Marchando API listening on ${config.port}`))

  const shutdown = async () => {
    stopSimulation()
    clearInterval(dailyReset)
    await live.close()
    server.close(() => void pool.end().then(() => process.exit(0)))
  }
  process.on('SIGTERM', () => void shutdown())
  process.on('SIGINT', () => void shutdown())
}

main().catch((error: Error) => {
  console.error('API failed to start', error.message)
  process.exit(1)
})
