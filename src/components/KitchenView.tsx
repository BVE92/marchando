import { useMemo, useState } from 'react'
import { BellRing, ChefHat, CheckCircle2, Clock3, Coffee, Flame, Timer, Utensils } from 'lucide-react'
import { useServiceStore } from '../store/serviceStore'
import type { FloorSpace } from '../types/floorPlan'
import type { OrderStatus, TableOrder } from '../types/service'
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
  const products = useServiceStore((state) => state.products)
  const setOrderStatus = useServiceStore((state) => state.setOrderStatus)
  const [station, setStation] = useState<'all' | 'kitchen' | 'bar'>('all')

  const activeOrders = orders.filter((order) => ['sent', 'preparing', 'ready'].includes(order.status))
  const stationOrders = useMemo(() => activeOrders.filter((order) => order.lines.some((line) => {
    const category = products.find((product) => product.id === line.productId)?.category
    return station === 'all' || (station === 'bar' ? category === 'drinks' : category !== 'drinks')
  })), [activeOrders, products, station])
  const averageWait = activeOrders.length ? Math.round(activeOrders.reduce((sum, order) => sum + minutesSince(order.openedAt), 0) / activeOrders.length) : 0
  const delayed = activeOrders.filter((order) => minutesSince(order.openedAt) >= 25 && order.status !== 'ready').length

  return <main className="kitchen-shell">
    <header className="kitchen-command">
      <div className="kitchen-title"><span><ChefHat size={22} /></span><div><small>PANTALLA DE PRODUCCIÓN</small><h1>Cocina · {space.name}</h1><p>Actualización de comandas en tiempo real</p></div></div>
      <div className="station-switch">
        <button className={station === 'all' ? 'active' : ''} onClick={() => setStation('all')}><Utensils size={15} /> Todo</button>
        <button className={station === 'kitchen' ? 'active' : ''} onClick={() => setStation('kitchen')}><Flame size={15} /> Cocina</button>
        <button className={station === 'bar' ? 'active' : ''} onClick={() => setStation('bar')}><Coffee size={15} /> Barra</button>
      </div>
      <div className="kitchen-metrics">
        <KitchenMetric label="Comandas activas" value={String(activeOrders.length)} icon={<BellRing size={17} />} />
        <KitchenMetric label="Espera media" value={`${averageWait} min`} icon={<Timer size={17} />} />
        <KitchenMetric label="Con demora" value={String(delayed)} icon={<Clock3 size={17} />} alert={delayed > 0} />
      </div>
    </header>

    <section className="kitchen-board">
      {kitchenStatuses.map((column) => {
        const columnOrders = stationOrders.filter((order) => order.status === column.id)
        return <div className={`kitchen-column ${column.id}`} key={column.id}>
          <header><div><span className="column-status-dot" /><h2>{column.label}</h2><small>{column.caption}</small></div><strong>{columnOrders.length}</strong></header>
          <div className="kitchen-card-list">
            {columnOrders.map((order) => <KitchenCard key={order.id} order={order} space={space} station={station} advance={(status) => setOrderStatus(order.id, status)} products={products} />)}
            {!columnOrders.length && <div className="empty-kitchen-column"><CheckCircle2 size={27} /><strong>Todo al día</strong><small>No hay comandas en esta fase</small></div>}
          </div>
        </div>
      })}
    </section>
  </main>
}

function KitchenCard({ order, space, station, advance, products }: { order: TableOrder; space: FloorSpace; station: 'all' | 'kitchen' | 'bar'; advance: (status: Exclude<OrderStatus, 'closed'>) => void; products: ReturnType<typeof useServiceStore.getState>['products'] }) {
  const table = space.tables.find((item) => item.id === order.tableId)
  const wait = minutesSince(order.openedAt)
  const visibleLines = order.lines.filter((line) => {
    const category = products.find((product) => product.id === line.productId)?.category
    return station === 'all' || (station === 'bar' ? category === 'drinks' : category !== 'drinks')
  })
  const nextStatus = order.status === 'sent' ? 'preparing' : order.status === 'preparing' ? 'ready' : 'served'
  return <article className={`kitchen-card ${wait >= 25 && order.status !== 'ready' ? 'delayed' : ''}`}>
    <header><div><small>MESA</small><strong>{table?.name ?? order.tableId}</strong></div><span className="kitchen-time"><Clock3 size={13} /> {wait} min</span></header>
    <div className="kitchen-covers">{order.covers} comensales · {visibleLines.reduce((sum, line) => sum + line.quantity, 0)} artículos</div>
    <div className="kitchen-lines">{visibleLines.map((line) => {
      const product = products.find((item) => item.id === line.productId)
      return <div key={line.productId}><strong>{line.quantity}</strong><span>{product?.name ?? line.productId}</span>{line.note && <small>{line.note}</small>}</div>
    })}</div>
    {order.notes && <p className="kitchen-note"><strong>NOTA</strong>{order.notes}</p>}
    <button className="kitchen-advance" onClick={() => advance(nextStatus)}>{order.status === 'sent' ? <><Flame size={16} /> Empezar preparación</> : order.status === 'preparing' ? <><BellRing size={16} /> Marcar como lista</> : <><CheckCircle2 size={16} /> Entregada en mesa</>}</button>
  </article>
}

function KitchenMetric({ label, value, icon, alert = false }: { label: string; value: string; icon: React.ReactNode; alert?: boolean }) {
  return <div className={`kitchen-metric ${alert ? 'alert' : ''}`}><span>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div>
}
