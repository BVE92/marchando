import { useState } from 'react'
import { ArrowRightLeft, Check, Flame, Merge, Minus, MoveRight, Plus, Printer } from 'lucide-react'
import {
  courseLabels, isLiveTicket, orderGross, orderRemaining, orderSubtotal, orderTax, paidAmount, pendingOrderLines, type LiveTable,
} from '../../domain/index.ts'
import { advanceTicket, fireCourse, openTable, releaseOrder, sendOrder, setCovers, setDiscount, setOrderNotes } from '../../store/actions.ts'
import type { Course, KitchenTicket, Product, TableOrder } from '../../types/service.ts'
import { AccountTools, type AccountTool } from './AccountTools.tsx'
import { elapsedLabel, money, plural, timeOf } from './format.ts'
import { PaymentPanel } from './PaymentPanel.tsx'
import { TicketLine } from './TicketLine.tsx'

type Props = {
  entry: LiveTable
  tables: LiveTable[]
  products: Product[]
  tickets: KitchenTicket[]
  now: number
  paymentOpen: boolean
  onPaymentOpen: (open: boolean) => void
  editingLineId: string | null
  onEditLine: (lineId: string | null) => void
  onShowReceipt: () => void
  onSelectTable: (tableId: string) => void
}

const DISCOUNTS = [0, 5, 10]

function stageLabel(order: TableOrder | undefined, pendingItems: number, tickets: KitchenTicket[]): { label: string; tone: string } {
  if (!order) return { label: 'Libre', tone: 'empty' }
  if (pendingItems) return { label: `${plural(pendingItems, 'artículo', 'artículos')} sin marchar`, tone: 'draft' }
  if (tickets.some((ticket) => ticket.status === 'ready')) return { label: 'Platos en el pase', tone: 'ready' }
  if (tickets.some((ticket) => ticket.status === 'sent' || ticket.status === 'preparing')) return { label: 'En cocina', tone: 'sent' }
  if (tickets.some((ticket) => ticket.status === 'held')) return { label: 'Comiendo · siguiente tiempo en espera', tone: 'held' }
  return { label: order.lines.length ? 'Todo servido' : 'Sin pedir', tone: 'served' }
}

export function TicketPanel(props: Props) {
  const { entry, tables, products, tickets, now, paymentOpen, onPaymentOpen, editingLineId, onEditLine, onShowReceipt, onSelectTable } = props
  const { table, order, booking } = entry
  const [tool, setTool] = useState<AccountTool | null>(null)
  const orderTickets = order ? tickets.filter((ticket) => ticket.orderId === order.id) : []
  const pending = order ? pendingOrderLines(order, tickets) : []
  const pendingItems = pending.reduce((sum, line) => sum + line.quantity, 0)
  const stage = stageLabel(order, pendingItems, orderTickets)
  const heldCourses = [...new Set(orderTickets.filter((ticket) => ticket.status === 'held').map((ticket) => ticket.course))].sort() as Course[]
  const cooking = orderTickets.filter(isLiveTicket).length
  const atPass = orderTickets.filter((ticket) => ticket.status === 'ready')
  const remaining = order ? orderRemaining(order, products) : 0
  const toggleTool = (next: AccountTool) => setTool(tool === next ? null : next)

  return <section className="ticket-panel" aria-label={`Cuenta de ${table.name}`}>
    <header className="ticket-heading">
      <div className="ticket-table">
        <h1>{table.name}</h1>
        <p>{order ? <>{order.covers} pax · abierta {elapsedLabel(order.openedAt, now)}{order.simulated ? ' · cliente simulado' : ''}</> : `${table.seats} plazas`}</p>
      </div>
      <div className="ticket-heading-actions">
        {order && <div className="account-toolbar">
          <button title="Trasladar toda la cuenta" onClick={() => toggleTool('move')}><MoveRight size={14} /> Mesa</button>
          <button title="Mover artículos a otra mesa" onClick={() => toggleTool('items')}><ArrowRightLeft size={14} /> Artículos</button>
          <button title="Unir con otra cuenta" onClick={() => toggleTool('merge')}><Merge size={14} /> Unir</button>
          <button title="Vista previa del ticket" onClick={onShowReceipt}><Printer size={14} /> Ticket</button>
        </div>}
        <span className={`order-stage ${stage.tone}`}>{stage.label}</span>
      </div>
    </header>

    {order && tool && <AccountTools tool={tool} order={order} tables={tables} products={products} onClose={() => setTool(null)} onMovedTo={(tableId) => { setTool(null); onSelectTable(tableId) }} />}

    <div className="ticket-body">
      {!order ? <OpenTable seats={table.seats} bookingName={booking?.guestName} bookingTime={booking ? timeOf(booking.time) : undefined} onOpen={(covers) => openTable(table.id, covers)} />
        : !order.lines.length ? <div className="empty-ticket">
          <h2>Mesa abierta</h2>
          <p>Toca productos de la carta para tomar nota.</p>
          <div className="covers-inline">
            <span>Comensales</span>
            <div className="compact-stepper">
              <button aria-label="Un comensal menos" onClick={() => setCovers(order.id, Math.max(1, order.covers - 1))}><Minus size={11} /></button>
              <strong>{order.covers}</strong>
              <button aria-label="Un comensal más" onClick={() => setCovers(order.id, order.covers + 1)}><Plus size={11} /></button>
            </div>
          </div>
          <button className="btn btn-ghost" onClick={() => releaseOrder(order.id)}>Liberar mesa</button>
        </div>
          : <div className="ticket-lines">
            {order.lines.map((line) => <TicketLine key={line.id} order={order} line={line} products={products} tickets={orderTickets}
              pending={pending.find((item) => item.id === line.id)?.quantity ?? 0} editing={editingLineId === line.id} onEdit={onEditLine} />)}
          </div>}
    </div>

    {order && !paymentOpen && order.lines.length > 0 && <div className="ticket-notes">
      <NoteField key={`${order.id}:${orderTickets.length}`} value={order.notes} onSave={(notes) => setOrderNotes(order.id, notes)} />
    </div>}

    {order && (heldCourses.length > 0 || atPass.length > 0) && !paymentOpen && <div className="course-strip">
      {atPass.length > 0 && <button className="pickup-pass" onClick={() => atPass.forEach((ticket) => advanceTicket(ticket.id, 'served'))}>
        <Check size={16} /> Recoger del pase
      </button>}
      {heldCourses.map((course) => <button key={course} className="fire-course" onClick={() => fireCourse(order.id, course)}>
        <Flame size={16} /> Marchar {courseLabels[course].toLowerCase()}
      </button>)}
    </div>}

    {order && <footer className="ticket-footer">
      <Totals order={order} products={products} />
      {paymentOpen
        ? <PaymentPanel key={order.id} order={order} tableName={table.name} products={products} onClose={() => onPaymentOpen(false)} />
        : <div className="ticket-actions">
          <button className="send-order" disabled={!pendingItems} onClick={() => sendOrder(order.id)}>
            {pendingItems ? `Marchar ${plural(pendingItems, 'artículo', 'artículos')}` : orderTickets.length ? 'Todo marchado' : 'Nada que marchar'}
          </button>
          <button className="charge-order" disabled={remaining <= 0} onClick={() => onPaymentOpen(true)}>
            {remaining > 0 ? <>Cobrar <strong>{money.format(remaining)}</strong></> : cooking ? 'Pagada · esperando cocina' : 'Pagada'}
          </button>
        </div>}
    </footer>}
  </section>
}

function OpenTable({ seats, bookingName, bookingTime, onOpen }: { seats: number; bookingName?: string; bookingTime?: string; onOpen: (covers: number) => void }) {
  const options = Array.from({ length: Math.max(seats + 2, 6) }, (_, index) => index + 1)
  return <div className="open-table">
    <h2>¿Cuántos comensales?</h2>
    {bookingName && <p>Reserva de {bookingName} a las {bookingTime}</p>}
    <div className="covers-grid">
      {options.map((covers) => <button key={covers} className={covers === seats ? 'suggested' : ''} onClick={() => onOpen(covers)}>{covers}</button>)}
    </div>
  </div>
}

function NoteField({ value, onSave }: { value: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  return <label>
    <span>Nota para cocina</span>
    <textarea value={draft} placeholder="Alergias, punto de la carne, orden de salida…" onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft !== value) onSave(draft) }} />
  </label>
}

function Totals({ order, products }: { order: TableOrder; products: Product[] }) {
  const subtotal = orderSubtotal(order, products)
  const gross = orderGross(order, products)
  const paid = paidAmount(order)
  return <div className="ticket-calculation">
    <div><span>Subtotal</span><strong>{money.format(subtotal)}</strong></div>
    <div className="discount-row">
      <span>Descuento</span>
      <span className="discount-options">
        {DISCOUNTS.map((value) => <button key={value} disabled={paid > 0} title={paid > 0 ? 'Bloqueado tras el primer cobro' : undefined} className={order.discount === value ? 'active' : ''} onClick={() => setDiscount(order.id, value)}>{value}%</button>)}
      </span>
      <strong>{subtotal - gross > 0 ? `-${money.format(subtotal - gross)}` : money.format(0)}</strong>
    </div>
    <div><span>IVA incluido</span><strong>{money.format(orderTax(order, products))}</strong></div>
    {paid > 0 && <div className="paid-row"><span>Ya cobrado</span><strong>-{money.format(paid)}</strong></div>}
    <div className="grand-total"><span>{paid > 0 ? 'Pendiente' : 'Total'}</span><strong>{money.format(Math.max(0, gross - paid))}</strong></div>
  </div>
}
