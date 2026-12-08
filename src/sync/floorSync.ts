import { useFloorPlanStore } from '../store/floorPlanStore.ts'
import { useVenueStore } from '../store/venueStore.ts'
import type { FloorSpace } from '../types/floorPlan.ts'
import { dispatch } from './client.ts'

const FLOOR_SAVE_DEBOUNCE_MS = 600

/**
 * Keeps the editor's local plan (with its own undo history) and the shared plan in step:
 * remote changes replace the local plan, local edits are saved as one debounced command.
 */
export function startFloorSync(canEdit: boolean): () => void {
  let hydrating = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const hydrate = (spaces: FloorSpace[]) => {
    hydrating = true
    useFloorPlanStore.getState().hydrate(spaces)
    hydrating = false
  }
  const initial = useVenueStore.getState().venue
  if (initial) hydrate(initial.floor.spaces)

  const stopVenue = useVenueStore.subscribe((state, previous) => {
    const spaces = state.venue?.floor.spaces
    if (!spaces || spaces === previous.venue?.floor.spaces) return
    // Unsaved local edits win until they are sent; our own save coming back changes nothing.
    if (timer !== undefined) return
    const local = useFloorPlanStore.getState().spaces
    if (spaces === local || JSON.stringify(spaces) === JSON.stringify(local)) return
    hydrate(spaces)
  })
  const stopFloor = useFloorPlanStore.subscribe((state, previous) => {
    if (!canEdit || hydrating || state.spaces === previous.spaces) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      const spaces = useFloorPlanStore.getState().spaces
      const shared = useVenueStore.getState().venue?.floor.spaces
      if (!shared || shared === spaces) return
      if (!dispatch({ type: 'floor/replace', spaces })) hydrate(shared)
    }, FLOOR_SAVE_DEBOUNCE_MS)
  })
  return () => {
    clearTimeout(timer)
    stopVenue()
    stopFloor()
  }
}
