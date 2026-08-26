export type TableShape = 'round' | 'square' | 'rectangle'
export type TableStatus = 'free' | 'occupied' | 'reserved'

export interface FloorTable {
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
