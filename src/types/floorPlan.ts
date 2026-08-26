export type TableShape = 'round' | 'oval' | 'square' | 'rectangle'
export type TableStatus = 'free' | 'occupied' | 'reserved'
export type FixtureKind = 'wall' | 'door' | 'window' | 'column' | 'bar' | 'restricted'
export type OutlinePreset = 'rectangle' | 'l-shape' | 'u-shape' | 'trapezoid' | 'cut-corner'
export type LayerId = 'furniture' | 'structure' | 'restricted'

export interface FloorPoint { x: number; y: number }

export interface FloorTable {
  entityType: 'table'
  id: string
  name: string
  shape: TableShape
  status: TableStatus
  x: number
  y: number
  width: number
  height: number
  rotation: number
  seats: number
}

export interface FloorFixture {
  entityType: 'fixture'
  id: string
  name: string
  kind: FixtureKind
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

export interface FloorSpace {
  id: string
  name: string
  roomWidth: number
  roomHeight: number
  outlineMode: 'rectangle' | 'custom'
  outline: FloorPoint[]
  tables: FloorTable[]
  fixtures: FloorFixture[]
  tableGroups: Array<{ id: string; tableIds: string[] }>
}

export type FloorSelection =
  | { type: 'table'; id: string }
  | { type: 'fixture'; id: string }
  | { type: 'space'; id: string }
  | null
