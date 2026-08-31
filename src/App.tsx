import { useState } from 'react'
import {
  Activity, AppWindow, Armchair, Ban, Box, BrickWall, Building2, CalendarDays, CheckCircle2, ChefHat, ChevronDown, CircleDot, Copy, DoorOpen, Eye, EyeOff,
  Grid2X2, LayoutDashboard, Layers3, Lock, LogOut, Magnet, Minus, MousePointer2, PanelTop, Plus, Redo2, RotateCcw, Ruler,
  Sparkles, Square, Trash2, Undo2, Unlock, Users, UtensilsCrossed, Wifi, WifiOff,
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

function WorkspaceApp({ user }: { user: SessionUser }) {
  const store = useFloorPlanStore()
  const logout = useAuthStore((state) => state.logout)
  const syncStatus = useSyncStore((state) => state.status)
  const presence = useSyncStore((state) => state.presence)
  const [appMode, setAppMode] = useState<'editor' | 'service' | 'kitchen' | 'reservations'>(user.role === 'kitchen' ? 'kitchen' : 'service')
  const [auditOpen, setAuditOpen] = useState(false)
  const canServe = user.role !== 'kitchen'
  const canManage = user.role === 'manager'
  const activeSpace = store.spaces.find((space) => space.id === store.activeSpaceId) ?? store.spaces[0]
  const selectedTable = store.selection?.type === 'table' ? activeSpace.tables.find((table) => table.id === store.selection?.id) : undefined
  const selectedFixture = store.selection?.type === 'fixture' ? activeSpace.fixtures.find((fixture) => fixture.id === store.selection?.id) : undefined
  const totalSeats = activeSpace.tables.reduce((sum, table) => sum + table.seats, 0)

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><LayoutDashboard size={19} /></div>
          <div className="brand-copy"><span className="brand-overline">HOSPITALITY OPERATING SYSTEM</span><strong>VenueGrid</strong><span>Operaciones y espacios conectados</span></div>
        </div>
        <div className="venue-switcher">
          <span className="venue-icon"><Building2 size={18} /></span>
          <div><span className="eyebrow">{import.meta.env.DEV ? 'ENTORNO LOCAL' : 'PROYECTO DEMO'}</span><strong>La Esquina · Madrid</strong><small>{activeSpace.name} · {appMode === 'editor' ? 'Plano operativo' : appMode === 'service' ? 'Servicio activo' : appMode === 'kitchen' ? 'Producción de cocina' : 'Agenda de reservas'}</small></div>
          <ChevronDown size={16} />
        </div>
        <div className="topbar-actions">
          <nav className="mode-nav" aria-label="Áreas de VenueGrid">
            {canServe && <button className={appMode === 'service' ? 'active' : ''} onClick={() => setAppMode('service')}><UtensilsCrossed size={14} /> Sala</button>}
            <button className={appMode === 'kitchen' ? 'active' : ''} onClick={() => setAppMode('kitchen')}><ChefHat size={14} /> Cocina</button>
            {canServe && <button className={appMode === 'reservations' ? 'active' : ''} onClick={() => setAppMode('reservations')}><CalendarDays size={14} /> Reservas</button>}
            {canManage && <button className={`editor-nav ${appMode === 'editor' ? 'active' : ''}`} onClick={() => setAppMode('editor')}><LayoutDashboard size={14} /> Plano</button>}
          </nav>
          <div className={`sync-state ${syncStatus}`} title={`${presence.length} usuarios conectados`}>{syncStatus === 'synced' || syncStatus === 'saving' ? <Wifi size={14} /> : <WifiOff size={14} />}<span><strong>{syncStatus === 'saving' ? 'Guardando…' : syncStatus === 'synced' ? 'Sincronizado' : syncStatus === 'connecting' ? 'Conectando…' : 'Sin conexión'}</strong><small>{presence.length} en línea</small></span></div>
          {canManage && <button className="audit-trigger" onClick={() => setAuditOpen(true)}><Activity size={14} /> Actividad</button>}
          <div className="user-session"><span>{user.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><div><strong>{user.name}</strong><small>{roleLabels[user.role]}</small></div><button aria-label="Cerrar sesión" onClick={logout}><LogOut size={15} /></button></div>
        </div>
      </header>

      {appMode === 'service' ? <ServiceView space={activeSpace} /> : appMode === 'kitchen' ? <KitchenView space={activeSpace} /> : appMode === 'reservations' ? <ReservationsView space={activeSpace} /> : <main className="workspace">
        <aside className="left-panel">
          <div className="panel-intro">
            <span className="panel-intro-icon"><Sparkles size={15} /></span>
            <div><span>ESTUDIO DE PLANO</span><strong>Biblioteca del local</strong><small>Arrastra, combina y adapta cada elemento</small></div>
          </div>
          <section className="panel-section spaces-section">
            <p className="panel-kicker">ESPACIOS</p>
            {store.spaces.map((space) => (
              <button className={`space-card ${space.id === activeSpace.id ? 'active' : ''}`} key={space.id} onClick={() => store.setActiveSpace(space.id)}>
                <span className="space-icon"><Grid2X2 size={18} /></span>
                <span className="space-copy"><strong>{space.name}</strong><small>{space.tables.length} mesas · {spaceArea(space)} m²</small></span>
                <span className="space-state">{space.id === activeSpace.id ? 'ACTIVO' : 'ABRIR'}</span>
              </button>
            ))}
            <button className="space-card muted" onClick={store.addSpace}>
              <span className="space-icon"><Plus size={18} /></span>
              <span className="space-copy"><strong>Crear otro espacio</strong><small>Terraza, barra, planta…</small></span>
            </button>
          </section>

          <section className="panel-section">
            <p className="panel-kicker">MESAS</p>
            <div className="tool-grid">
              <ToolButton icon={<CircleDot size={20} />} label="Redonda" onClick={() => store.addTable('round')} />
              <ToolButton icon={<CircleDot size={20} />} label="Ovalada" onClick={() => store.addTable('oval')} />
              <ToolButton icon={<Square size={20} />} label="Cuadrada" onClick={() => store.addTable('square')} />
              <ToolButton icon={<Armchair size={20} />} label="Rectangular" onClick={() => store.addTable('rectangle')} />
            </div>
          </section>

          <section className="panel-section">
            <p className="panel-kicker">ESTRUCTURA</p>
            <div className="tool-grid compact-tools">
              <ToolButton icon={<BrickWall size={20} />} label="Pared" onClick={() => store.addFixture('wall')} />
              <ToolButton icon={<DoorOpen size={20} />} label="Puerta" onClick={() => store.addFixture('door')} />
              <ToolButton icon={<AppWindow size={20} />} label="Ventana" onClick={() => store.addFixture('window')} />
              <ToolButton icon={<Box size={20} />} label="Columna" onClick={() => store.addFixture('column')} />
              <ToolButton icon={<PanelTop size={20} />} label="Barra" onClick={() => store.addFixture('bar')} />
              <ToolButton icon={<Ban size={20} />} label="Zona bloqueada" onClick={() => store.addFixture('restricted')} />
            </div>
          </section>

          <section className="panel-section layer-section">
            <p className="panel-kicker"><Layers3 size={12} /> CAPAS</p>
            <LayerRow id="furniture" label="Mobiliario" />
            <LayerRow id="structure" label="Estructura" />
            <LayerRow id="restricted" label="No transitable" />
          </section>
        </aside>

        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div className="canvas-context"><span className="editor-mode"><MousePointer2 size={12} /> EDICIÓN</span><span className="breadcrumb">La Esquina /</span><strong>{activeSpace.name}</strong><span className="capacity-chip"><Users size={13} /> {totalSeats} plazas</span></div>
            <div className="history-actions">
              <span className="editor-indicator"><Ruler size={14} /> 0,5 m</span>
              <span className="editor-indicator"><Magnet size={14} /> Ajuste</span>
              <span className="divider" />
              <button aria-label="Deshacer" disabled={!store.history.length} onClick={store.undo}><Undo2 size={18} /></button>
              <button aria-label="Rehacer" disabled={!store.future.length} onClick={store.redo}><Redo2 size={18} /></button>
              <span className="divider" />
              <button className="reset-button" onClick={store.resetPlan}><RotateCcw size={16} /> Restablecer</button>
            </div>
          </div>
          <FloorCanvas space={activeSpace} />
          <div className="canvas-status">
            <strong>LEYENDA</strong><span><i className="status-dot free" /> Libre</span><span><i className="status-dot occupied" /> Ocupada</span><span><i className="status-dot reserved" /> Reservada</span>
          </div>
        </section>

        <aside className="right-panel">
          <div className="inspector-meta"><span>PROPIEDADES</span><span><CheckCircle2 size={12} /> Actualización en directo</span></div>
          <div className="inspector-content">{selectedTable ? <TableInspector table={selectedTable} /> : selectedFixture ? <FixtureInspector fixture={selectedFixture} /> : <SpaceInspector />}</div>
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
      <div><p className="panel-kicker">{kicker}</p><h2>{title}</h2></div>
      <button className="icon-button danger" aria-label="Eliminar elemento" onClick={removeSelected}><Trash2 size={18} /></button>
    </div>
  )
}

function TableInspector({ table }: { table: FloorTable }) {
  const update = useFloorPlanStore((state) => state.updateTable)
  const duplicate = useFloorPlanStore((state) => state.duplicateSelected)
  return (
    <>
      <InspectorHeader kicker="MESA SELECCIONADA" title={table.name} />
      <TextField label="Nombre" value={table.name} onChange={(name) => update(table.id, { name })} />
      <div className="field"><span>Forma</span><div className="segmented">
        {(Object.keys(shapeLabels) as TableShape[]).map((shape) => <button className={table.shape === shape ? 'active' : ''} key={shape} onClick={() => changeTableShape(table, shape, update)}>{shapeLabels[shape]}</button>)}
      </div></div>
      <div className="field"><span>Comensales</span><div className="stepper">
        <button onClick={() => update(table.id, { seats: Math.max(1, table.seats - 1) })}><Minus size={17} /></button>
        <strong><Users size={17} /> {table.seats}</strong>
        <button onClick={() => update(table.id, { seats: Math.min(16, table.seats + 1) })}><Plus size={17} /></button>
      </div></div>
      <Dimensions width={table.width} height={table.height} onChange={(patch) => update(table.id, patch)} />
      <label className="field"><span>Rotación</span><div className="range-row"><input type="range" min="-180" max="180" value={table.rotation} onChange={(event) => update(table.id, { rotation: Number(event.target.value) })} /><strong>{table.rotation}°</strong></div></label>
      <div className="field"><span>Estado de ejemplo</span><select value={table.status} onChange={(event) => update(table.id, { status: event.target.value as FloorTable['status'] })}>
        <option value="free">Libre</option><option value="occupied">Ocupada</option><option value="reserved">Reservada</option>
      </select></div>
      <button className="button button-secondary full-width" onClick={duplicate}><Copy size={17} /> Duplicar mesa</button>
      <JoinTablesControl table={table} />
    </>
  )
}

function FixtureInspector({ fixture }: { fixture: FloorFixture }) {
  const update = useFloorPlanStore((state) => state.updateFixture)
  const duplicate = useFloorPlanStore((state) => state.duplicateSelected)
  return (
    <>
      <InspectorHeader kicker="ELEMENTO ESTRUCTURAL" title={fixture.name} />
      <TextField label="Nombre" value={fixture.name} onChange={(name) => update(fixture.id, { name })} />
      <div className="field"><span>Tipo</span><div className="fixture-type"><strong>{fixtureLabels[fixture.kind]}</strong><small>Elemento del plano</small></div></div>
      <Dimensions width={fixture.width} height={fixture.height} onChange={(patch) => update(fixture.id, patch)} />
      <label className="field"><span>Rotación</span><div className="range-row"><input type="range" min="-180" max="180" value={fixture.rotation} onChange={(event) => update(fixture.id, { rotation: Number(event.target.value) })} /><strong>{fixture.rotation}°</strong></div></label>
      <button className="button button-secondary full-width" onClick={duplicate}><Copy size={17} /> Duplicar elemento</button>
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
      <div className="inspector-heading"><div><p className="panel-kicker">ESPACIO ACTIVO</p><h2>{space.name}</h2></div></div>
      <TextField label="Nombre del espacio" value={space.name} onChange={(name) => update({ name })} />
      <div className="field field-row room-dimensions">
        <label><span>Ancho real</span><div className="input-suffix"><input type="number" min="3" max="30" step="0.5" value={(space.roomWidth / PIXELS_PER_METER).toFixed(1)} onChange={(event) => update({ roomWidth: Number(event.target.value) * PIXELS_PER_METER })} /><span>m</span></div></label>
        <label><span>Fondo real</span><div className="input-suffix"><input type="number" min="3" max="30" step="0.5" value={(space.roomHeight / PIXELS_PER_METER).toFixed(1)} onChange={(event) => update({ roomHeight: Number(event.target.value) * PIXELS_PER_METER })} /><span>m</span></div></label>
      </div>
      <button className="room-edit-hint" onClick={() => useFloorPlanStore.getState().select({ type: 'space', id: space.id })}><Ruler size={16} /> Seleccionar perímetro para redimensionar</button>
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
      <div className="help-card inspector-help"><strong>Diseña el espacio real</strong><p>Añade paredes, puertas, columnas y barras desde el panel izquierdo. Todos los elementos se pueden mover, rotar y redimensionar.</p></div>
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
    <div><strong>Unión temporal</strong><small>No modifica el diseño original</small></div>
    {group ? <button className="button button-secondary full-width" onClick={() => ungroupTable(table.id)}>Separar grupo de {group.tableIds.length} mesas</button> : <div className="join-controls">
      <select value={targetId} onChange={(event) => setTargetId(event.target.value)}>{candidates.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
      <button disabled={!targetId} onClick={() => joinTables(table.id, targetId)}>Unir</button>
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
  return <button className="tool-button" onClick={onClick}><span className="tool-icon">{icon}</span><span>{label}</span><small>Añadir al plano</small></button>
}

export default App
