import { useMemo, useState } from 'react'
import { BellRing, ChefHat, CheckCircle2, Clock3, Coffee, Flame, Timer, Utensils } from 'lucide-react'
import { useServiceStore } from '../store/serviceStore'
import type { FloorSpace } from '../types/floorPlan'
import type { KitchenTicket, KitchenTicketStatus, TableOrder } from '../types/service'
import './KitchenView.css'

const kitchenStatuses: Array<{ id: 'sent' | 'preparing' | 'ready'; label: string; caption: string }> = [
  { id: 'sent', label: 'Pendientes', caption: 'Por aceptar' },
  { id: 'preparing', label: 'En preparación', caption: 'Elaborando ahora' },
  { id: 'ready', label: 'Listas', caption: 'Esperando salida' },
]

function minutesSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
}

export function KitchenView({ space }: { space: FloorSpace }) {
  const orders = useServiceStore((state) => state.orders)
  const kitchenTickets = useServiceStore((state) => state.kitchenTickets)
  const products = useServiceStore((state) => state.products)
  const setKitchenTicketStatus = useServiceStore((state) => state.setKitchenTicketStatus)
  const [station, setStation] = useState<'all' | 'kitchen' | 'bar'>('all')

  const activeTickets = kitchenTickets.filter((ticket) => ['sent', 'preparing', 'ready'].includes(ticket.status))
  const stationTickets = useMemo(() => activeTickets.filter((ticket) => station === 'all' || ticket.station === station), [activeTickets, station])
  const averageWait = activeTickets.length ? Math.round(activeTickets.reduce((sum, ticket) => sum + minutesSince(ticket.createdAt), 0) / activeTickets.length) : 0
  const delayed = activeTickets.filter((ticket) => minutesSince(ticket.createdAt) >= 25 && ticket.status !== 'ready').length

  return <main className="kitchen-shell">
    <header className="kitchen-command">
      <div className="kitchen-title"><span><ChefHat size={22} /></span><div><small>PANTALLA DE PRODUCCIÓN</small><h1>Cocina · {space.name}</h1><p>Actualización de comandas en tiempo real</p></div></div>
      <div className="station-switch">
        <button className={station === 'all' ? 'active' : ''} onClick={() => setStation('all')}><Utensils size={15} /> Todo</button>
        <button className={station === 'kitchen' ? 'active' : ''} onClick={() => setStation('kitchen')}><Flame size={15} /> Cocina</button>
        <button className={station === 'bar' ? 'active' : ''} onClick={() => setStation('bar')}><Coffee size={15} /> Barra</button>
      </div>
      <div className="kitchen-metrics">
        <KitchenMetric label="Comandas activas" value={String(activeTickets.length)} icon={<BellRing size={17} />} />
        <KitchenMetric label="Espera media" value={`${averageWait} min`} icon={<Timer size={17} />} />
        <KitchenMetric label="Con demora" value={String(delayed)} icon={<Clock3 size={17} />} alert={delayed > 0} />
      </div>
    </header>

    <section className="kitchen-board">
      {kitchenStatuses.map((column) => {
        const columnTickets = stationTickets.filter((ticket) => ticket.status === column.id)
        return <div className={`kitchen-column ${column.id}`} key={column.id}>
          <header><div><span className="column-status-dot" /><h2>{column.label}</h2><small>{column.caption}</small></div><strong>{columnTickets.length}</strong></header>
          <div className="kitchen-card-list">
            {columnTickets.map((ticket) => <KitchenCard key={ticket.id} ticket={ticket} order={orders.find((order) => order.id === ticket.orderId)} space={space} advance={(status) => setKitchenTicketStatus(ticket.id, status)} products={products} />)}
            {!columnTickets.length && <div className="empty-kitchen-column"><CheckCircle2 size={27} /><strong>Todo al día</strong><small>No hay comandas en esta fase</small></div>}
          </div>
        </div>
      })}
    </section>
  </main>
}

function KitchenCard({ ticket, order, space, advance, products }: { ticket: KitchenTicket; order?: TableOrder; space: FloorSpace; advance: (status: KitchenTicketStatus) => void; products: ReturnType<typeof useServiceStore.getState>['products'] }) {
  const table = space.tables.find((item) => item.id === ticket.tableId)
  const wait = minutesSince(ticket.createdAt)
  const visibleLines = ticket.lines
  const nextStatus = ticket.status === 'sent' ? 'preparing' : ticket.status === 'preparing' ? 'ready' : 'served'
  return <article className={`kitchen-card ${wait >= 25 && ticket.status !== 'ready' ? 'delayed' : ''}`}>
    <header><div><small>MESA · COMANDA #{ticket.round} · {ticket.station === 'bar' ? 'BARRA' : 'COCINA'}</small><strong>{table?.name ?? ticket.tableId}</strong></div><span className="kitchen-time"><Clock3 size={13} /> {wait} min</span></header>
    <div className="kitchen-covers">{order?.covers ?? '—'} comensales · {visibleLines.reduce((sum, line) => sum + line.quantity, 0)} {visibleLines.reduce((sum, line) => sum + line.quantity, 0) === 1 ? 'artículo' : 'artículos'}</div>
    <div className="kitchen-lines">{visibleLines.map((line) => {
      const product = products.find((item) => item.id === line.productId)
      return <div key={line.id}><strong>{line.quantity}</strong><span>{product?.name ?? line.productId}</span>{(line.seat || line.modifiers.length || line.note) && <small>{line.seat ? `Comensal ${line.seat}` : 'Compartido'}{line.modifiers.length ? ` · ${line.modifiers.map((modifier) => modifier.name).join(' · ')}` : ''}{line.note ? ` · ${line.note}` : ''}</small>}</div>
    })}</div>
    {ticket.notes && <p className="kitchen-note"><strong>NOTA</strong>{ticket.notes}</p>}
    <button className="kitchen-advance" onClick={() => advance(nextStatus)}>{ticket.status === 'sent' ? <><Flame size={16} /> Empezar preparación</> : ticket.status === 'preparing' ? <><BellRing size={16} /> Marcar como lista</> : <><CheckCircle2 size={16} /> Entregada en mesa</>}</button>
  </article>
}

function KitchenMetric({ label, value, icon, alert = false }: { label: string; value: string; icon: React.ReactNode; alert?: boolean }) {
  return <div className={`kitchen-metric ${alert ? 'alert' : ''}`}><span>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div>
}
