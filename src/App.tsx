import { useState } from 'react'
import {
  Activity, AppWindow, Ban, Box, BrickWall, Circle, Copy, DoorOpen, Eye, EyeOff, Layers3, Lock, LogOut, Minus, PanelTop, Plus,
  RectangleHorizontal, Redo2, RotateCcw, Ruler, Square, Trash2, Undo2, Unlock, Wifi, WifiOff,
} from 'lucide-react'
import { FloorCanvas } from './components/FloorCanvas'
import { AuditPanel } from './components/AuditPanel'
import { KitchenView } from './components/KitchenView'
import { ReservationsView } from './components/ReservationsView'
import { ServiceView } from './components/ServiceView'
import { LoginView } from './components/LoginView'
import { SyncBridge } from './components/SyncBridge'
import { roleLabels, useAuthStore } from './store/authStore'
import { useFloorPlanStore } from './store/floorPlanStore'
import { useSyncStore } from './store/syncStore'
import type { FixtureKind, FloorFixture, FloorSpace, FloorTable, LayerId, OutlinePreset, TableShape } from './types/floorPlan'
import type { SessionUser } from './store/authStore'
import './App.css'

const shapeLabels: Record<TableShape, string> = { round: 'Redonda', oval: 'Ovalada', square: 'Cuadrada', rectangle: 'Rectangular' }
const fixtureLabels: Record<FixtureKind, string> = { wall: 'Pared', door: 'Puerta', window: 'Ventana', column: 'Columna', bar: 'Barra', restricted: 'Zona bloqueada' }
const PIXELS_PER_METER = 48

const roomArea = (width: number, height: number) => Math.round((width / PIXELS_PER_METER) * (height / PIXELS_PER_METER))
const spaceArea = (space: FloorSpace) => {
  if (space.outlineMode === 'rectangle') return roomArea(space.roomWidth, space.roomHeight)
  const twiceArea = space.outline.reduce((sum, point, index) => {
    const next = space.outline[(index + 1) % space.outline.length]
    return sum + point.x * next.y - next.x * point.y
  }, 0)
  return Math.round(Math.abs(twiceArea) / 2 / (PIXELS_PER_METER * PIXELS_PER_METER))
}

function App() {
  const user = useAuthStore((state) => state.user)
  if (!user) return <LoginView />
  return <><SyncBridge /><WorkspaceApp user={user} /></>
}

type AppMode = 'service' | 'bar' | 'kitchen' | 'reservations' | 'editor'

const modeLabels: Record<AppMode, string> = { service: 'Sala', bar: 'Barra', kitchen: 'Cocina', reservations: 'Reservas', editor: 'Plano' }

const modesFor = (role: SessionUser['role']): AppMode[] => {
  if (role === 'kitchen') return ['kitchen', 'bar']
  if (role === 'waiter') return ['service', 'bar', 'reservations']
  return ['service', 'bar', 'kitchen', 'reservations', 'editor']
}

const syncLabels = { synced: 'En línea', saving: 'Guardando…', connecting: 'Conectando…', offline: 'Sin conexión', error: 'Error al guardar' } as const

function WorkspaceApp({ user }: { user: SessionUser }) {
  const store = useFloorPlanStore()
  const logout = useAuthStore((state) => state.logout)
  const syncStatus = useSyncStore((state) => state.status)
  const presence = useSyncStore((state) => state.presence)
  const modes = modesFor(user.role)
  const [appMode, setAppMode] = useState<AppMode>(modes[0])
  const [auditOpen, setAuditOpen] = useState(false)
  const canManage = user.role === 'manager'
  const activeSpace = store.spaces.find((space) => space.id === store.activeSpaceId) ?? store.spaces[0]
  const selectedTable = store.selection?.type === 'table' ? activeSpace.tables.find((table) => table.id === store.selection?.id) : undefined
  const selectedFixture = store.selection?.type === 'fixture' ? activeSpace.fixtures.find((fixture) => fixture.id === store.selection?.id) : undefined
  const totalSeats = activeSpace.tables.reduce((sum, table) => sum + table.seats, 0)
  const initials = user.name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  const online = syncStatus === 'synced' || syncStatus === 'saving'

  return (
    <div className={`app-shell mode-${appMode}`}>
      <header className="topbar">
        <div className="wordmark" aria-label="Marchando">marchando<span>.</span></div>
        <nav className="mode-nav" aria-label="Pantallas">
          {modes.map((mode) => <button key={mode} className={appMode === mode ? 'active' : ''} aria-current={appMode === mode ? 'page' : undefined} onClick={() => setAppMode(mode)}>{modeLabels[mode]}</button>)}
        </nav>
        <div className="topbar-meta">
          <span className="venue-name">La Esquina{appMode !== 'reservations' ? ` · ${activeSpace.name}` : ''}</span>
          <span className={`sync-state ${syncStatus}`} title={presence.map((person) => person.name).join(', ')}>
            {online ? <Wifi size={15} /> : <WifiOff size={15} />}{syncLabels[syncStatus]}{online && presence.length > 1 ? ` · ${presence.length} conectados` : ''}
          </span>
          {canManage && <button className="topbar-button" onClick={() => setAuditOpen(true)}><Activity size={16} /> Actividad</button>}
          <div className="user-session">
            <span className={`avatar role-${user.role}`}>{initials}</span>
            <span className="user-name">{user.name.split(' ')[0]}<small>{roleLabels[user.role]}</small></span>
            <button className="topbar-button icon" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={logout}><LogOut size={16} /></button>
          </div>
        </div>
      </header>

      {appMode === 'service' ? <ServiceView space={activeSpace} />
        : appMode === 'kitchen' || appMode === 'bar' ? <KitchenView key={appMode} space={activeSpace} station={appMode === 'bar' ? 'bar' : 'kitchen'} />
        : appMode === 'reservations' ? <ReservationsView space={activeSpace} />
        : <main className="workspace">
        <aside className="left-panel">
          <section className="panel-section">
            <h3 className="section-title">Espacios</h3>
            {store.spaces.map((space) => (
              <button className={`space-row ${space.id === activeSpace.id ? 'active' : ''}`} key={space.id} onClick={() => store.setActiveSpace(space.id)}>
                <strong>{space.name}</strong><small>{space.tables.length} mesas · {spaceArea(space)} m²</small>
              </button>
            ))}
            <button className="space-row add" onClick={store.addSpace}><Plus size={16} /> Nuevo espacio</button>
          </section>

          <section className="panel-section">
            <h3 className="section-title">Añadir mesa</h3>
            <div className="tool-grid">
              <ToolButton icon={<Circle size={18} />} label="Redonda" onClick={() => store.addTable('round')} />
              <ToolButton icon={<Circle size={18} className="oval-icon" />} label="Ovalada" onClick={() => store.addTable('oval')} />
              <ToolButton icon={<Square size={18} />} label="Cuadrada" onClick={() => store.addTable('square')} />
              <ToolButton icon={<RectangleHorizontal size={18} />} label="Rectangular" onClick={() => store.addTable('rectangle')} />
            </div>
          </section>

          <section className="panel-section">
            <h3 className="section-title">Estructura</h3>
            <div className="tool-grid">
              <ToolButton icon={<BrickWall size={18} />} label="Pared" onClick={() => store.addFixture('wall')} />
              <ToolButton icon={<DoorOpen size={18} />} label="Puerta" onClick={() => store.addFixture('door')} />
              <ToolButton icon={<AppWindow size={18} />} label="Ventana" onClick={() => store.addFixture('window')} />
              <ToolButton icon={<Box size={18} />} label="Columna" onClick={() => store.addFixture('column')} />
              <ToolButton icon={<PanelTop size={18} />} label="Barra" onClick={() => store.addFixture('bar')} />
              <ToolButton icon={<Ban size={18} />} label="Zona bloqueada" onClick={() => store.addFixture('restricted')} />
            </div>
          </section>

          <section className="panel-section">
            <h3 className="section-title"><Layers3 size={14} /> Capas</h3>
            <LayerRow id="furniture" label="Mobiliario" />
            <LayerRow id="structure" label="Estructura" />
            <LayerRow id="restricted" label="No transitable" />
          </section>
        </aside>

        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div className="canvas-context"><strong>{activeSpace.name}</strong><span>{activeSpace.tables.length} mesas · {totalSeats} plazas · cuadrícula 0,5 m</span></div>
            <div className="history-actions">
              <button aria-label="Deshacer" title="Deshacer" disabled={!store.history.length} onClick={store.undo}><Undo2 size={18} /></button>
              <button aria-label="Rehacer" title="Rehacer" disabled={!store.future.length} onClick={store.redo}><Redo2 size={18} /></button>
              <button className="reset-button" onClick={store.resetPlan}><RotateCcw size={15} /> Restablecer</button>
            </div>
          </div>
          <FloorCanvas space={activeSpace} />
          <div className="canvas-status">
            <span><i className="status-dot free" /> Libre</span><span><i className="status-dot occupied" /> Ocupada</span><span><i className="status-dot reserved" /> Reservada</span>
          </div>
        </section>

        <aside className="right-panel">
          {selectedTable ? <TableInspector table={selectedTable} /> : selectedFixture ? <FixtureInspector fixture={selectedFixture} /> : <SpaceInspector />}
        </aside>
      </main>}
      {auditOpen && <AuditPanel onClose={() => setAuditOpen(false)} />}
    </div>
  )
}

function InspectorHeader({ kicker, title }: { kicker: string; title: string }) {
  const removeSelected = useFloorPlanStore((state) => state.removeSelected)
  return (
    <div className="inspector-heading">
      <div><p className="inspector-kicker">{kicker}</p><h2>{title}</h2></div>
      <button className="icon-button danger" aria-label="Eliminar elemento" onClick={removeSelected}><Trash2 size={18} /></button>
    </div>
  )
}

function TableInspector({ table }: { table: FloorTable }) {
  const update = useFloorPlanStore((state) => state.updateTable)
  const duplicate = useFloorPlanStore((state) => state.duplicateSelected)
  return (
    <>
      <InspectorHeader kicker="Mesa" title={table.name} />
      <TextField label="Nombre" value={table.name} onChange={(name) => update(table.id, { name })} />
      <div className="field"><span>Forma</span><div className="segmented">
        {(Object.keys(shapeLabels) as TableShape[]).map((shape) => <button className={table.shape === shape ? 'active' : ''} key={shape} onClick={() => changeTableShape(table, shape, update)}>{shapeLabels[shape]}</button>)}
      </div></div>
      <div className="field"><span>Plazas</span><div className="stepper">
        <button onClick={() => update(table.id, { seats: Math.max(1, table.seats - 1) })}><Minus size={16} /></button>
        <strong>{table.seats}</strong>
        <button onClick={() => update(table.id, { seats: Math.min(16, table.seats + 1) })}><Plus size={16} /></button>
      </div></div>
      <Dimensions width={table.width} height={table.height} onChange={(patch) => update(table.id, patch)} />
      <label className="field"><span>Rotación</span><div className="range-row"><input type="range" min="-180" max="180" value={table.rotation} onChange={(event) => update(table.id, { rotation: Number(event.target.value) })} /><strong>{table.rotation}°</strong></div></label>
      <div className="field"><span>Estado</span><select value={table.status} onChange={(event) => update(table.id, { status: event.target.value as FloorTable['status'] })}>
        <option value="free">Libre</option><option value="occupied">Ocupada</option><option value="reserved">Reservada</option>
      </select></div>
      <button className="btn btn-block" onClick={duplicate}><Copy size={16} /> Duplicar mesa</button>
      <JoinTablesControl table={table} />
    </>
  )
}

function FixtureInspector({ fixture }: { fixture: FloorFixture }) {
  const update = useFloorPlanStore((state) => state.updateFixture)
  const duplicate = useFloorPlanStore((state) => state.duplicateSelected)
  return (
    <>
      <InspectorHeader kicker="Elemento" title={fixture.name} />
      <TextField label="Nombre" value={fixture.name} onChange={(name) => update(fixture.id, { name })} />
      <div className="field"><span>Tipo</span><div className="fixture-type">{fixtureLabels[fixture.kind]}</div></div>
      <Dimensions width={fixture.width} height={fixture.height} onChange={(patch) => update(fixture.id, patch)} />
      <label className="field"><span>Rotación</span><div className="range-row"><input type="range" min="-180" max="180" value={fixture.rotation} onChange={(event) => update(fixture.id, { rotation: Number(event.target.value) })} /><strong>{fixture.rotation}°</strong></div></label>
      <button className="btn btn-block" onClick={duplicate}><Copy size={16} /> Duplicar elemento</button>
    </>
  )
}

function SpaceInspector() {
  const spaces = useFloorPlanStore((state) => state.spaces)
  const activeSpaceId = useFloorPlanStore((state) => state.activeSpaceId)
  const update = useFloorPlanStore((state) => state.updateActiveSpace)
  const applyPreset = useFloorPlanStore((state) => state.applyOutlinePreset)
  const space = spaces.find((item) => item.id === activeSpaceId) ?? spaces[0]
  return (
    <>
      <div className="inspector-heading"><div><p className="inspector-kicker">Espacio</p><h2>{space.name}</h2></div></div>
      <TextField label="Nombre del espacio" value={space.name} onChange={(name) => update({ name })} />
      <div className="field field-row room-dimensions">
        <label><span>Ancho real</span><div className="input-suffix"><input type="number" min="3" max="30" step="0.5" value={(space.roomWidth / PIXELS_PER_METER).toFixed(1)} onChange={(event) => update({ roomWidth: Number(event.target.value) * PIXELS_PER_METER })} /><span>m</span></div></label>
        <label><span>Fondo real</span><div className="input-suffix"><input type="number" min="3" max="30" step="0.5" value={(space.roomHeight / PIXELS_PER_METER).toFixed(1)} onChange={(event) => update({ roomHeight: Number(event.target.value) * PIXELS_PER_METER })} /><span>m</span></div></label>
      </div>
      <button className="btn btn-block" onClick={() => useFloorPlanStore.getState().select({ type: 'space', id: space.id })}><Ruler size={16} /> Editar perímetro en el plano</button>
      <div className="field room-presets"><span>Forma inicial</span><div className="preset-grid">
        <PresetButton label="Rectángulo" preset="rectangle" onClick={applyPreset} />
        <PresetButton label="Forma L" preset="l-shape" onClick={applyPreset} />
        <PresetButton label="Forma U" preset="u-shape" onClick={applyPreset} />
        <PresetButton label="Trapecio" preset="trapezoid" onClick={applyPreset} />
        <PresetButton label="Esquina cortada" preset="cut-corner" onClick={applyPreset} />
      </div></div>
      {space.outlineMode === 'custom' && <div className="outline-actions"><button onClick={useFloorPlanStore.getState().addOutlinePoint}>Añadir esquina</button><button onClick={useFloorPlanStore.getState().resetOutline}>Volver a rectángulo</button></div>}
      <div className="space-summary">
        <div><strong>{space.tables.length}</strong><span>Mesas</span></div>
        <div><strong>{space.tables.reduce((sum, table) => sum + table.seats, 0)}</strong><span>Plazas</span></div>
        <div><strong>{spaceArea(space)}</strong><span>m²</span></div>
      </div>
    </>
  )
}

function PresetButton({ label, preset, onClick }: { label: string; preset: OutlinePreset; onClick: (preset: OutlinePreset) => void }) {
  return <button onClick={() => onClick(preset)}><span className={`preset-shape ${preset}`} />{label}</button>
}

function LayerRow({ id, label }: { id: LayerId; label: string }) {
  const visible = useFloorPlanStore((state) => state.layerVisibility[id])
  const locked = useFloorPlanStore((state) => state.layerLocked[id])
  const toggleVisible = useFloorPlanStore((state) => state.toggleLayerVisibility)
  const toggleLocked = useFloorPlanStore((state) => state.toggleLayerLocked)
  return <div className="layer-row"><span><i className={`layer-swatch ${id}`} />{label}</span><div>
    <button aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${label}`} onClick={() => toggleVisible(id)}>{visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
    <button aria-label={`${locked ? 'Desbloquear' : 'Bloquear'} ${label}`} onClick={() => toggleLocked(id)}>{locked ? <Lock size={14} /> : <Unlock size={14} />}</button>
  </div></div>
}

function JoinTablesControl({ table }: { table: FloorTable }) {
  const spaces = useFloorPlanStore((state) => state.spaces)
  const activeSpaceId = useFloorPlanStore((state) => state.activeSpaceId)
  const joinTables = useFloorPlanStore((state) => state.joinTables)
  const ungroupTable = useFloorPlanStore((state) => state.ungroupTable)
  const space = spaces.find((item) => item.id === activeSpaceId) ?? spaces[0]
  const candidates = space.tables.filter((item) => item.id !== table.id)
  const [targetId, setTargetId] = useState(candidates[0]?.id ?? '')
  const group = space.tableGroups.find((item) => item.tableIds.includes(table.id))
  return <div className="join-card">
    <div><strong>Juntar mesas</strong><small>Solo para este servicio; el plano no cambia.</small></div>
    {group ? <button className="btn btn-block" onClick={() => ungroupTable(table.id)}>Separar grupo de {group.tableIds.length} mesas</button> : <div className="join-controls">
      <select value={targetId} onChange={(event) => setTargetId(event.target.value)}>{candidates.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
      <button className="btn" disabled={!targetId} onClick={() => joinTables(table.id, targetId)}>Juntar</button>
    </div>}
  </div>
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="field"><span>{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} /></label>
}

function Dimensions({ width, height, onChange }: { width: number; height: number; onChange: (patch: { width?: number; height?: number }) => void }) {
  return <div className="field field-row">
    <label><span>Ancho</span><input type="number" min="8" value={Math.round(width)} onChange={(event) => onChange({ width: Number(event.target.value) })} /></label>
    <label><span>Alto</span><input type="number" min="8" value={Math.round(height)} onChange={(event) => onChange({ height: Number(event.target.value) })} /></label>
  </div>
}

function changeTableShape(table: FloorTable, shape: TableShape, update: (id: string, patch: Partial<FloorTable>) => void) {
  const dimensions = shape === 'rectangle' ? { width: 156, height: 88 } : shape === 'oval' ? { width: 136, height: 92 } : { width: 102, height: 102 }
  update(table.id, {
    shape,
    width: dimensions.width,
    height: dimensions.height,
    x: table.x + (table.width - dimensions.width) / 2,
    y: table.y + (table.height - dimensions.height) / 2,
  })
}

function ToolButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button className="tool-button" onClick={onClick}>{icon}<span>{label}</span></button>
}

export default App
