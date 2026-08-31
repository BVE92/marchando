import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { FixtureKind, FloorFixture, FloorPoint, FloorSelection, FloorSpace, FloorTable, LayerId, OutlinePreset, TableShape } from '../types/floorPlan'

const initialSpaces: FloorSpace[] = [
  {
    id: 'space-main',
    name: 'Salón principal',
    roomWidth: 576,
    roomHeight: 432,
    outlineMode: 'rectangle',
    outline: [],
    tables: [
      { entityType: 'table', id: 'table-1', name: 'Mesa 01', shape: 'round', status: 'free', x: 100, y: 125, width: 92, height: 92, rotation: 0, seats: 4 },
      { entityType: 'table', id: 'table-2', name: 'Mesa 02', shape: 'square', status: 'occupied', x: 270, y: 120, width: 100, height: 100, rotation: 0, seats: 4 },
      { entityType: 'table', id: 'table-3', name: 'Mesa 03', shape: 'rectangle', status: 'reserved', x: 420, y: 130, width: 140, height: 88, rotation: 0, seats: 6 },
      { entityType: 'table', id: 'table-4', name: 'Mesa 04', shape: 'round', status: 'free', x: 145, y: 305, width: 104, height: 104, rotation: 0, seats: 5 },
      { entityType: 'table', id: 'table-5', name: 'Mesa 05', shape: 'rectangle', status: 'free', x: 350, y: 315, width: 160, height: 92, rotation: -5, seats: 8 },
    ],
    fixtures: [
      { entityType: 'fixture', id: 'fixture-bar', name: 'Barra principal', kind: 'bar', x: 420, y: 62, width: 140, height: 44, rotation: 0 },
      { entityType: 'fixture', id: 'fixture-door', name: 'Entrada', kind: 'door', x: 44, y: 235, width: 72, height: 12, rotation: 90 },
    ],
    tableGroups: [],
  },
]

type Snapshot = FloorSpace[]

interface FloorPlanState {
  spaces: FloorSpace[]
  activeSpaceId: string
  selection: FloorSelection
  history: Snapshot[]
  future: Snapshot[]
  layerVisibility: Record<LayerId, boolean>
  layerLocked: Record<LayerId, boolean>
  setActiveSpace: (id: string) => void
  addSpace: () => void
  updateActiveSpace: (patch: Partial<Pick<FloorSpace, 'name' | 'roomWidth' | 'roomHeight'>>) => void
  makeCustomOutline: () => void
  updateOutlinePoint: (index: number, point: FloorPoint) => void
  addOutlinePoint: () => void
  removeOutlinePoint: (index: number) => void
  applyOutlinePreset: (preset: OutlinePreset) => void
  resetOutline: () => void
  toggleLayerVisibility: (layer: LayerId) => void
  toggleLayerLocked: (layer: LayerId) => void
  select: (selection: FloorSelection) => void
  addTable: (shape: TableShape) => void
  addFixture: (kind: FixtureKind) => void
  updateTable: (id: string, patch: Partial<FloorTable>, recordHistory?: boolean) => void
  updateFixture: (id: string, patch: Partial<FloorFixture>, recordHistory?: boolean) => void
  removeSelected: () => void
  duplicateSelected: () => void
  joinTables: (firstId: string, secondId: string) => void
  ungroupTable: (tableId: string) => void
  undo: () => void
  redo: () => void
  resetPlan: () => void
}

const tableSize = (shape: TableShape) => shape === 'rectangle'
  ? { width: 150, height: 86, seats: 6 }
  : shape === 'oval'
    ? { width: 132, height: 92, seats: 6 }
  : { width: 96, height: 96, seats: 4 }

const fixtureDefaults: Record<FixtureKind, Pick<FloorFixture, 'name' | 'width' | 'height'>> = {
  wall: { name: 'Pared', width: 180, height: 12 },
  door: { name: 'Puerta', width: 78, height: 12 },
  window: { name: 'Ventana', width: 96, height: 8 },
  column: { name: 'Columna', width: 42, height: 42 },
  bar: { name: 'Barra', width: 170, height: 54 },
  restricted: { name: 'Zona no transitable', width: 150, height: 90 },
}

const updateSpace = (spaces: FloorSpace[], id: string, updater: (space: FloorSpace) => FloorSpace) =>
  spaces.map((space) => space.id === id ? updater(space) : space)

export const useFloorPlanStore = create<FloorPlanState>()(
  persist(
    (set, get) => ({
      spaces: initialSpaces,
      activeSpaceId: initialSpaces[0].id,
      selection: null,
      history: [],
      future: [],
      layerVisibility: { furniture: true, structure: true, restricted: true },
      layerLocked: { furniture: false, structure: false, restricted: false },
      setActiveSpace: (id) => set({ activeSpaceId: id, selection: null }),
      addSpace: () => {
        const { spaces } = get()
        const nextNumber = spaces.length
        const space: FloorSpace = {
          id: crypto.randomUUID(),
          name: nextNumber === 1 ? 'Terraza' : `Espacio ${nextNumber + 1}`,
          roomWidth: 480,
          roomHeight: 336,
          outlineMode: 'rectangle',
          outline: [],
          tables: [],
          fixtures: [],
          tableGroups: [],
        }
        set({ spaces: [...spaces, space], activeSpaceId: space.id, selection: null, history: [...get().history, spaces], future: [] })
      },
      updateActiveSpace: (patch) => {
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => {
          const nextWidth = patch.roomWidth ?? space.roomWidth
          const nextHeight = patch.roomHeight ?? space.roomHeight
          const outline = space.outlineMode === 'custom' && (patch.roomWidth || patch.roomHeight)
            ? space.outline.map((point) => ({ x: point.x * (nextWidth / space.roomWidth), y: point.y * (nextHeight / space.roomHeight) }))
            : space.outline
          return { ...space, ...patch, outline }
        }), history: [...history, spaces], future: [] })
      },
      makeCustomOutline: () => {
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, outlineMode: 'custom', outline: [
          { x: 0, y: 0 }, { x: space.roomWidth, y: 0 }, { x: space.roomWidth, y: space.roomHeight }, { x: 0, y: space.roomHeight },
        ] })), history: [...history, spaces], future: [] })
      },
      updateOutlinePoint: (index, point) => {
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, outline: space.outline.map((item, itemIndex) => itemIndex === index ? point : item) })), history: [...history, spaces], future: [] })
      },
      addOutlinePoint: () => {
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => {
          if (space.outline.length < 2) return space
          let longestIndex = 0; let longestDistance = 0
          space.outline.forEach((point, index) => {
            const next = space.outline[(index + 1) % space.outline.length]
            const distance = Math.hypot(next.x - point.x, next.y - point.y)
            if (distance > longestDistance) { longestDistance = distance; longestIndex = index }
          })
          const start = space.outline[longestIndex]; const end = space.outline[(longestIndex + 1) % space.outline.length]
          const outline = [...space.outline]
          outline.splice(longestIndex + 1, 0, { x: Math.round((start.x + end.x) / 2), y: Math.round((start.y + end.y) / 2) })
          return { ...space, outline }
        }), history: [...history, spaces], future: [] })
      },
      removeOutlinePoint: (index) => {
        const { spaces, activeSpaceId, history } = get()
        const active = spaces.find((space) => space.id === activeSpaceId)
        if (!active || active.outline.length <= 3) return
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, outline: space.outline.filter((_, itemIndex) => itemIndex !== index) })), history: [...history, spaces], future: [] })
      },
      applyOutlinePreset: (preset) => {
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => {
          if (preset === 'rectangle') return { ...space, outlineMode: 'rectangle', outline: [] }
          const w = space.roomWidth; const h = space.roomHeight
          const presets: Record<Exclude<OutlinePreset, 'rectangle'>, FloorPoint[]> = {
            'l-shape': [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h * .48 }, { x: w * .58, y: h * .48 }, { x: w * .58, y: h }, { x: 0, y: h }],
            'u-shape': [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: w * .72, y: h }, { x: w * .72, y: h * .42 }, { x: w * .28, y: h * .42 }, { x: w * .28, y: h }, { x: 0, y: h }],
            trapezoid: [{ x: w * .14, y: 0 }, { x: w * .86, y: 0 }, { x: w, y: h }, { x: 0, y: h }],
            'cut-corner': [{ x: w * .18, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }, { x: 0, y: h * .18 }],
          }
          return { ...space, outlineMode: 'custom', outline: presets[preset].map((point) => ({ x: Math.round(point.x / 24) * 24, y: Math.round(point.y / 24) * 24 })) }
        }), selection: { type: 'space', id: activeSpaceId }, history: [...history, spaces], future: [] })
      },
      resetOutline: () => {
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, outlineMode: 'rectangle', outline: [] })), history: [...history, spaces], future: [] })
      },
      toggleLayerVisibility: (layer) => set({ layerVisibility: { ...get().layerVisibility, [layer]: !get().layerVisibility[layer] } }),
      toggleLayerLocked: (layer) => set({ layerLocked: { ...get().layerLocked, [layer]: !get().layerLocked[layer] } }),
      select: (selection) => set({ selection }),
      addTable: (shape) => {
        const { spaces, activeSpaceId, history } = get()
        const active = spaces.find((space) => space.id === activeSpaceId)
        if (!active) return
        const size = tableSize(shape)
        const table: FloorTable = {
          entityType: 'table', id: crypto.randomUUID(), name: `Mesa ${String(active.tables.length + 1).padStart(2, '0')}`,
          shape, status: 'free', x: 200 + (active.tables.length % 5) * 28, y: 170 + (active.tables.length % 4) * 34, rotation: 0, ...size,
        }
        set({
          spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, tables: [...space.tables, table] })),
          selection: { type: 'table', id: table.id }, history: [...history, spaces], future: [],
        })
      },
      addFixture: (kind) => {
        const { spaces, activeSpaceId, history } = get()
        const defaults = fixtureDefaults[kind]
        const fixture: FloorFixture = {
          entityType: 'fixture', id: crypto.randomUUID(), kind, ...defaults,
          x: 245 + Math.round(Math.random() * 90), y: 205 + Math.round(Math.random() * 70), rotation: 0,
        }
        set({
          spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, fixtures: [...space.fixtures, fixture] })),
          selection: { type: 'fixture', id: fixture.id }, history: [...history, spaces], future: [],
        })
      },
      updateTable: (id, patch, recordHistory = true) => {
        const { spaces, activeSpaceId, history, future } = get()
        set({
          spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, tables: space.tables.map((table) => {
            if (table.id !== id) return table
            const next = { ...table, ...patch }
            if ('width' in patch || 'height' in patch) {
              const isProportional = Math.abs(next.width - next.height) <= 4
              next.shape = next.shape === 'round' || next.shape === 'oval'
                ? (isProportional ? 'round' : 'oval')
                : (isProportional ? 'square' : 'rectangle')
            }
            return next
          }) })),
          history: recordHistory ? [...history, spaces] : history, future: recordHistory ? [] : future,
        })
      },
      updateFixture: (id, patch, recordHistory = true) => {
        const { spaces, activeSpaceId, history, future } = get()
        set({
          spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, fixtures: space.fixtures.map((fixture) => fixture.id === id ? { ...fixture, ...patch } : fixture) })),
          history: recordHistory ? [...history, spaces] : history, future: recordHistory ? [] : future,
        })
      },
      removeSelected: () => {
        const { spaces, activeSpaceId, selection, history } = get()
        if (!selection) return
        set({
          spaces: updateSpace(spaces, activeSpaceId, (space) => selection.type === 'table'
            ? { ...space, tables: space.tables.filter((item) => item.id !== selection.id), tableGroups: space.tableGroups.filter((group) => !group.tableIds.includes(selection.id)) }
            : { ...space, fixtures: space.fixtures.filter((item) => item.id !== selection.id) }),
          selection: null, history: [...history, spaces], future: [],
        })
      },
      duplicateSelected: () => {
        const { spaces, activeSpaceId, selection, history } = get()
        if (!selection) return
        const active = spaces.find((space) => space.id === activeSpaceId)
        if (!active) return
        if (selection.type === 'table') {
          const source = active.tables.find((item) => item.id === selection.id)
          if (!source) return
          const copy = { ...source, id: crypto.randomUUID(), name: `${source.name} copia`, x: source.x + 30, y: source.y + 30 }
          set({ spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, tables: [...space.tables, copy] })), selection: { type: 'table', id: copy.id }, history: [...history, spaces], future: [] })
        } else {
          const source = active.fixtures.find((item) => item.id === selection.id)
          if (!source) return
          const copy = { ...source, id: crypto.randomUUID(), name: `${source.name} copia`, x: source.x + 24, y: source.y + 24 }
          set({ spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, fixtures: [...space.fixtures, copy] })), selection: { type: 'fixture', id: copy.id }, history: [...history, spaces], future: [] })
        }
      },
      joinTables: (firstId, secondId) => {
        if (firstId === secondId) return
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => {
          const existing = space.tableGroups.find((group) => group.tableIds.includes(firstId) || group.tableIds.includes(secondId))
          if (existing) return { ...space, tableGroups: space.tableGroups.map((group) => group.id === existing.id ? { ...group, tableIds: [...new Set([...group.tableIds, firstId, secondId])] } : group) }
          return { ...space, tableGroups: [...space.tableGroups, { id: crypto.randomUUID(), tableIds: [firstId, secondId] }] }
        }), history: [...history, spaces], future: [] })
      },
      ungroupTable: (tableId) => {
        const { spaces, activeSpaceId, history } = get()
        set({ spaces: updateSpace(spaces, activeSpaceId, (space) => ({ ...space, tableGroups: space.tableGroups.filter((group) => !group.tableIds.includes(tableId)) })), history: [...history, spaces], future: [] })
      },
      undo: () => {
        const { spaces, history, future } = get()
        const previous = history.at(-1)
        if (!previous) return
        set({ spaces: previous, history: history.slice(0, -1), future: [spaces, ...future], selection: null })
      },
      redo: () => {
        const { spaces, history, future } = get()
        const next = future[0]
        if (!next) return
        set({ spaces: next, history: [...history, spaces], future: future.slice(1), selection: null })
      },
      resetPlan: () => {
        const { spaces, history } = get()
        set({ spaces: initialSpaces, activeSpaceId: initialSpaces[0].id, selection: null, history: [...history, spaces], future: [], layerVisibility: { furniture: true, structure: true, restricted: true }, layerLocked: { furniture: false, structure: false, restricted: false } })
      },
    }),
    { name: 'marchando-floor-plan-v1', partialize: ({ spaces, activeSpaceId, layerVisibility, layerLocked }) => ({ spaces, activeSpaceId, layerVisibility, layerLocked }) },
  ),
)
