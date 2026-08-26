import {
  Armchair,
  CircleDot,
  Copy,
  Grid2X2,
  LayoutDashboard,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Square,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react'
import { FloorCanvas } from './components/FloorCanvas'
import { useFloorPlanStore } from './store/floorPlanStore'
import type { TableShape } from './types/floorPlan'
import './App.css'

const shapeLabels: Record<TableShape, string> = {
  round: 'Redonda',
  square: 'Cuadrada',
  rectangle: 'Rectangular',
}

function App() {
  const tables = useFloorPlanStore((state) => state.tables)
  const selectedId = useFloorPlanStore((state) => state.selectedId)
  const addTable = useFloorPlanStore((state) => state.addTable)
  const updateTable = useFloorPlanStore((state) => state.updateTable)
  const removeSelected = useFloorPlanStore((state) => state.removeSelected)
  const duplicateSelected = useFloorPlanStore((state) => state.duplicateSelected)
  const undo = useFloorPlanStore((state) => state.undo)
  const redo = useFloorPlanStore((state) => state.redo)
  const resetPlan = useFloorPlanStore((state) => state.resetPlan)
  const canUndo = useFloorPlanStore((state) => state.history.length > 0)
  const canRedo = useFloorPlanStore((state) => state.future.length > 0)
  const selectedTable = tables.find((table) => table.id === selectedId)

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><LayoutDashboard size={19} /></div>
          <div>
            <strong>MesaReal</strong>
            <span>Editor de espacios</span>
          </div>
        </div>

        <div className="venue-switcher">
          <span className="eyebrow">LOCAL</span>
          <strong>La Esquina · Madrid</strong>
        </div>

        <div className="topbar-actions">
          <div className="save-state"><Save size={15} /> Guardado automático</div>
          <button className="button button-primary">Vista de servicio</button>
        </div>
      </header>

      <main className="workspace">
        <aside className="left-panel">
          <section>
            <p className="panel-kicker">ESPACIOS</p>
            <button className="space-card active">
              <span className="space-icon"><Grid2X2 size={18} /></span>
              <span><strong>Salón principal</strong><small>{tables.length} mesas · 86 m²</small></span>
            </button>
            <button className="space-card muted">
              <span className="space-icon"><Plus size={18} /></span>
              <span><strong>Crear otro espacio</strong><small>Terraza, barra, planta…</small></span>
            </button>
          </section>

          <section>
            <p className="panel-kicker">AÑADIR AL PLANO</p>
            <div className="tool-grid">
              <ToolButton icon={<CircleDot size={20} />} label="Redonda" onClick={() => addTable('round')} />
              <ToolButton icon={<Square size={20} />} label="Cuadrada" onClick={() => addTable('square')} />
              <ToolButton icon={<Armchair size={20} />} label="Rectangular" onClick={() => addTable('rectangle')} />
            </div>
          </section>

          <section className="help-card">
            <strong>Consejo</strong>
            <p>Arrastra una mesa para colocarla. Usa los tiradores para cambiar su tamaño y rotación.</p>
          </section>
        </aside>

        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div>
              <span className="breadcrumb">La Esquina /</span>
              <strong> Salón principal</strong>
            </div>
            <div className="history-actions">
              <button aria-label="Deshacer" disabled={!canUndo} onClick={undo}><Undo2 size={18} /></button>
              <button aria-label="Rehacer" disabled={!canRedo} onClick={redo}><Redo2 size={18} /></button>
              <span className="divider" />
              <button className="reset-button" onClick={resetPlan}><RotateCcw size={16} /> Restablecer</button>
            </div>
          </div>
          <FloorCanvas />
          <div className="canvas-status">
            <span><i className="status-dot free" /> Libre</span>
            <span><i className="status-dot occupied" /> Ocupada</span>
            <span><i className="status-dot reserved" /> Reservada</span>
          </div>
        </section>

        <aside className="right-panel">
          {selectedTable ? (
            <>
              <div className="inspector-heading">
                <div><p className="panel-kicker">SELECCIÓN</p><h2>{selectedTable.name}</h2></div>
                <button className="icon-button danger" aria-label="Eliminar mesa" onClick={removeSelected}><Trash2 size={18} /></button>
              </div>

              <label className="field">
                <span>Nombre</span>
                <input value={selectedTable.name} onChange={(event) => updateTable(selectedTable.id, { name: event.target.value })} />
              </label>

              <div className="field">
                <span>Forma</span>
                <div className="segmented">
                  {(Object.keys(shapeLabels) as TableShape[]).map((shape) => (
                    <button
                      className={selectedTable.shape === shape ? 'active' : ''}
                      key={shape}
                      onClick={() => updateTable(selectedTable.id, { shape })}
                    >
                      {shapeLabels[shape]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span>Comensales</span>
                <div className="stepper">
                  <button onClick={() => updateTable(selectedTable.id, { seats: Math.max(1, selectedTable.seats - 1) })}><Minus size={17} /></button>
                  <strong><Users size={17} /> {selectedTable.seats}</strong>
                  <button onClick={() => updateTable(selectedTable.id, { seats: Math.min(16, selectedTable.seats + 1) })}><Plus size={17} /></button>
                </div>
              </div>

              <div className="field field-row">
                <label><span>Ancho</span><input type="number" value={Math.round(selectedTable.width)} onChange={(event) => updateTable(selectedTable.id, { width: Number(event.target.value) })} /></label>
                <label><span>Alto</span><input type="number" value={Math.round(selectedTable.height)} onChange={(event) => updateTable(selectedTable.id, { height: Number(event.target.value) })} /></label>
              </div>

              <div className="field">
                <span>Estado de ejemplo</span>
                <select value={selectedTable.status} onChange={(event) => updateTable(selectedTable.id, { status: event.target.value as typeof selectedTable.status })}>
                  <option value="free">Libre</option>
                  <option value="occupied">Ocupada</option>
                  <option value="reserved">Reservada</option>
                </select>
              </div>

              <button className="button button-secondary full-width" onClick={duplicateSelected}><Copy size={17} /> Duplicar mesa</button>
            </>
          ) : (
            <div className="empty-inspector">
              <div className="empty-icon"><Armchair size={28} /></div>
              <h2>Nada seleccionado</h2>
              <p>Selecciona una mesa para editar su nombre, forma, capacidad y estado.</p>
            </div>
          )}
        </aside>
      </main>
    </div>
  )
}

function ToolButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button className="tool-button" onClick={onClick}>{icon}<span>{label}</span></button>
}

export default App
