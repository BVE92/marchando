import { useEffect, useState } from 'react'
import { useServiceStore } from '../store/serviceStore'
import type { FloorSpace } from '../types/floorPlan'
import type { KitchenTicket, KitchenTicketStatus, Product, TableOrder } from '../types/service'
import './KitchenView.css'

type Station = KitchenTicket['station']
type ActiveStatus = 'sent' | 'preparing' | 'ready'

const columns: Array<{ id: ActiveStatus; label: string; action: string }> = [
  { id: 'sent', label: 'Nuevas', action: 'Marchar' },
  { id: 'preparing', label: 'Marchando', action: 'Al pase' },
  { id: 'ready', label: 'Pase', action: 'Servida' },
]

const nextStatus: Record<ActiveStatus, KitchenTicketStatus> = { sent: 'preparing', preparing: 'ready', ready: 'served' }

/** Minutes after which a ticket turns amber, then red. */
const WAIT_WARNING = 10
const WAIT_LATE = 20
const CLOCK_TICK_MS = 30_000

const stationTitles: Record<Station, string> = { kitchen: 'Cocina', bar: 'Barra' }

function minutesSince(iso: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export function KitchenView({ space, station }: { space: FloorSpace; station: Station }) {
  const orders = useServiceStore((state) => state.orders)
  const kitchenTickets = useServiceStore((state) => state.kitchenTickets)
  const products = useServiceStore((state) => state.products)
  const setKitchenTicketStatus = useServiceStore((state) => state.setKitchenTicketStatus)
  const now = useNow(CLOCK_TICK_MS)

  const tickets = kitchenTickets
    .filter((ticket) => ticket.station === station && ticket.status !== 'served')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const pending = tickets.filter((ticket) => ticket.status !== 'ready')
  const late = pending.filter((ticket) => minutesSince(ticket.createdAt, now) >= WAIT_LATE).length
  const oldest = pending.length ? minutesSince(pending[0].createdAt, now) : 0
  const clock = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(now)

  return <main className="kds">
    <header className="kds-bar">
      <h1>{stationTitles[station]}</h1>
      <span className="kds-stat"><strong>{pending.length}</strong> en marcha</span>
      {pending.length > 0 && <span className="kds-stat"><strong>{oldest}′</strong> la más antigua</span>}
      {late > 0 && <span className="kds-stat late"><strong>{late}</strong> con retraso</span>}
      <span className="kds-clock">{clock}</span>
    </header>

    <section className="kds-board">
      {columns.map((column) => {
        const columnTickets = tickets.filter((ticket) => ticket.status === column.id)
        return <div className={`kds-column ${column.id}`} key={column.id}>
          <h2>{column.label}<span>{columnTickets.length}</span></h2>
          <div className="kds-tickets">
            {columnTickets.map((ticket) => <TicketCard
              key={ticket.id}
              ticket={ticket}
              order={orders.find((order) => order.id === ticket.orderId)}
              tableName={space.tables.find((item) => item.id === ticket.tableId)?.name}
              products={products}
              wait={minutesSince(ticket.createdAt, now)}
              actionLabel={column.action}
              onAdvance={() => setKitchenTicketStatus(ticket.id, nextStatus[column.id])}
            />)}
            {!columnTickets.length && <p className="kds-empty">—</p>}
          </div>
        </div>
      })}
    </section>
  </main>
}

type TicketCardProps = {
  ticket: KitchenTicket
  order?: TableOrder
  tableName?: string
  products: Product[]
  wait: number
  actionLabel: string
  onAdvance: () => void
}

function TicketCard({ ticket, order, tableName, products, wait, actionLabel, onAdvance }: TicketCardProps) {
  const urgency = ticket.status === 'ready' ? 'ready' : wait >= WAIT_LATE ? 'late' : wait >= WAIT_WARNING ? 'warn' : 'ok'
  const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(ticket.createdAt))
  return <article className={`kds-ticket ${urgency}`}>
    <header>
      <strong>{tableName ?? 'Mesa'}</strong>
      <span className="kds-wait">{wait}′</span>
    </header>
    <div className="kds-ticket-meta">
      <span>Ronda {ticket.round}</span>
      {order && <span>{order.covers} pax</span>}
      <span>{time}</span>
    </div>
    <ul className="kds-lines">
      {ticket.lines.map((line) => {
        const product = products.find((item) => item.id === line.productId)
        const extras = [...line.modifiers.map((modifier) => modifier.name), line.note].filter(Boolean)
        return <li key={line.id}>
          <b>{line.quantity}</b>
          <span>{product?.name ?? line.productId}{extras.length > 0 && <em>{extras.join(' · ')}</em>}</span>
        </li>
      })}
    </ul>
    {ticket.notes && <p className="kds-note">{ticket.notes}</p>}
    <button className="kds-advance" onClick={onAdvance}>{actionLabel}</button>
  </article>
}
