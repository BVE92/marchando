import { useState } from 'react'
import { Lock, Printer } from 'lucide-react'
import { lastClosingAt, salesSince, type SalesReport } from '../domain/index.ts'
import { useNow } from '../hooks/useNow.ts'
import { closeCash } from '../store/actions.ts'
import { useVenueStore } from '../store/venueStore.ts'
import type { CashClosing, ProductCategory } from '../types/service.ts'
import { categoryLabels, money, timeOf } from './service/format.ts'
import './CashView.css'

const CHART_HEIGHT = 168

/** Caja: today's takings since the last Z, and the Z close itself. */
export function CashView() {
  const venue = useVenueStore((state) => state.venue)
  const now = useNow(15_000)
  const [printing, setPrinting] = useState<CashClosing | null>(null)
  if (!venue) return null
  const from = lastClosingAt(venue)
  const report = salesSince(venue, from, new Date(now).toISOString())
  const openBills = venue.service.orders.filter((order) => order.status !== 'closed').length
  const closings = [...venue.service.closings].reverse()

  return <main className="cash">
    <section className="cash-main">
      <header className="cash-head">
        <div>
          <span className="label">{venue.service.closings.length ? `Desde el cierre Z-${String(venue.service.closings.length).padStart(3, '0')} · ${timeOf(from)}` : 'Desde la apertura'}</span>
          <h1 className="cash-hero">{money.format(report.gross)}</h1>
          <p>{report.orders} cuentas cobradas · {report.covers} comensales · ticket medio {money.format(report.averageTicket)}</p>
        </div>
        <div className="cash-close">
          <button className="btn btn-accent" disabled={!report.orders} onClick={() => { if (window.confirm(`¿Cerrar caja con ${money.format(report.gross)}? Las ventas siguientes irán al próximo cierre.`)) closeCash() }}>
            <Lock size={16} /> Cerrar caja
          </button>
          {openBills > 0 && <small>{openBills} {openBills === 1 ? 'cuenta sigue abierta' : 'cuentas siguen abiertas'} y no entran en este cierre</small>}
        </div>
      </header>

      <div className="cash-tiles">
        <Tile label="Tarjeta" value={report.byMethod.card + report.byMethod.split} share={report.gross} />
        <Tile label="Efectivo" value={report.byMethod.cash} share={report.gross} />
        <Tile label="IVA repercutido" value={report.tax} />
        <Tile label="Invitaciones" value={report.complimentary.amount} note={`${report.complimentary.units} uds.`} />
        <Tile label="Anulaciones" value={report.voided.amount} note={`${report.voided.units} uds.`} />
      </div>

      <div className="cash-charts">
        <figure className="cash-card">
          <figcaption>Ventas por hora</figcaption>
          <HourlyBars data={report.byHour} />
        </figure>
        <figure className="cash-card">
          <figcaption>Por familia</figcaption>
          <CategoryBars report={report} />
        </figure>
        <figure className="cash-card">
          <figcaption>Lo más vendido</figcaption>
          <ol className="top-products">
            {report.topProducts.map((item) => <li key={item.productId}><span>{item.name}</span><small>{item.units} uds.</small><strong>{money.format(item.gross)}</strong></li>)}
            {!report.topProducts.length && <li className="muted">Sin ventas todavía</li>}
          </ol>
        </figure>
      </div>
    </section>

    <aside className="cash-history">
      <h2>Cierres</h2>
      {closings.map((closing) => <button key={closing.id} className="closing-row" onClick={() => setPrinting(closing)}>
        <strong>Z-{String(closing.number).padStart(3, '0')}</strong>
        <span>{new Date(closing.closedAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} · {closing.closedBy}</span>
        <b>{money.format(closing.gross)}</b>
      </button>)}
      {!closings.length && <p className="muted">Todavía no se ha cerrado caja hoy.</p>}
    </aside>

    {printing && <ZReport closing={printing} onClose={() => setPrinting(null)} />}
  </main>
}

function Tile({ label, value, share, note }: { label: string; value: number; share?: number; note?: string }) {
  return <div className="cash-tile">
    <span className="label">{label}</span>
    <strong>{money.format(value)}</strong>
    <small>{share ? `${Math.round((value / share) * 100)} % del total` : note ?? ' '}</small>
  </div>
}

/** Single series, so one hue and no legend; the exact value shows on hover/focus. */
function HourlyBars({ data }: { data: SalesReport['byHour'] }) {
  const [active, setActive] = useState<number | null>(null)
  if (!data.length) return <p className="muted chart-empty">Sin ventas todavía</p>
  const max = Math.max(...data.map((item) => item.gross))
  return <div className="hour-chart" role="img" aria-label={data.map((item) => `${item.label}: ${money.format(item.gross)}`).join(', ')}>
    <div className="hour-bars" style={{ height: CHART_HEIGHT }}>
      {data.map((item) => <button key={item.hour} className={`hour-bar ${active === item.hour ? 'active' : ''}`}
        style={{ height: `${Math.max(2, (item.gross / max) * 100)}%` }} aria-label={`${item.label}: ${money.format(item.gross)}`}
        onMouseEnter={() => setActive(item.hour)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(item.hour)} onBlur={() => setActive(null)}>
        {active === item.hour && <span className="bar-tip">{money.format(item.gross)}</span>}
      </button>)}
    </div>
    <div className="hour-axis">{data.map((item) => <span key={item.hour}>{item.label}</span>)}</div>
  </div>
}

function CategoryBars({ report }: { report: SalesReport }) {
  const entries = (Object.entries(report.byCategory) as Array<[ProductCategory, number]>).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...entries.map(([, value]) => value))
  if (!entries.length) return <p className="muted chart-empty">Sin ventas todavía</p>
  return <ul className="category-bars">
    {entries.map(([category, value]) => <li key={category}>
      <span>{categoryLabels[category]}</span>
      <div className="category-track"><i style={{ width: `${(value / max) * 100}%` }} /></div>
      <strong>{money.format(value)}</strong>
    </li>)}
  </ul>
}

function ZReport({ closing, onClose }: { closing: CashClosing; onClose: () => void }) {
  return <div className="receipt-overlay" role="dialog" aria-modal="true" aria-label="Informe Z">
    <div className="receipt-modal">
      <div className="receipt-actions">
        <button onClick={onClose}>Cerrar</button>
        <button className="print-receipt" onClick={() => window.print()}><Printer size={16} /> Imprimir</button>
      </div>
      <article className="printable-receipt">
        <header><h1>LA ESQUINA</h1><p>Informe Z-{String(closing.number).padStart(3, '0')}</p><small>{new Date(closing.closedAt).toLocaleString('es-ES')}</small></header>
        <div className="receipt-totals">
          <span>Cuentas <strong>{closing.orders}</strong></span>
          <span>Comensales <strong>{closing.covers}</strong></span>
          <span>Tarjeta <strong>{money.format(closing.card)}</strong></span>
          <span>Efectivo <strong>{money.format(closing.cash)}</strong></span>
          <span className="receipt-grand">TOTAL <strong>{money.format(closing.gross)}</strong></span>
        </div>
        <footer><strong>Cerrado por {closing.closedBy}</strong><span>Documento de demostración</span></footer>
      </article>
    </div>
  </div>
}
