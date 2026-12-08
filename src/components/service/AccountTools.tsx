import { useState } from 'react'
import { ArrowRightLeft, Merge, Minus, MoveRight, Plus, X } from 'lucide-react'
import { openLineQuantity, orderRemaining, type LiveTable } from '../../domain/index.ts'
import { mergeOrders, moveOrder, transferItems } from '../../store/actions.ts'
import type { Product, TableOrder } from '../../types/service.ts'
import { money } from './format.ts'

export type AccountTool = 'move' | 'items' | 'merge'

type Props = {
  tool: AccountTool
  order: TableOrder
  tables: LiveTable[]
  products: Product[]
  onClose: () => void
  onMovedTo: (tableId: string) => void
}

export function AccountTools({ tool, ...props }: Props) {
  if (tool === 'move') return <MoveAccount {...props} />
  if (tool === 'items') return <MoveItems {...props} />
  return <MergeAccounts {...props} />
}

type PanelProps = Omit<Props, 'tool'>

function Heading({ title, hint, onClose }: { title: string; hint: string; onClose: () => void }) {
  return <div className="account-tool-heading">
    <div><strong>{title}</strong><small>{hint}</small></div>
    <button aria-label="Cerrar" onClick={onClose}><X size={15} /></button>
  </div>
}

function MoveAccount({ order, tables, onClose, onMovedTo }: PanelProps) {
  const [target, setTarget] = useState('')
  const free = tables.filter((entry) => !entry.order && entry.table.id !== order.tableId)
  return <div className="account-tool-panel">
    <Heading title="Trasladar cuenta" hint="Las comandas en marcha siguen a la nueva mesa" onClose={onClose} />
    <div className="account-tool-confirm">
      <select value={target} onChange={(event) => setTarget(event.target.value)} aria-label="Mesa de destino">
        <option value="">Mesa libre de destino</option>
        {free.map((entry) => <option key={entry.table.id} value={entry.table.id}>{entry.table.name} · {entry.table.seats} plazas</option>)}
      </select>
      <button disabled={!target} onClick={() => { if (moveOrder(order.id, target)) onMovedTo(target) }}><MoveRight size={13} /> Trasladar</button>
    </div>
  </div>
}

function MoveItems({ order, tables, products, onClose }: PanelProps) {
  const [target, setTarget] = useState('')
  const [selected, setSelected] = useState<Record<string, number>>({})
  const choose = (lineId: string, quantity: number, maximum: number) => setSelected((current) => {
    const { [lineId]: _previous, ...rest } = current
    const accepted = Math.min(maximum, Math.max(0, quantity))
    return accepted ? { ...rest, [lineId]: accepted } : rest
  })
  const submit = () => {
    const items = Object.entries(selected).map(([lineId, quantity]) => ({ lineId, quantity }))
    if (items.length && target && transferItems(order.id, target, items)) onClose()
  }
  return <div className="account-tool-panel">
    <Heading title="Mover artículos" hint="Lo no cobrado pasa a otra mesa" onClose={onClose} />
    <div className="transfer-item-list">
      {order.lines.map((line) => {
        const product = products.find((item) => item.id === line.productId)
        const available = openLineQuantity(order, line.id)
        const count = selected[line.id] ?? 0
        if (!product) return null
        return <div className={available ? '' : 'disabled'} key={line.id}>
          <span><strong>{product.name}</strong><small>{available} disponibles</small></span>
          <div className="compact-stepper">
            <button aria-label="Uno menos" disabled={!count} onClick={() => choose(line.id, count - 1, available)}><Minus size={11} /></button>
            <strong>{count}</strong>
            <button aria-label="Uno más" disabled={count >= available} onClick={() => choose(line.id, count + 1, available)}><Plus size={11} /></button>
          </div>
        </div>
      })}
    </div>
    <div className="account-tool-confirm">
      <select value={target} onChange={(event) => setTarget(event.target.value)} aria-label="Mesa de destino">
        <option value="">Mesa de destino</option>
        {tables.filter((entry) => entry.table.id !== order.tableId).map((entry) => <option key={entry.table.id} value={entry.table.id}>{entry.table.name} · {entry.order ? 'cuenta abierta' : 'libre'}</option>)}
      </select>
      <button disabled={!target || !Object.keys(selected).length} onClick={submit}><ArrowRightLeft size={13} /> Mover</button>
    </div>
  </div>
}

function MergeAccounts({ order, tables, products, onClose, onMovedTo }: PanelProps) {
  const [target, setTarget] = useState('')
  const others = tables.filter((entry) => entry.order && entry.order.id !== order.id)
  const targetTable = others.find((entry) => entry.order?.id === target)
  return <div className="account-tool-panel merge-panel">
    <Heading title="Unir cuentas" hint="Consumo y pagos pasan a la cuenta elegida" onClose={onClose} />
    <div className="merge-options">
      {others.map((entry) => entry.order && <button key={entry.order.id} className={target === entry.order.id ? 'active' : ''} onClick={() => setTarget(entry.order?.id ?? '')}>
        <span>{entry.table.name}</span>
        <strong>{money.format(orderRemaining(entry.order, products))}</strong>
        <small>{entry.order.covers} comensales</small>
      </button>)}
      {!others.length && <p>No hay otra cuenta abierta en este espacio.</p>}
    </div>
    <div className="account-tool-confirm">
      <span>Esta mesa quedará libre</span>
      <button disabled={!targetTable} onClick={() => { if (targetTable && mergeOrders(order.id, target)) onMovedTo(targetTable.table.id) }}><Merge size={13} /> Unir</button>
    </div>
  </div>
}
