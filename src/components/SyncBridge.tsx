import { useEffect } from 'react'
import { io } from 'socket.io-client'
import { useAuthStore } from '../store/authStore'
import { useFloorPlanStore } from '../store/floorPlanStore'
import { useServiceStore } from '../store/serviceStore'
import { useSyncStore } from '../store/syncStore'

const serviceSnapshot = () => {
  const { products, orders, kitchenTickets, reservations } = useServiceStore.getState()
  return { products, orders, kitchenTickets, reservations }
}

const floorSnapshot = () => {
  const { spaces, activeSpaceId, layerVisibility, layerLocked } = useFloorPlanStore.getState()
  return { spaces, activeSpaceId, layerVisibility, layerLocked }
}

const snapshot = () => ({ service: serviceSnapshot(), floor: floorSnapshot() })

export function SyncBridge() {
  const token = useAuthStore((state) => state.token)
  const user = useAuthStore((state) => state.user)

  useEffect(() => {
    if (!token || !user) return
    let revision = 0
    let applyingRemote = false
    let saveTimer: ReturnType<typeof setTimeout> | undefined
    let disposed = false
    const sync = useSyncStore.getState().setSync
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

    const applySnapshot = (remote: ReturnType<typeof snapshot>) => {
      applyingRemote = true
      useServiceStore.setState(remote.service)
      useFloorPlanStore.setState({ ...remote.floor, selection: null, history: [], future: [] })
      queueMicrotask(() => { applyingRemote = false })
    }

    const fetchRemote = async () => {
      const response = await fetch('/api/state', { headers })
      if (response.status === 401) { useAuthStore.getState().logout(); return }
      if (!response.ok) throw new Error('No se pudo recuperar el estado compartido')
      const data = await response.json()
      revision = data.revision
      if (data.snapshot) applySnapshot(data.snapshot)
      else await saveRemote('Inicialización del espacio compartido')
      sync({ revision, status: 'synced' })
    }

    const saveRemote = async (action = 'Actualización operativa') => {
      if (disposed || applyingRemote) return
      sync({ status: 'saving' })
      try {
        const response = await fetch('/api/state', { method: 'PUT', headers, body: JSON.stringify({ revision, snapshot: snapshot(), action }) })
        if (response.status === 401) { useAuthStore.getState().logout(); return }
        if (!response.ok) throw new Error('No se pudo sincronizar')
        const data = await response.json()
        revision = data.revision
        sync({ revision, status: 'synced' })
      } catch {
        sync({ status: navigator.onLine ? 'error' : 'offline' })
      }
    }

    const scheduleSave = () => {
      if (applyingRemote) return
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => void saveRemote(), 450)
    }

    sync({ status: 'connecting' })
    void fetchRemote().catch(() => sync({ status: 'error' }))
    const unsubscribeService = useServiceStore.subscribe(scheduleSave)
    const unsubscribeFloor = useFloorPlanStore.subscribe(scheduleSave)
    const socket = io({ auth: { token }, transports: ['websocket', 'polling'] })
    socket.on('connect', () => sync({ status: 'synced' }))
    socket.on('disconnect', () => sync({ status: 'offline', presence: [] }))
    socket.on('presence:updated', (presence) => sync({ presence }))
    socket.on('state:updated', async (event) => {
      if (event.actorId === user.id || event.revision <= revision) return
      try { await fetchRemote(); sync({ lastActor: event.actorName }) } catch { sync({ status: 'error' }) }
    })

    return () => {
      disposed = true
      clearTimeout(saveTimer)
      unsubscribeService()
      unsubscribeFloor()
      socket.disconnect()
      sync({ status: 'offline', presence: [] })
    }
  }, [token, user])

  return null
}
