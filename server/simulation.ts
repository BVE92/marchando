import { randomUUID } from 'node:crypto'
import { DomainError, planSimulation } from '../src/domain/index.ts'
import type { VenueStore } from './venue.ts'

/**
 * Drives the simulated service: every tick it asks the pure planner what simulated staff and
 * guests would do next and applies it as ordinary commands. Rejections are expected (a person
 * may have taken that table a moment earlier) and simply skipped.
 */
export function startSimulation(store: VenueStore, intervalMs: number, kitchenStaffed: () => boolean): () => void {
  if (intervalMs <= 0) return () => undefined
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      const { state } = await store.read()
      const plan = planSimulation({ state, now: Date.now(), random: Math.random, kitchenStaffed: kitchenStaffed(), newId: randomUUID })
      for (const step of plan) {
        try {
          await store.execute(randomUUID(), step.command, step.actor)
        } catch (error) {
          if (!(error instanceof DomainError)) throw error
        }
      }
    } catch (error) {
      console.error('Simulation tick failed', error instanceof Error ? error.message : error)
    } finally {
      running = false
    }
  }
  const timer = setInterval(() => void tick(), intervalMs)
  return () => clearInterval(timer)
}
