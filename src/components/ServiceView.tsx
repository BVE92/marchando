import { useMemo, useState } from 'react'
import {
  AlertTriangle, Banknote, BellRing, Check, ChefHat, ChevronRight, CircleDollarSign, Clock3, Coffee, CreditCard,
  Minus, MoveRight, Package, Plus, ReceiptText, Search, Settings2, ShoppingBag, Sparkles, Users, UtensilsCrossed, WalletCards,
} from 'lucide-react'
import { useFloorPlanStore } from '../store/floorPlanStore'
import { categoryLabels, lineUnitPrice, orderGross, paidAmount, paidLineQuantity, pendingOrderLines, useServiceStore } from '../store/serviceStore'
import type { FloorSpace, FloorTable } from '../types/floorPlan'
import type { PaymentMethod, ProductCategory, TableOrder } from '../types/service'
import './ServiceView.css'

const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const categoryIcons: Record<ProductCategory, string> = { drinks: 'BEB', starters: 'ENT', mains: 'COM', menus: 'MEN', desserts: 'POS' }

function elapsedLabel(iso: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

function activeOrderFor(tableId: string, orders: TableOrder[]) {
  return [...orders].reverse().find((order) => order.tableId === tableId && order.status !== 'closed')
}

export function ServiceView({ space }: { space: FloorSpace }) {
  const products = useServiceStore((state) => state.products)
  const orders = useServiceStore((state) => state.orders)
  const kitchenTickets = useServiceStore((state) => state.kitchenTickets)
  const addProduct = useServiceStore((state) => state.addProduct)
  const updateLine = useServiceStore((state) => state.updateLine)
  const toggleLineModifier = useServiceStore((state) => state.toggleLineModifier)
  const setLineNote = useServiceStore((state) => state.setLineNote)
  const sendOrderToKitchen = useServiceStore((state) => state.sendOrderToKitchen)
  const setOrderNotes = useServiceStore((state) => state.setOrderNotes)
  const setDiscount = useServiceStore((state) => state.setDiscount)
  const recordPayment = useServiceStore((state) => state.recordPayment)
  const recordItemPayment = useServiceStore((state) => state.recordItemPayment)
  const transferOrder = useServiceStore((state) => state.transferOrder)
  const adjustStock = useServiceStore((state) => state.adjustStock)
  const toggleAvailability = useServiceStore((state) => state.toggleAvailability)
  const updateTable = useFloorPlanStore((state) => state.updateTable)
  const [selectedTableId, setSelectedTableId] = useState(space.tables.find((table) => table.status === 'occupied')?.id ?? space.tables[0]?.id ?? '')
  const [tableFilter, setTableFilter] = useState<'all' | FloorTable['status']>('all')
  const [catalogMode, setCatalogMode] = useState<'menu' | 'stock'>('menu')
  const [category, setCategory] = useState<'all' | ProductCategory>('all')
  const [query, setQuery] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentView, setPaymentView] = useState<'items' | 'equal' | 'amount'>('items')
  const [selectedPaymentItems, setSelectedPaymentItems] = useState<Record<string, number>>({})
  const [splitParts, setSplitParts] = useState(2)
  const [editingLineId, setEditingLineId] = useState<string | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferTargetId, setTransferTargetId] = useState('')

  const selectedTable = space.tables.find((table) => table.id === selectedTableId) ?? space.tables[0]
  const order = selectedTable ? activeOrderFor(selectedTable.id, orders) : undefined
  const gross = order ? orderGross(order, products) : 0
  const paid = order ? paidAmount(order) : 0
  const remaining = Math.max(0, gross - paid)
  const rawSubtotal = order?.lines.reduce((sum, line) => sum + ((products.find((product) => product.id === line.productId)?.price ?? 0) + line.modifiers.reduce((modifierTotal, modifier) => modifierTotal + modifier.price, 0)) * line.quantity, 0) ?? 0
  const tax = gross - gross / 1.1
  const pendingLines = order ? pendingOrderLines(order, kitchenTickets) : []
  const pendingItems = pendingLines.reduce((sum, line) => sum + line.quantity, 0)
  const orderTickets = order ? kitchenTickets.filter((ticket) => ticket.orderId === order.id) : []
  const openOrders = orders.filter((item) => item.status !== 'closed')
  const todayStart = new Date().setHours(0, 0, 0, 0)
  const dailySales = orders.reduce((sum, item) => sum + item.payments.filter((payment) => new Date(payment.createdAt).getTime() >= todayStart).reduce((paidTotal, payment) => paidTotal + payment.amount, 0), 0)
  const closedToday = orders.filter((item) => item.closedAt && new Date(item.closedAt).getTime() >= todayStart).length
  const lowStock = products.filter((product) => product.stock <= product.minimumStock).length
  const kitchenOrders = kitchenTickets.filter((ticket) => ['sent', 'preparing', 'ready'].includes(ticket.status)).length
  const selectedItemsTotal = order ? Object.entries(selectedPaymentItems).reduce((total, [lineId, quantity]) => {
    const line = order.lines.find((item) => item.id === lineId)
    return total + (line ? lineUnitPrice(line, products) * quantity : 0)
  }, 0) * (1 - order.discount / 100) : 0

  const visibleTables = space.tables.filter((table) => tableFilter === 'all' || table.status === tableFilter)
  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === 'all' || product.category === category
    const matchesQuery = product.name.toLowerCase().includes(query.trim().toLowerCase())
    return matchesCategory && matchesQuery
  }), [category, products, query])

  const handleAddProduct = (productId: string) => {
    if (!selectedTable) return
    const lineId = addProduct(selectedTable.id, productId, selectedTable.seats)
    const product = products.find((item) => item.id === productId)
    if (lineId && (product?.modifiers?.length || product?.allergens?.length)) setEditingLineId(lineId)
    if (selectedTable.status !== 'occupied') updateTable(selectedTable.id, { status: 'occupied' }, false)
  }

  const handleItemPayment = () => {
    if (!order || !selectedTable || selectedItemsTotal <= 0 || selectedItemsTotal > remaining + .01) return
    const closes = selectedItemsTotal >= remaining - .01
    recordItemPayment(order.id, paymentMethod, Object.entries(selectedPaymentItems).map(([lineId, quantity]) => ({ lineId, quantity })))
    setSelectedPaymentItems({})
    if (closes) {
      updateTable(selectedTable.id, { status: 'free' }, false)
      setPaymentOpen(false)
    }
  }

  const handleEqualPayment = () => {
    if (!order || splitParts < 1) return
    const amount = remaining / splitParts
    const closes = splitParts === 1
    recordPayment(order.id, paymentMethod, amount)
    if (closes && selectedTable) {
      updateTable(selectedTable.id, { status: 'free' }, false)
      setPaymentOpen(false)
    } else setSplitParts((parts) => Math.max(1, parts - 1))
  }

  const setSelectedItemQuantity = (lineId: string, quantity: number, maximum: number) => setSelectedPaymentItems((current) => {
    const next = { ...current }
    const accepted = Math.min(maximum, Math.max(0, quantity))
    if (accepted) next[lineId] = accepted
    else delete next[lineId]
    return next
  })

  const handleTransfer = () => {
    if (!order || !selectedTable || !transferTargetId) return
    transferOrder(order.id, transferTargetId)
    updateTable(selectedTable.id, { status: 'free' }, false)
    updateTable(transferTargetId, { status: 'occupied' }, false)
    setSelectedTableId(transferTargetId)
    setTransferTargetId('')
    setTransferOpen(false)
  }

  const handlePayment = () => {
    if (!order) return
    const amount = Number(paymentAmount.replace(',', '.'))
    if (!Number.isFinite(amount) || amount <= 0) return
    const closes = amount >= remaining - .01
    recordPayment(order.id, paymentMethod, amount)
    if (closes && selectedTable) updateTable(selectedTable.id, { status: 'free' }, false)
    setPaymentAmount('')
    if (closes) setPaymentOpen(false)
  }

  return (
    <main className="service-shell">
      <section className="service-command">
        <div className="service-title"><span><Sparkles size={15} /></span><div><small>SERVICIO EN DIRECTO</small><strong>{space.name}</strong></div></div>
        <Kpi icon={<UtensilsCrossed size={18} />} label="Mesas abiertas" value={`${openOrders.length}/${space.tables.length}`} detail={`${space.tables.reduce((sum, table) => sum + (table.status === 'occupied' ? table.seats : 0), 0)} comensales`} />
        <Kpi icon={<ChefHat size={18} />} label="En cocina" value={String(kitchenOrders)} detail={kitchenOrders ? 'Comandas en marcha' : 'Cocina al día'} alert={kitchenOrders > 0} />
        <Kpi icon={<CircleDollarSign size={18} />} label="Venta del turno" value={money.format(dailySales)} detail={`${closedToday} cuentas cerradas`} />
        <Kpi icon={<Package size={18} />} label="Stock crítico" value={String(lowStock)} detail="Productos a revisar" alert={lowStock > 0} />
      </section>

      <div className="service-layout">
        <aside className="table-rail">
          <div className="rail-heading"><div><small>MAPA DE MESAS</small><strong>Estado del salón</strong></div><span className="live-chip"><i /> EN VIVO</span></div>
          <div className="table-filters">
            {([['all', 'Todas'], ['free', 'Libres'], ['occupied', 'Ocupadas'], ['reserved', 'Reservadas']] as const).map(([id, label]) => (
              <button className={tableFilter === id ? 'active' : ''} key={id} onClick={() => setTableFilter(id)}>{label}</button>
            ))}
          </div>
          <div className="service-map-wrap">
            <div className="service-map-label"><span>PLANO INTERACTIVO</span><small>Pulsa una mesa para abrir su cuenta</small></div>
            <div className={`service-mini-map ${space.outlineMode}`}>
              <span className="mini-map-bar">BARRA</span>
              {space.tables.map((table) => {
                const liveOrder = activeOrderFor(table.id, orders)
                const liveStatus = liveOrder ? 'occupied' : table.status
                return <button
                  aria-label={`Abrir ${table.name}`}
                  className={`mini-table ${table.shape} ${liveStatus} ${selectedTable?.id === table.id ? 'selected' : ''}`}
                  key={table.id}
                  onClick={() => { setSelectedTableId(table.id); setCatalogMode('menu'); setCategory('all'); setPaymentOpen(false) }}
                  style={{
                    left: `${Math.min(94, Math.max(6, ((table.x + table.width / 2) / space.roomWidth) * 100))}%`,
                    top: `${Math.min(91, Math.max(9, ((table.y + table.height / 2) / space.roomHeight) * 100))}%`,
                    width: `${Math.max(14, (table.width / space.roomWidth) * 100)}%`,
                    aspectRatio: `${table.width} / ${table.height}`,
                    transform: `translate(-50%, -50%) rotate(${table.rotation}deg)`,
                  }}
                ><strong>{table.name.replace(/\D/g, '').slice(-2) || table.name.slice(0, 2)}</strong>{liveOrder && <small>{money.format(orderGross(liveOrder, products))}</small>}</button>
              })}
            </div>
          </div>
          <div className="table-list">
            {visibleTables.map((table) => {
              const tableOrder = activeOrderFor(table.id, orders)
              const tableTotal = tableOrder ? orderGross(tableOrder, products) : 0
              return <button className={`service-table-card ${selectedTable?.id === table.id ? 'selected' : ''}`} key={table.id} onClick={() => { setSelectedTableId(table.id); setPaymentOpen(false) }}>
                <span className={`table-avatar ${table.status}`}><strong>{table.name.replace(/\D/g, '').slice(-2) || table.name.slice(0, 2)}</strong><small>{table.seats}p</small></span>
                <span className="table-card-copy"><strong>{table.name}</strong><small className={`table-status ${table.status}`}>{table.status === 'free' ? 'Libre' : table.status === 'reserved' ? 'Reservada' : tableOrder ? elapsedLabel(tableOrder.openedAt) : 'Ocupada'}</small></span>
                <span className="table-card-total">{tableOrder ? money.format(tableTotal) : <ChevronRight size={15} />}</span>
              </button>
            })}
          </div>
          <div className="kitchen-summary"><span><ChefHat size={18} /></span><div><strong>Cocina conectada</strong><small>{kitchenOrders ? `${kitchenOrders} comandas preparando` : 'Sin esperas pendientes'}</small></div><BellRing size={15} /></div>
        </aside>

        <section className="ticket-panel">
          {selectedTable ? <>
            <header className="ticket-heading">
              <div className="ticket-table"><span className={`ticket-table-icon ${selectedTable.status}`}><UtensilsCrossed size={19} /></span><div><small>CUENTA ACTIVA</small><h1>{selectedTable.name}</h1><p><Users size={13} /> {order?.covers ?? selectedTable.seats} comensales {order && <><i /> <Clock3 size={13} /> {elapsedLabel(order.openedAt)}</>}</p></div></div>
              <div className="ticket-heading-actions">{order && <button className="transfer-trigger" onClick={() => setTransferOpen((open) => !open)}><MoveRight size={14} /> Mover</button>}<span className={`order-stage ${pendingItems ? 'draft' : order?.status ?? 'empty'}`}>{!order ? 'Sin abrir' : pendingItems ? `${pendingItems} nuevo${pendingItems === 1 ? '' : 's'} sin enviar` : order.status === 'sent' ? 'Pendiente de cocina' : order.status === 'preparing' ? 'Preparando' : order.status === 'ready' ? 'Lista para servir' : 'Todo servido'}</span></div>
            </header>

            {transferOpen && order && <div className="transfer-panel"><div><strong>Trasladar cuenta</strong><small>Las comandas activas seguirán a la nueva mesa</small></div><select value={transferTargetId} onChange={(event) => setTransferTargetId(event.target.value)}><option value="">Seleccionar mesa libre</option>{space.tables.filter((table) => table.id !== selectedTable.id && table.status === 'free').map((table) => <option value={table.id} key={table.id}>{table.name} · {table.seats} plazas</option>)}</select><button disabled={!transferTargetId} onClick={handleTransfer}>Confirmar traslado</button></div>}

            <div className="ticket-body">
              {!order?.lines.length ? <div className="empty-ticket"><span><ReceiptText size={31} /></span><h2>La cuenta está vacía</h2><p>Selecciona artículos de la carta para abrir la mesa y empezar la comanda.</p></div> : <>
                <div className="ticket-columns"><span>ARTÍCULO</span><span>CANT.</span><span>PRECIO</span></div>
                <div className="ticket-lines">{order.lines.map((line) => {
                  const product = products.find((item) => item.id === line.productId)
                  if (!product) return null
                  const pending = pendingLines.find((item) => item.id === line.id)?.quantity ?? 0
                  const wasSent = orderTickets.some((ticket) => ticket.lines.some((item) => item.id === line.id))
                  return <div className="ticket-line-wrap" key={line.id}><div className="ticket-line">
                    <span className="line-accent" style={{ background: product.accent }} />
                    <div className="line-product"><strong>{product.name}</strong><small>{categoryLabels[product.category]} · IVA {product.taxRate}%</small>{line.modifiers.length > 0 && <span className="line-modifiers">{line.modifiers.map((modifier) => modifier.name).join(' · ')}</span>}{pending > 0 ? <span className="line-pending">{pending} pendiente{pending === 1 ? '' : 's'} de enviar</span> : <span className="line-sent">Enviado en {orderTickets.filter((ticket) => ticket.lines.some((item) => item.id === line.id)).length} comanda(s)</span>}</div>
                    <button className="line-config" disabled={wasSent} title={wasSent ? 'Los artículos enviados conservan su configuración' : 'Configurar artículo'} onClick={() => setEditingLineId((id) => id === line.id ? null : line.id)}><Settings2 size={14} /></button>
                    <div className="line-stepper"><button onClick={() => updateLine(order.id, line.id, line.quantity - 1)}><Minus size={13} /></button><strong>{line.quantity}</strong><button onClick={() => updateLine(order.id, line.id, line.quantity + 1)}><Plus size={13} /></button></div>
                    <strong className="line-total">{money.format((product.price + line.modifiers.reduce((sum, modifier) => sum + modifier.price, 0)) * line.quantity)}</strong>
                  </div>{editingLineId === line.id && !wasSent && <div className="line-config-panel">
                    {!!product.modifiers?.length && <div className="line-config-section"><span>MODIFICADORES Y EXTRAS</span><div className="modifier-chips">{product.modifiers.map((modifier) => <button className={line.modifiers.some((item) => item.name === modifier.name) ? 'active' : ''} key={modifier.name} onClick={() => toggleLineModifier(order.id, line.id, modifier)}>{modifier.name}{modifier.price > 0 ? ` +${money.format(modifier.price)}` : ''}</button>)}</div></div>}
                    {!!product.allergens?.length && <div className="allergen-row"><AlertTriangle size={13} /><strong>Alérgenos:</strong> {product.allergens.join(', ')}</div>}
                    <label className="line-note-field"><span>NOTA DE ESTE ARTÍCULO</span><input value={line.note ?? ''} placeholder="Ej. sin cebolla, servir primero…" onChange={(event) => setLineNote(order.id, line.id, event.target.value)} /></label>
                    <button className="line-config-done" onClick={() => setEditingLineId(null)}><Check size={14} /> Aplicar configuración</button>
                  </div>}</div>
                })}</div>
              </>}
            </div>

            {order && <div className="ticket-notes"><label><span>NOTA PARA COCINA</span><textarea value={order.notes} placeholder="Alergias, punto de cocción, orden de salida…" onChange={(event) => setOrderNotes(order.id, event.target.value)} /></label></div>}

            <footer className="ticket-footer">
              <div className="ticket-calculation">
                <div><span>Subtotal</span><strong>{money.format(rawSubtotal)}</strong></div>
                {order && <div className="discount-row"><span>Descuento</span><span className="discount-options">{[0, 5, 10].map((value) => <button disabled={paid > 0} title={paid > 0 ? 'El descuento queda bloqueado al registrar el primer pago' : undefined} className={order.discount === value ? 'active' : ''} key={value} onClick={() => setDiscount(order.id, value)}>{value}%</button>)}</span><strong>-{money.format(rawSubtotal - gross)}</strong></div>}
                <div><span>IVA incluido</span><strong>{money.format(tax)}</strong></div>
                {paid > 0 && <div className="paid-row"><span>Ya cobrado</span><strong>-{money.format(paid)}</strong></div>}
                <div className="grand-total"><span>{paid > 0 ? 'Pendiente' : 'Total'}</span><strong>{money.format(remaining)}</strong></div>
              </div>

              {paymentOpen && order ? <div className="payment-box">
                <div className="payment-heading"><div><small>COBRO DE MESA</small><strong>Registrar pago</strong></div><button onClick={() => setPaymentOpen(false)}>Cerrar</button></div>
                <div className="payment-view-tabs"><button className={paymentView === 'items' ? 'active' : ''} onClick={() => setPaymentView('items')}>Por artículos</button><button className={paymentView === 'equal' ? 'active' : ''} onClick={() => setPaymentView('equal')}>A partes iguales</button><button className={paymentView === 'amount' ? 'active' : ''} onClick={() => setPaymentView('amount')}>Importe libre</button></div>
                <div className="payment-methods">
                  <button className={paymentMethod === 'card' ? 'active' : ''} onClick={() => setPaymentMethod('card')}><CreditCard size={16} /> Tarjeta</button>
                  <button className={paymentMethod === 'cash' ? 'active' : ''} onClick={() => setPaymentMethod('cash')}><Banknote size={16} /> Efectivo</button>
                  <button className={paymentMethod === 'split' ? 'active' : ''} onClick={() => setPaymentMethod('split')}><WalletCards size={16} /> Mixto</button>
                </div>
                {paymentView === 'items' ? <div className="item-payment-view"><div className="item-payment-list">{order.lines.map((line) => {
                  const product = products.find((item) => item.id === line.productId)
                  if (!product) return null
                  const paidQuantity = paidLineQuantity(order, line.id)
                  const available = Math.max(0, line.quantity - paidQuantity)
                  const selected = selectedPaymentItems[line.id] ?? 0
                  return <div className={`payable-line ${available === 0 ? 'settled' : ''}`} key={line.id}><div><strong>{product.name}</strong><small>{money.format(lineUnitPrice(line, products))} ud.{paidQuantity > 0 ? ` · ${paidQuantity} ya cobradas` : ''}</small></div><div className="payable-stepper"><button disabled={!selected} onClick={() => setSelectedItemQuantity(line.id, selected - 1, available)}><Minus size={12} /></button><strong>{selected}<small>/{available}</small></strong><button disabled={selected >= available} onClick={() => setSelectedItemQuantity(line.id, selected + 1, available)}><Plus size={12} /></button></div><button className="select-all-items" disabled={!available} onClick={() => setSelectedItemQuantity(line.id, selected === available ? 0 : available, available)}>{available ? selected === available ? 'Quitar' : 'Todo' : <Check size={14} />}</button></div>
                })}</div><div className="selected-payment-total"><span>Selección actual</span><strong>{money.format(selectedItemsTotal)}</strong></div>{selectedItemsTotal > remaining + .01 && <p className="payment-selection-warning">La selección supera el saldo pendiente. Reduce algún artículo o usa importe libre.</p>}<button className="confirm-payment" disabled={!selectedItemsTotal || selectedItemsTotal > remaining + .01} onClick={handleItemPayment}><Check size={17} /> Cobrar artículos seleccionados · {money.format(selectedItemsTotal)}</button></div>
                  : paymentView === 'equal' ? <div className="equal-payment-view"><div className="equal-parts"><button onClick={() => setSplitParts((parts) => Math.max(1, parts - 1))}><Minus size={14} /></button><div><strong>{splitParts}</strong><small>partes pendientes</small></div><button onClick={() => setSplitParts((parts) => Math.min(20, parts + 1))}><Plus size={14} /></button></div><p>Se cobra una parte ahora. Tras cada pago, SalaGrid recalcula las partes restantes manteniendo el reparto equitativo.</p><div className="equal-share"><span>Importe de esta parte</span><strong>{money.format(remaining / splitParts)}</strong></div><button className="confirm-payment" onClick={handleEqualPayment}><Users size={17} /> Cobrar 1 de {splitParts} partes · {money.format(remaining / splitParts)}</button></div>
                    : <><div className="payment-amount"><label><span>Importe</span><div><input autoFocus value={paymentAmount} inputMode="decimal" placeholder="0,00" onChange={(event) => setPaymentAmount(event.target.value)} /><strong>€</strong></div></label><button onClick={() => setPaymentAmount((remaining / 2).toFixed(2))}>50%</button><button onClick={() => setPaymentAmount(remaining.toFixed(2))}>Todo</button></div><button className="confirm-payment" disabled={!paymentAmount} onClick={handlePayment}><Check size={17} /> Confirmar {paymentAmount ? money.format(Number(paymentAmount.replace(',', '.')) || 0) : 'cobro'}</button></>}
              </div> : <div className="ticket-actions">
                <button className="send-order" disabled={!order || pendingItems === 0} onClick={() => order && sendOrderToKitchen(order.id)}><ChefHat size={17} /> {pendingItems ? `Enviar nueva comanda · ${pendingItems}` : orderTickets.length ? 'Todo enviado a cocina' : 'Añade artículos'}</button>
                <button className="charge-order" disabled={!order?.lines.length} onClick={() => { setPaymentAmount(remaining.toFixed(2)); setSelectedPaymentItems({}); setSplitParts(Math.max(2, order?.covers ?? 2)); setPaymentView('items'); setPaymentOpen(true) }}><CreditCard size={17} /> Cobrar <strong>{money.format(remaining)}</strong></button>
              </div>}
            </footer>
          </> : <div className="empty-ticket"><h2>No hay mesas en este espacio</h2></div>}
        </section>

        <aside className="catalog-panel">
          <div className="catalog-heading"><div><small>{catalogMode === 'menu' && selectedTable ? `AÑADIENDO A ${selectedTable.name.toUpperCase()}` : 'OPERACIONES'}</small><strong>{catalogMode === 'menu' ? 'Menú de mesa' : 'Inventario'}</strong></div><div className="catalog-tabs"><button className={catalogMode === 'menu' ? 'active' : ''} onClick={() => setCatalogMode('menu')}><ShoppingBag size={14} /> Carta</button><button className={catalogMode === 'stock' ? 'active' : ''} onClick={() => setCatalogMode('stock')}><Package size={14} /> Stock</button></div></div>
          <label className="catalog-search"><Search size={16} /><input value={query} placeholder="Buscar artículo…" onChange={(event) => setQuery(event.target.value)} /></label>
          <div className="category-strip"><button className={category === 'all' ? 'active' : ''} onClick={() => setCategory('all')}>Todos</button>{(Object.keys(categoryLabels) as ProductCategory[]).map((id) => <button className={category === id ? 'active' : ''} key={id} onClick={() => setCategory(id)}>{categoryLabels[id]}</button>)}</div>
          <div className={`product-grid ${catalogMode}`}>
            {visibleProducts.map((product) => catalogMode === 'menu' ? <button className="product-card" disabled={!product.available || product.stock <= 0 || !selectedTable} key={product.id} onClick={() => handleAddProduct(product.id)}>
              <span className="product-code" style={{ '--product-accent': product.accent } as React.CSSProperties}>{categoryIcons[product.category]}</span>
              <span className="product-copy"><strong>{product.name}</strong><small>{product.stock <= product.minimumStock ? `Stock bajo · ${product.stock}` : `${product.stock} disponibles`}{product.allergens?.length ? ` · ${product.allergens.length} alérg.` : ''}</small></span>
              <span className="product-price">{money.format(product.price)}</span><Plus className="product-add" size={15} />
            </button> : <div className={`stock-card ${product.stock <= product.minimumStock ? 'low' : ''}`} key={product.id}>
              <span className="stock-dot" style={{ background: product.accent }} /><div><strong>{product.name}</strong><small>Mínimo {product.minimumStock} uds. · {product.available ? 'En carta' : 'Oculto'}</small></div>
              <div className="stock-control"><button onClick={() => adjustStock(product.id, -1)}><Minus size={12} /></button><strong>{product.stock}</strong><button onClick={() => adjustStock(product.id, 1)}><Plus size={12} /></button></div>
              <button className={`availability-toggle ${product.available ? 'on' : ''}`} aria-label="Alternar disponibilidad" onClick={() => toggleAvailability(product.id)}><i /></button>
            </div>)}
          </div>
          <div className="catalog-tip"><Coffee size={18} /><div><strong>Consejo operativo</strong><small>El inventario se descuenta al cerrar por completo una mesa.</small></div></div>
        </aside>
      </div>
    </main>
  )
}

function Kpi({ icon, label, value, detail, alert = false }: { icon: React.ReactNode; label: string; value: string; detail: string; alert?: boolean }) {
  return <div className={`service-kpi ${alert ? 'alert' : ''}`}><span className="kpi-icon">{icon}</span><div><small>{label}</small><strong>{value}</strong><span>{detail}</span></div></div>
}
