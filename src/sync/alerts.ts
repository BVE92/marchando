import type { UserRole } from '../store/authStore.ts'
import { useSettingsStore } from '../store/settingsStore.ts'
import { toast } from '../store/toastStore.ts'
import type { VenueState } from '../types/venue.ts'
import type { RemoteEvent } from './pending.ts'

let audio: AudioContext | undefined

/** Two short synthesised notes; no audio files to ship. Browsers allow it after the first tap. */
function chime(notes: number[]) {
  if (!useSettingsStore.getState().soundOn) return
  try {
    audio ??= new AudioContext()
    const start = audio.currentTime
    notes.forEach((frequency, index) => {
      const oscillator = audio!.createOscillator()
      const gain = audio!.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      const t = start + index * 0.16
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38)
      oscillator.connect(gain).connect(audio!.destination)
      oscillator.start(t)
      oscillator.stop(t + 0.4)
    })
  } catch {
    // Audio is a nicety: ignore browsers that refuse it.
  }
}

const tableName = (state: VenueState, tableId?: string) => state.floor.spaces.flatMap((space) => space.tables).find((table) => table.id === tableId)?.name ?? 'Mesa'

/** Plays and announces what matters to this role when someone else changes the service. */
export function announce(event: RemoteEvent, before: VenueState, role: UserRole) {
  const { command } = event
  if (command.type === 'ticket/advance' && command.status === 'ready' && role !== 'kitchen') {
    const ticket = before.service.kitchenTickets.find((item) => item.id === command.ticketId)
    // Simulated tables are picked up by the simulated waiter; only call out the ones people run.
    const order = before.service.orders.find((item) => item.id === ticket?.orderId)
    if (!ticket || order?.simulated) return
    chime([880, 1175])
    toast(`${tableName(before, ticket.tableId)}: ${ticket.station === 'bar' ? 'bebidas' : 'platos'} en el pase`, 'ready')
  }
  if ((command.type === 'order/send' || command.type === 'order/fireCourse') && role === 'kitchen') chime([660, 660])
}
