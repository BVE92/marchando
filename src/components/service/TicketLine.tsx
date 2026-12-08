import { useState } from 'react'
import { AlertTriangle, Ban, Check, Gift, Minus, Plus, Settings2 } from 'lucide-react'
import { adjustedLineQuantity, billableLineQuantity, courseLabels, lineCourse, lineUnitPrice, openLineQuantity } from '../../domain/index.ts'
import { adjustLine, setLineCourse, setLineNote, setLineQuantity, toggleModifier } from '../../store/actions.ts'
import type { Course, KitchenTicket, OrderLine, Product, TableOrder } from '../../types/service.ts'
import { money } from './format.ts'

type Props = {
  order: TableOrder
  line: OrderLine
  products: Product[]
  tickets: KitchenTicket[]
  pending: number
  editing: boolean
  onEdit: (lineId: string | null) => void
}

const ticketStateLabels: Record<KitchenTicket['status'], string> = { held: 'En espera', sent: 'En cocina', preparing: 'Preparando', ready: 'En el pase', served: 'Servido' }
const selectableCourses: Course[] = [1, 2, 3]

export function TicketLine({ order, line, products, tickets, pending, editing, onEdit }: Props) {
  const [adjusting, setAdjusting] = useState(false)
  const product = products.find((item) => item.id === line.productId)
  if (!product) return null
  const lineTickets = tickets.filter((ticket) => ticket.lines.some((item) => item.id === line.id))
  const wasSent = (line.fulfilledQuantity ?? 0) > 0 || lineTickets.length > 0
  const voided = adjustedLineQuantity(order, line.id, 'void')
  const complimentary = adjustedLineQuantity(order, line.id, 'complimentary')
  const adjustable = openLineQuantity(order, line.id)
  const course = lineCourse(line, products)
  const latest = lineTickets.at(-1)
  const state = pending > 0 ? `${pending} sin marchar` : line.fulfilledQuantity ? 'Ya servido' : latest ? ticketStateLabels[latest.status] : ''

  return <div className={`ticket-line-wrap ${pending > 0 ? 'is-pending' : ''}`}>
    <div className="ticket-line">
      <span className={`line-accent cat-${product.category}`} />
      <div className="line-product">
        <strong>{product.name}</strong>
        {(line.modifiers.length > 0 || line.note) && <span className="line-modifiers">{[...line.modifiers.map((modifier) => modifier.name), line.note].filter(Boolean).join(' · ')}</span>}
        <span className="line-state-row">
          {course > 0 && <span className="line-course">{courseLabels[course]}</span>}
          <span className={pending > 0 ? 'line-pending' : `line-sent ${latest?.status ?? ''}`}>{state}</span>
          {voided > 0 && <span className="line-adjusted void">{voided} anul.</span>}
          {complimentary > 0 && <span className="line-adjusted comp">{complimentary} invit.</span>}
        </span>
      </div>
      <div className="line-buttons">
        <button className="line-config" disabled={wasSent} aria-label={`Configurar ${product.name}`} title={wasSent ? 'Lo que ya está en cocina conserva su configuración' : 'Extras, tiempo y nota'} onClick={() => { onEdit(editing ? null : line.id); setAdjusting(false) }}>
          <Settings2 size={14} />
        </button>
        <button className="line-operation" disabled={!adjustable} aria-label={`Anular o invitar ${product.name}`} title="Anular o invitar unidades" onClick={() => { setAdjusting(!adjusting); onEdit(null) }}>
          <Ban size={14} />
        </button>
      </div>
      <div className="line-stepper">
        <button aria-label={`Quitar una ${product.name}`} onClick={() => setLineQuantity(order.id, line.id, line.quantity - 1)}><Minus size={13} /></button>
        <strong>{line.quantity}</strong>
        <button aria-label={`Añadir una ${product.name}`} onClick={() => setLineQuantity(order.id, line.id, line.quantity + 1)}><Plus size={13} /></button>
      </div>
      <strong className="line-total">{money.format(lineUnitPrice(line, products) * billableLineQuantity(order, line.id))}</strong>
    </div>
    {editing && !wasSent && <LineConfig order={order} line={line} product={product} course={course} onDone={() => onEdit(null)} />}
    {adjusting && <LineAdjustment order={order} line={line} maximum={adjustable} onDone={() => setAdjusting(false)} />}
  </div>
}

function LineConfig({ order, line, product, course, onDone }: { order: TableOrder; line: OrderLine; product: Product; course: Course; onDone: () => void }) {
  const [note, setNote] = useState(line.note ?? '')
  const saveNote = () => { if (note !== (line.note ?? '')) setLineNote(order.id, line.id, note) }
  return <div className="line-config-panel">
    {course > 0 && <div className="line-config-section">
      <span>Sale con</span>
      <div className="seg course-seg">
        {selectableCourses.map((value) => <button key={value} className={course === value ? 'active' : ''} onClick={() => setLineCourse(order.id, line.id, value)}>{courseLabels[value]}</button>)}
      </div>
    </div>}
    {!!product.modifiers?.length && <div className="line-config-section">
      <span>Extras</span>
      <div className="modifier-chips">
        {product.modifiers.map((modifier) => <button key={modifier.name} className={line.modifiers.some((item) => item.name === modifier.name) ? 'active' : ''} onClick={() => toggleModifier(order.id, line.id, modifier.name)}>
          {modifier.name}{modifier.price > 0 ? ` +${money.format(modifier.price)}` : ''}
        </button>)}
      </div>
    </div>}
    {!!product.allergens?.length && <div className="allergen-row"><AlertTriangle size={13} /><strong>Alérgenos:</strong> {product.allergens.join(', ')}</div>}
    <label className="line-note-field">
      <span>Nota</span>
      <input value={note} placeholder="Ej. sin cebolla, poco hecho…" onChange={(event) => setNote(event.target.value)} onBlur={saveNote} onKeyDown={(event) => { if (event.key === 'Enter') saveNote() }} />
    </label>
    <button className="line-config-done" onClick={() => { saveNote(); onDone() }}><Check size={14} /> Hecho</button>
  </div>
}

function LineAdjustment({ order, line, maximum, onDone }: { order: TableOrder; line: OrderLine; maximum: number; onDone: () => void }) {
  const [type, setType] = useState<'void' | 'complimentary'>('void')
  const [quantity, setQuantity] = useState(1)
  const [reason, setReason] = useState('')
  const submit = () => { if (reason.trim() && adjustLine(order.id, line.id, type, quantity, reason)) onDone() }
  return <div className="line-operation-panel">
    <div className="operation-type">
      <button className={type === 'void' ? 'active void' : ''} onClick={() => setType('void')}>
        <Ban size={14} /><span><strong>Anular</strong><small>Error, devolución o incidencia</small></span>
      </button>
      <button className={type === 'complimentary' ? 'active comp' : ''} onClick={() => setType('complimentary')}>
        <Gift size={14} /><span><strong>Invitar</strong><small>Cortesía de la casa</small></span>
      </button>
    </div>
    <div className="operation-fields">
      <div className="compact-stepper">
        <button aria-label="Una unidad menos" onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={11} /></button>
        <strong>{quantity}</strong>
        <button aria-label="Una unidad más" disabled={quantity >= maximum} onClick={() => setQuantity(Math.min(maximum, quantity + 1))}><Plus size={11} /></button>
      </div>
      <input autoFocus value={reason} placeholder={type === 'void' ? 'Motivo de la anulación…' : 'Motivo de la invitación…'} onChange={(event) => setReason(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submit() }} />
      <button disabled={!reason.trim()} onClick={submit}><Check size={13} /> Registrar</button>
    </div>
  </div>
}
