import { useState } from 'react'
import { ClipboardList, LayoutGrid, UtensilsCrossed } from 'lucide-react'
import { liveTables, pendingOrderLines } from '../../domain/index.ts'
import { useMediaQuery } from '../../hooks/useMediaQuery.ts'
import { useNow } from '../../hooks/useNow.ts'
import { addProduct } from '../../store/actions.ts'
import { useVenue } from '../../store/venueStore.ts'
import type { TableStatus } from '../../types/floorPlan.ts'
import { Catalog } from './Catalog.tsx'
import { Receipt } from './Receipt.tsx'
import { TableRail } from './TableRail.tsx'
import { TicketPanel } from './TicketPanel.tsx'
import './ServiceView.css'

type MobilePane = 'tables' | 'ticket' | 'menu'

/**
 * Sala: tables, the open bill and the menu side by side on a tablet; on a phone the same three
 * panels become tabs, so a waiter can take orders at the table ("comandero").
 */
export function ServiceView() {
  const spaces = useVenue((venue) => venue.floor.spaces)
  const service = useVenue((venue) => venue.service)
  const now = useNow()
  const compact = useMediaQuery('(max-width: 980px)')
  const [spaceId, setSpaceId] = useState(spaces[0]?.id ?? '')
  const [filter, setFilter] = useState<'all' | TableStatus>('all')
  const [selectedId, setSelectedId] = useState<string>()
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [editingLineId, setEditingLineId] = useState<string | null>(null)
  const [pane, setPane] = useState<MobilePane>('tables')

  const space = spaces.find((item) => item.id === spaceId) ?? spaces[0]
  const allLive = liveTables({ service }, spaces.flatMap((item) => item.tables), now)
  const spaceTables = allLive.filter((entry) => space?.tables.some((table) => table.id === entry.table.id))
  const selected = allLive.find((entry) => entry.table.id === selectedId) ?? spaceTables.find((entry) => entry.order) ?? spaceTables[0]

  const selectTable = (tableId: string) => {
    const owner = spaces.find((item) => item.tables.some((table) => table.id === tableId))
    if (owner) setSpaceId(owner.id)
    setSelectedId(tableId)
    setPaymentOpen(false)
    setEditingLineId(null)
    if (compact) setPane('ticket')
  }

  const unsent = selected?.order ? pendingOrderLines(selected.order, service.kitchenTickets).reduce((sum, line) => sum + line.quantity, 0) : 0

  const add = (productId: string) => {
    if (!selected) return
    const covers = selected.order?.covers ?? selected.table.seats
    const lineId = addProduct(selected.table.id, productId, covers)
    const product = service.products.find((item) => item.id === productId)
    if (lineId && (product?.modifiers?.length || product?.allergens?.length) && !compact) setEditingLineId(lineId)
  }

  if (!space) return <main className="service-shell"><p className="empty-ticket">Este local no tiene espacios todavía.</p></main>

  return <main className={`service-shell ${compact ? `compact pane-${pane}` : ''}`}>
    <div className="service-layout">
      <TableRail spaces={spaces} spaceId={space.id} onSpace={setSpaceId} tables={spaceTables} filter={filter} onFilter={setFilter}
        selectedId={selected?.table.id} onSelect={selectTable} products={service.products} now={now} />
      {selected
        ? <TicketPanel entry={selected} tables={spaceTables} products={service.products} tickets={service.kitchenTickets} now={now}
          paymentOpen={paymentOpen} onPaymentOpen={setPaymentOpen} editingLineId={editingLineId} onEditLine={setEditingLineId}
          onShowReceipt={() => setReceiptOpen(true)} onSelectTable={selectTable} />
        : <section className="ticket-panel"><div className="empty-ticket"><h2>No hay mesas en este espacio</h2></div></section>}
      <Catalog products={service.products} canOrder={!!selected} onAdd={add} />
    </div>
    {compact && <nav className="mobile-tabs" aria-label="Comandero">
      <button className={pane === 'tables' ? 'active' : ''} onClick={() => setPane('tables')}><LayoutGrid size={20} />Mesas</button>
      <button className={pane === 'ticket' ? 'active' : ''} onClick={() => setPane('ticket')}><ClipboardList size={20} /><span>{selected?.table.name ?? 'Cuenta'}{unsent > 0 && <span className="tab-count" aria-label={`${unsent} sin marchar`}>{unsent}</span>}</span></button>
      <button className={pane === 'menu' ? 'active' : ''} onClick={() => setPane('menu')} disabled={!selected}><UtensilsCrossed size={20} />Carta</button>
    </nav>}
    {receiptOpen && selected?.order && <Receipt order={selected.order} tableName={selected.table.name} products={service.products} onClose={() => setReceiptOpen(false)} />}
  </main>
}
