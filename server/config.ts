const DEVELOPMENT_SECRET = 'marchando-local-development-secret'
/** Values published in this repository; a deployment using one would accept forged tokens. */
const KNOWN_SECRETS = new Set([DEVELOPMENT_SECRET, 'marchando-change-this-secret', 'replace-with-at-least-32-random-characters'])

export interface ServerConfig {
  port: number
  databaseUrl: string
  jwtSecret: string
  venueId: string
  /** Seconds between simulator ticks; 0 disables the simulated service. */
  simulationIntervalMs: number
  /** Local hour after which the demo is regenerated for the new day. */
  dailyResetHour: number
  demoPasswords: { manager: string; waiter: string; kitchen: string }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const jwtSecret = env.JWT_SECRET ?? DEVELOPMENT_SECRET
  if (env.NODE_ENV === 'production' && (KNOWN_SECRETS.has(jwtSecret) || jwtSecret.length < 32)) throw new Error('JWT_SECRET must be set to a private value of at least 32 characters in production')
  return {
    port: Number(env.PORT ?? 3001),
    databaseUrl: env.DATABASE_URL ?? 'postgres://marchando:marchando@127.0.0.1:5432/marchando',
    jwtSecret,
    venueId: 'la-esquina',
    simulationIntervalMs: Number(env.SIMULATION_INTERVAL_MS ?? 5000),
    dailyResetHour: Number(env.DAILY_RESET_HOUR ?? 5),
    demoPasswords: {
      manager: env.MANAGER_PASSWORD ?? 'Marchando2026!',
      waiter: env.WAITER_PASSWORD ?? 'Marchando2026!',
      kitchen: env.KITCHEN_PASSWORD ?? 'Marchando2026!',
    },
  }
}
