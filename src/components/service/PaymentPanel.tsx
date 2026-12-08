import { useCallback, useRef, useState } from 'react'
import { Banknote, Check, CreditCard, Minus, Plus, Users, WalletCards } from 'lucide-react'
import { equalShare, itemsAmount, lineUnitPrice, openLineQuantity, orderRemaining, paidLineQuantity, CENT } from '../../domain/index.ts'
import { payAmount, payItems } from '../../store/actions.ts'
import type { PaymentItem, PaymentMethod, Product, TableOrder } from '../../types/service.ts'
import { CardTerminal } from './CardTerminal.tsx'
import { money } from './format.ts'

type View = 'items' | 'equal' | 'amount'

type Props = {
  order: TableOrder
  tableName: string
  products: Product[]
  onClose: () => void
}

type PendingCharge = { amount: number; charge: (authCode?: string) => boolean }

export function PaymentPanel({ order, tableName, products, onClose }: Props) {
  const remaining = orderRemaining(order, products)
  const [view, setView] = useState<View>('items')
  const [method, setMethod] = useState<PaymentMethod>('card')
  const [selected, setSelected] = useState<Record<string, number>>({})
  const [parts, setParts] = useState(Math.max(2, order.covers))
  const [amountText, setAmountText] = useState(remaining.toFixed(2))
  const [terminal, setTerminal] = useState<PendingCharge | null>(null)
  const terminalCharge = useRef<PendingCharge | null>(null)

  const items: PaymentItem[] = Object.entries(selected).map(([lineId, quantity]) => ({ lineId, quantity }))
  const selectedTotal = itemsAmount(order, products, items)
  const share = equalShare(remaining, parts)
  const typedAmount = Number(amountText.replace(',', '.'))

  /** Card payments go through the simulated terminal first; cash is recorded at once. */
  const collect = (amount: number, charge: (authCode?: string) => boolean, after: () => void) => {
    if (method === 'cash') {
      if (charge()) after()
      return
    }
    const pending: PendingCharge = { amount, charge: (authCode) => { const ok = charge(authCode); if (ok) after(); return ok } }
    terminalCharge.current = pending
    setTerminal(pending)
  }
  const settles = (amount: number) => amount >= remaining - CENT

  const approved = useCallback((authCode: string) => {
    const pending = terminalCharge.current
    terminalCharge.current = null
    setTerminal(null)
    pending?.charge(authCode)
  }, [])

  const choose = (lineId: string, quantity: number, maximum: number) => setSelected((current) => {
    const { [lineId]: _previous, ...rest } = current
    const accepted = Math.min(maximum, Math.max(0, quantity))
    return accepted ? { ...rest, [lineId]: accepted } : rest
  })

  return <div className="payment-box">
    <div className="payment-heading">
      <strong>Cobrar {tableName}</strong>
      <button onClick={onClose}>Cerrar</button>
    </div>
    <div className="payment-view-tabs">
      {([['items', 'Por artículos'], ['equal', 'A partes iguales'], ['amount', 'Importe libre']] as const).map(([id, label]) =>
        <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>{label}</button>)}
    </div>
    <div className="payment-methods">
      <button className={method === 'card' ? 'active' : ''} onClick={() => setMethod('card')}><CreditCard size={16} /> Tarjeta</button>
      <button className={method === 'cash' ? 'active' : ''} onClick={() => setMethod('cash')}><Banknote size={16} /> Efectivo</button>
      <button className={method === 'split' ? 'active' : ''} onClick={() => setMethod('split')}><WalletCards size={16} /> Mixto</button>
    </div>

    {view === 'items' && <div className="item-payment-view">
      <div className="item-payment-list">
        {order.lines.map((line) => {
          const product = products.find((item) => item.id === line.productId)
          if (!product) return null
          const paid = paidLineQuantity(order, line.id)
          const available = openLineQuantity(order, line.id)
          const count = selected[line.id] ?? 0
          return <div className={`payable-line ${available === 0 ? 'settled' : ''}`} key={line.id}>
            <div><strong>{product.name}</strong><small>{money.format(lineUnitPrice(line, products))} ud.{paid > 0 ? ` · ${paid} ya cobradas` : ''}</small></div>
            <div className="payable-stepper">
              <button aria-label="Una menos" disabled={!count} onClick={() => choose(line.id, count - 1, available)}><Minus size={12} /></button>
              <strong>{count}<small>/{available}</small></strong>
              <button aria-label="Una más" disabled={count >= available} onClick={() => choose(line.id, count + 1, available)}><Plus size={12} /></button>
            </div>
            <button className="select-all-items" disabled={!available} onClick={() => choose(line.id, count === available ? 0 : available, available)}>
              {available ? (count === available ? 'Quitar' : 'Todo') : <Check size={14} />}
            </button>
          </div>
        })}
      </div>
      <div className="selected-payment-total"><span>Selección</span><strong>{money.format(selectedTotal)}</strong></div>
      <button className="confirm-payment" disabled={!selectedTotal || selectedTotal > remaining + CENT}
        onClick={() => collect(selectedTotal, (authCode) => payItems(order.id, method, items, authCode), () => { setSelected({}); if (settles(selectedTotal)) onClose() })}>
        <Check size={17} /> Cobrar selección · {money.format(selectedTotal)}
      </button>
    </div>}

    {view === 'equal' && <div className="equal-payment-view">
      <div className="equal-parts">
        <button aria-label="Una parte menos" onClick={() => setParts(Math.max(1, parts - 1))}><Minus size={14} /></button>
        <div><strong>{parts}</strong><small>partes pendientes</small></div>
        <button aria-label="Una parte más" onClick={() => setParts(Math.min(20, parts + 1))}><Plus size={14} /></button>
      </div>
      <div className="equal-share"><span>Esta parte</span><strong>{money.format(share)}</strong></div>
      <button className="confirm-payment" disabled={remaining <= CENT}
        onClick={() => collect(share, (authCode) => payAmount(order.id, method, share, authCode), () => { if (parts <= 1) onClose(); else setParts(parts - 1) })}>
        <Users size={17} /> Cobrar 1 de {parts} · {money.format(share)}
      </button>
    </div>}

    {view === 'amount' && <>
      <div className="payment-amount">
        <label><span>Importe</span><div><input autoFocus value={amountText} inputMode="decimal" placeholder="0,00" onChange={(event) => setAmountText(event.target.value)} /><strong>€</strong></div></label>
        <button onClick={() => setAmountText((remaining / 2).toFixed(2))}>50%</button>
        <button onClick={() => setAmountText(remaining.toFixed(2))}>Todo</button>
      </div>
      <button className="confirm-payment" disabled={!(typedAmount > 0)}
        onClick={() => collect(Math.min(typedAmount, remaining), (authCode) => payAmount(order.id, method, typedAmount, authCode), () => { if (settles(typedAmount)) onClose(); else setAmountText('') })}>
        <Check size={17} /> Cobrar {typedAmount > 0 ? money.format(Math.min(typedAmount, remaining)) : ''}
      </button>
    </>}

    {terminal && <CardTerminal amount={terminal.amount} onApproved={approved} onCancel={() => setTerminal(null)} />}
  </div>
}
