import { lazy, Suspense, useEffect, useState } from 'react'
import { Activity, LogOut, RotateCcw, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react'
import { AuditPanel } from './components/AuditPanel'
import { CashView } from './components/CashView'
import { KitchenView } from './components/KitchenView'
import { LoginView } from './components/LoginView'
import { ReservationsView } from './components/ReservationsView'
import { ServiceView } from './components/service/ServiceView'
import { Toasts } from './components/Toasts'
import { embeddedRole, roleLabels, useAuthStore, type SessionUser } from './store/authStore'
import { useSettingsStore } from './store/settingsStore'
import { useVenueStore } from './store/venueStore'
import { resetDemo, startSync } from './sync/client'
import { startFloorSync } from './sync/floorSync'
import './App.css'

const EditorWorkspace = lazy(() => import('./components/editor/EditorWorkspace'))

type AppMode = 'service' | 'bar' | 'kitchen' | 'reservations' | 'cash' | 'editor'

const modeLabels: Record<AppMode, string> = { service: 'Sala', bar: 'Barra', kitchen: 'Cocina', reservations: 'Reservas', cash: 'Caja', editor: 'Plano' }

const modesFor = (role: SessionUser['role']): AppMode[] => {
  if (role === 'kitchen') return ['kitchen', 'bar']
  if (role === 'waiter') return ['service', 'bar', 'reservations']
  return ['service', 'bar', 'kitchen', 'reservations', 'cash', 'editor']
}

const syncLabels = { synced: 'En línea', saving: 'Guardando…', connecting: 'Conectando…', offline: 'Sin conexión', error: 'Reintentando…' } as const

function App() {
  const user = useAuthStore((state) => state.user)
  const token = useAuthStore((state) => state.token)
  const loginDemo = useAuthStore((state) => state.loginDemo)
  const embedded = embeddedRole()

  // Panels of the /demo page sign themselves in with their own role.
  useEffect(() => { if (embedded && !user) void loginDemo(embedded) }, [embedded, user, loginDemo])

  useEffect(() => {
    if (!token || !user) return
    const stopSync = startSync(token, user)
    const stopFloor = startFloorSync(user.role === 'manager')
    return () => { stopFloor(); stopSync() }
  }, [token, user])

  if (!user) return embedded ? <Splash text="Abriendo demo…" /> : <LoginView />
  return <><WorkspaceApp user={user} embedded={!!embedded} /><Toasts /></>
}

function Splash({ text }: { text: string }) {
  return <div className="splash"><div className="wordmark">marchando<span>.</span></div><p>{text}</p></div>
}

function WorkspaceApp({ user, embedded }: { user: SessionUser; embedded: boolean }) {
  const loaded = useVenueStore((state) => state.venue !== null)
  const syncStatus = useVenueStore((state) => state.status)
  const presence = useVenueStore((state) => state.presence)
  const logout = useAuthStore((state) => state.logout)
  const soundOn = useSettingsStore((state) => state.soundOn)
  const toggleSound = useSettingsStore((state) => state.toggleSound)
  const modes = modesFor(user.role)
  const [appMode, setAppMode] = useState<AppMode>(modes[0])
  const [auditOpen, setAuditOpen] = useState(false)
  const initials = user.name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  const online = syncStatus === 'synced' || syncStatus === 'saving'
  const others = new Set(presence.map((person) => person.id)).size

  const confirmReset = () => {
    if (window.confirm('¿Restablecer la demo? Vuelve el servicio de ejemplo para todos los que estén conectados.')) void resetDemo()
  }

  return (
    <div className={`app-shell mode-${appMode} ${embedded ? 'embedded' : ''}`}>
      <header className="topbar">
        <div className="wordmark" aria-label="Marchando">marchando<span>.</span></div>
        <nav className="mode-nav" aria-label="Pantallas">
          {modes.map((mode) => <button key={mode} className={appMode === mode ? 'active' : ''} aria-current={appMode === mode ? 'page' : undefined} onClick={() => setAppMode(mode)}>{modeLabels[mode]}</button>)}
        </nav>
        <div className="topbar-meta">
          <span className="venue-name">La Esquina</span>
          <span className={`sync-state ${syncStatus}`} title={presence.map((person) => `${person.name} (${roleLabels[person.role]})`).join(', ')}>
            {online ? <Wifi size={15} /> : <WifiOff size={15} />}<span className="sync-label">{syncLabels[syncStatus]}{online && others > 1 ? ` · ${others} conectados` : ''}</span>
          </span>
          <button className="topbar-button icon" aria-label={soundOn ? 'Silenciar avisos' : 'Activar avisos sonoros'} title={soundOn ? 'Silenciar avisos' : 'Activar avisos sonoros'} onClick={toggleSound}>{soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>
          {!embedded && <button className="topbar-button reset-demo" title="Vuelve el servicio de ejemplo" onClick={confirmReset}><RotateCcw size={15} /><span>Reiniciar demo</span></button>}
          {user.role === 'manager' && <button className="topbar-button" onClick={() => setAuditOpen(true)}><Activity size={16} /><span>Actividad</span></button>}
          <div className="user-session">
            <span className={`avatar role-${user.role}`}>{initials}</span>
            <span className="user-name">{user.name.split(' ')[0]}<small>{roleLabels[user.role]}</small></span>
            {!embedded && <button className="topbar-button icon" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={logout}><LogOut size={16} /></button>}
          </div>
        </div>
      </header>

      {!loaded ? <Splash text={syncStatus === 'offline' ? 'Sin conexión con el servidor…' : 'Cargando el servicio…'} />
        : appMode === 'service' ? <ServiceView />
          : appMode === 'kitchen' || appMode === 'bar' ? <KitchenView key={appMode} station={appMode === 'bar' ? 'bar' : 'kitchen'} />
            : appMode === 'reservations' ? <ReservationsView />
              : appMode === 'cash' ? <CashView />
                : <Suspense fallback={<Splash text="Cargando editor…" />}><EditorWorkspace /></Suspense>}
      {auditOpen && <AuditPanel onClose={() => setAuditOpen(false)} />}
    </div>
  )
}

export default App
