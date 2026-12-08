import { Printer, X } from 'lucide-react'
import { adjustedLineQuantity, billableLineQuantity, lineUnitPrice, orderGross, orderSubtotal, orderTax, paidAmount, CENT } from '../../domain/index.ts'
import type { Product, TableOrder } from '../../types/service.ts'
import { methodLabels, money } from './format.ts'

type Props = { order: TableOrder; tableName: string; products: Product[]; onClose: () => void }

export function Receipt({ order, tableName, products, onClose }: Props) {
  const subtotal = orderSubtotal(order, products)
  const gross = orderGross(order, products)
  const paid = paidAmount(order)
  const remaining = Math.max(0, gross - paid)
  return <div className="receipt-overlay" role="dialog" aria-modal="true" aria-label="Vista previa del ticket">
    <div className="receipt-modal">
      <div className="receipt-actions">
        <button onClick={onClose}><X size={16} /> Cerrar</button>
        <button className="print-receipt" onClick={() => window.print()}><Printer size={16} /> Imprimir</button>
      </div>
      <article className="printable-receipt">
        <header><h1>LA ESQUINA</h1><p>Madrid</p><small>{tableName}</small></header>
        <div className="receipt-meta">
          <span>Cuenta {order.id.slice(0, 8).toUpperCase()}</span>
          <span>{new Date(order.openedAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</span>
          <span>{order.covers} comensales</span>
        </div>
        <div className="receipt-lines">
          {order.lines.map((line) => {
            const product = products.find((item) => item.id === line.productId)
            if (!product) return null
            const voided = adjustedLineQuantity(order, line.id, 'void')
            const comp = adjustedLineQuantity(order, line.id, 'complimentary')
            return <div key={line.id}>
              <span>{line.quantity} × {product.name}{line.modifiers.length > 0 && <small>{line.modifiers.map((modifier) => modifier.name).join(', ')}</small>}</span>
              <strong>{money.format(lineUnitPrice(line, products) * billableLineQuantity(order, line.id))}</strong>
              {voided > 0 && <em>− {voided} anulada{voided === 1 ? '' : 's'}</em>}
              {comp > 0 && <em>− {comp} invitada{comp === 1 ? '' : 's'}</em>}
            </div>
          })}
        </div>
        <div className="receipt-totals">
          <span>Subtotal <strong>{money.format(subtotal)}</strong></span>
          {order.discount > 0 && <span>Descuento {order.discount}% <strong>−{money.format(subtotal - gross)}</strong></span>}
          <span>IVA incluido (10 %) <strong>{money.format(orderTax(order, products))}</strong></span>
          {paid > 0 && <span>Pagado <strong>−{money.format(paid)}</strong></span>}
          <span className="receipt-grand">{remaining > CENT ? 'PENDIENTE' : 'TOTAL'} <strong>{money.format(remaining > CENT ? remaining : gross)}</strong></span>
        </div>
        {order.payments.length > 0 && <div className="receipt-payments">
          <strong>PAGOS</strong>
          {order.payments.map((payment) => <span key={payment.id}>{methodLabels[payment.method]}{payment.authCode ? ` · AUT ${payment.authCode}` : ''}{payment.reference ? ` · ${payment.reference}` : ''}<b>{money.format(payment.amount)}</b></span>)}
        </div>}
        <footer><strong>Gracias por su visita</strong><span>Ticket de demostración, no válido como factura</span></footer>
      </article>
    </div>
  </div>
}
