import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { FloorTable, TableShape } from '../types/floorPlan'

const initialTables: FloorTable[] = [
  { id: 'table-1', name: 'Mesa 01', shape: 'round', status: 'free', x: 120, y: 100, width: 92, height: 92, rotation: 0, seats: 4 },
  { id: 'table-2', name: 'Mesa 02', shape: 'square', status: 'occupied', x: 320, y: 92, width: 100, height: 100, rotation: 0, seats: 4 },
  { id: 'table-3', name: 'Mesa 03', shape: 'rectangle', status: 'reserved', x: 510, y: 100, width: 150, height: 88, rotation: 0, seats: 6 },
  { id: 'table-4', name: 'Mesa 04', shape: 'round', status: 'free', x: 180, y: 300, width: 112, height: 112, rotation: 0, seats: 5 },
  { id: 'table-5', name: 'Mesa 05', shape: 'rectangle', status: 'free', x: 430, y: 315, width: 170, height: 92, rotation: -8, seats: 8 },
]

interface FloorPlanState {
  tables: FloorTable[]
  selectedId: string | null
  history: FloorTable[][]
  future: FloorTable[][]
  selectTable: (id: string | null) => void
  addTable: (shape: TableShape) => void
  updateTable: (id: string, patch: Partial<FloorTable>, recordHistory?: boolean) => void
  removeSelected: () => void
  duplicateSelected: () => void
  undo: () => void
  redo: () => void
  resetPlan: () => void
}

const sizeForShape = (shape: TableShape) => shape === 'rectangle'
  ? { width: 150, height: 86, seats: 6 }
  : { width: 96, height: 96, seats: 4 }

export const useFloorPlanStore = create<FloorPlanState>()(
  persist(
    (set, get) => ({
      tables: initialTables,
      selectedId: null,
      history: [],
      future: [],
      selectTable: (id) => set({ selectedId: id }),
      addTable: (shape) => {
        const { tables } = get()
        const size = sizeForShape(shape)
        const nextNumber = tables.length + 1
        const table: FloorTable = {
          id: crypto.randomUUID(),
          name: `Mesa ${String(nextNumber).padStart(2, '0')}`,
          shape,
          status: 'free',
          x: 220 + (tables.length % 4) * 36,
          y: 180 + (tables.length % 3) * 42,
          rotation: 0,
          ...size,
        }
        set({ tables: [...tables, table], selectedId: table.id, history: [...get().history, tables], future: [] })
      },
      updateTable: (id, patch, recordHistory = true) => {
        const { tables, history } = get()
        set({
          tables: tables.map((table) => table.id === id ? { ...table, ...patch } : table),
          history: recordHistory ? [...history, tables] : history,
          future: recordHistory ? [] : get().future,
        })
      },
      removeSelected: () => {
        const { tables, selectedId, history } = get()
        if (!selectedId) return
        set({ tables: tables.filter((table) => table.id !== selectedId), selectedId: null, history: [...history, tables], future: [] })
      },
      duplicateSelected: () => {
        const { tables, selectedId, history } = get()
        const source = tables.find((table) => table.id === selectedId)
        if (!source) return
        const copy = { ...source, id: crypto.randomUUID(), name: `${source.name} copia`, x: source.x + 30, y: source.y + 30 }
        set({ tables: [...tables, copy], selectedId: copy.id, history: [...history, tables], future: [] })
      },
      undo: () => {
        const { tables, history, future } = get()
        const previous = history.at(-1)
        if (!previous) return
        set({ tables: previous, history: history.slice(0, -1), future: [tables, ...future], selectedId: null })
      },
      redo: () => {
        const { tables, history, future } = get()
        const next = future[0]
        if (!next) return
        set({ tables: next, history: [...history, tables], future: future.slice(1), selectedId: null })
      },
      resetPlan: () => {
        const { tables, history } = get()
        set({ tables: initialTables, selectedId: null, history: [...history, tables], future: [] })
      },
    }),
    { name: 'mesareal-floor-plan', partialize: ({ tables }) => ({ tables }) },
  ),
)
