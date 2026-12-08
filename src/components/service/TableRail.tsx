import type { LiveTable } from '../../domain/index.ts'
import { orderRemaining } from '../../domain/index.ts'
import type { FloorSpace, TableStatus } from '../../types/floorPlan.ts'
import type { Product } from '../../types/service.ts'
import { elapsedLabel, money, statusLabels, tableNumber, timeOf } from './format.ts'

type Filter = 'all' | TableStatus

type Props = {
  spaces: FloorSpace[]
  spaceId: string
  onSpace: (id: string) => void
  tables: LiveTable[]
  filter: Filter
  onFilter: (filter: Filter) => void
  selectedId?: string
  onSelect: (tableId: string) => void
  products: Product[]
  now: number
}

const filters: Array<[Filter, string]> = [['all', 'Todas'], ['free', 'Libres'], ['occupied', 'Ocupadas'], ['reserved', 'Reserv.']]

export function TableRail({ spaces, spaceId, onSpace, tables, filter, onFilter, selectedId, onSelect, products, now }: Props) {
  const busy = tables.filter((entry) => entry.order)
  const covers = busy.reduce((sum, entry) => sum + (entry.order?.covers ?? 0), 0)
  const visible = tables.filter((entry) => filter === 'all' || entry.status === filter)
  return <aside className="table-rail">
    <header className="rail-head">
      <h2>Mesas</h2>
      <p>{busy.length} de {tables.length} ocupadas · {covers} pax</p>
    </header>
    {spaces.length > 1 && <div className="seg rail-spaces">
      {spaces.map((space) => <button key={space.id} className={space.id === spaceId ? 'active' : ''} onClick={() => onSpace(space.id)}>{space.name}</button>)}
    </div>}
    <div className="seg rail-filter">
      {filters.map(([id, label]) => <button key={id} className={filter === id ? 'active' : ''} onClick={() => onFilter(id)}>{label}</button>)}
    </div>
    <div className="table-grid">
      {visible.map((entry) => <TableTile key={entry.table.id} entry={entry} selected={entry.table.id === selectedId} onSelect={onSelect} products={products} now={now} />)}
    </div>
  </aside>
}

function TableTile({ entry, selected, onSelect, products, now }: { entry: LiveTable; selected: boolean; onSelect: (id: string) => void; products: Product[]; now: number }) {
  const { table, status, order, booking } = entry
  const info = order ? elapsedLabel(order.openedAt, now) : booking ? `Reserva ${timeOf(booking.time)}` : statusLabels[status]
  const flag = entry.hasReadyDishes ? 'Pase' : entry.hasHeldCourse && order?.status === 'served' ? 'Marchar' : undefined
  return <button
    className={`table-tile ${status} ${selected ? 'selected' : ''} ${entry.hasReadyDishes ? 'has-ready' : ''}`}
    aria-label={`${table.name}, ${statusLabels[status]}${flag ? `, ${flag}` : ''}`}
    aria-pressed={selected}
    onClick={() => onSelect(table.id)}
  >
    <span className="tile-number">{tableNumber(table.name)}</span>
    <span className="tile-seats">{order?.covers ?? table.seats} pax</span>
    <span className="tile-info">{info}</span>
    {order && <span className="tile-total">{money.format(orderRemaining(order, products))}</span>}
    {flag && <span className={`tile-flag ${flag === 'Pase' ? 'ready' : 'held'}`}>{flag}</span>}
  </button>
}
