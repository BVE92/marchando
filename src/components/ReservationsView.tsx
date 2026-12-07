import { useState } from 'react'
import { Check, Phone, Users, X } from 'lucide-react'
import { useFloorPlanStore } from '../store/floorPlanStore'
import { useServiceStore } from '../store/serviceStore'
import type { FloorSpace } from '../types/floorPlan'
import type { Reservation } from '../types/service'
import './ReservationsView.css'

const timeText = (iso: string) => new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const dateInput = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function ReservationsView({ space }: { space: FloorSpace }) {
  const reservations = useServiceStore((state) => state.reservations)
  const addReservation = useServiceStore((state) => state.addReservation)
  const assignReservation = useServiceStore((state) => state.assignReservation)
  const setReservationStatus = useServiceStore((state) => state.setReservationStatus)
  const openOrder = useServiceStore((state) => state.openOrder)
  const updateTable = useFloorPlanStore((state) => state.updateTable)
  const [guestName, setGuestName] = useState('')
  const [phone, setPhone] = useState('')
  const [partySize, setPartySize] = useState(2)
  const [time, setTime] = useState('20:30')
  const [tableId, setTableId] = useState('')
  const [notes, setNotes] = useState('')
  const [filter, setFilter] = useState<'all' | 'booked' | 'seated'>('all')

  const active = reservations.filter((reservation) => reservation.status !== 'cancelled' && reservation.status !== 'completed').sort((a, b) => a.time.localeCompare(b.time))
  const visible = active.filter((reservation) => filter === 'all' || reservation.status === filter)
  const bookedCovers = active.filter((reservation) => reservation.status === 'booked').reduce((sum, reservation) => sum + reservation.partySize, 0)
  const unassigned = active.filter((reservation) => reservation.status === 'booked' && !reservation.tableId).length

  const createReservation = () => {
    if (!guestName.trim() || !time) return
    const reservationTime = new Date(`${dateInput()}T${time}:00`).toISOString()
    addReservation({ guestName: guestName.trim(), phone: phone.trim(), partySize, time: reservationTime, tableId: tableId || undefined, notes: notes.trim() })
    if (tableId) updateTable(tableId, { status: 'reserved' }, false)
    setGuestName(''); setPhone(''); setPartySize(2); setTableId(''); setNotes('')
  }

  const seatReservation = (reservation: Reservation) => {
    if (!reservation.tableId) return
    setReservationStatus(reservation.id, 'seated')
    updateTable(reservation.tableId, { status: 'occupied' }, false)
    openOrder(reservation.tableId, reservation.partySize)
  }

  const cancelReservation = (reservation: Reservation) => {
    setReservationStatus(reservation.id, 'cancelled')
    if (reservation.tableId) updateTable(reservation.tableId, { status: 'free' }, false)
  }

  const today = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  return <main className="bookings">
    <section className="bookings-day">
      <header className="bookings-head">
        <div>
          <h1>Reservas · <span>{today}</span></h1>
          <p>{active.length} reservas · {bookedCovers} cubiertos por llegar{unassigned > 0 && <> · <b className="warn">{unassigned} sin mesa</b></>}</p>
        </div>
        <div className="seg">
          {([['all', 'Todas'], ['booked', 'Por llegar'], ['seated', 'Sentadas']] as const).map(([id, label]) => <button key={id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      </header>
      <div className="bookings-list">
        {visible.map((reservation) => {
          const table = space.tables.find((item) => item.id === reservation.tableId)
          return <article className={`booking ${reservation.status}`} key={reservation.id}>
            <time>{timeText(reservation.time)}</time>
            <div className="booking-guest">
              <strong>{reservation.guestName}</strong>
              <span><Users size={14} /> {reservation.partySize}{reservation.phone && <><Phone size={13} /> {reservation.phone}</>}</span>
              {reservation.notes && <small>{reservation.notes}</small>}
            </div>
            {reservation.status === 'seated'
              ? <span className="booking-seated"><Check size={16} /> En {table?.name ?? 'mesa'}</span>
              : <>
                <select aria-label={`Mesa para ${reservation.guestName}`} value={reservation.tableId ?? ''} onChange={(event) => {
                  const nextTableId = event.target.value || undefined
                  assignReservation(reservation.id, nextTableId)
                  if (nextTableId) updateTable(nextTableId, { status: 'reserved' }, false)
                }}><option value="">Sin mesa</option>{space.tables.map((item) => <option disabled={item.status === 'occupied' && item.id !== reservation.tableId} key={item.id} value={item.id}>{item.name} · {item.seats} pl.{item.status === 'occupied' ? ' · ocupada' : ''}</option>)}</select>
                <div className="booking-actions">
                  <button className="btn btn-primary" disabled={!reservation.tableId} title={reservation.tableId ? undefined : 'Asigna una mesa primero'} onClick={() => seatReservation(reservation)}>Sentar</button>
                  <button className="btn btn-ghost" aria-label={`Cancelar reserva de ${reservation.guestName}`} title="Cancelar reserva" onClick={() => cancelReservation(reservation)}><X size={18} /></button>
                </div>
              </>}
          </article>
        })}
        {!visible.length && <p className="bookings-empty">No hay reservas en esta vista.</p>}
      </div>
    </section>

    <aside className="booking-form">
      <h2>Nueva reserva</h2>
      <label><span className="label">Nombre</span><input value={guestName} placeholder="Nombre del cliente" onChange={(event) => setGuestName(event.target.value)} /></label>
      <div className="form-row">
        <label><span className="label">Teléfono</span><input value={phone} inputMode="tel" placeholder="600 000 000" onChange={(event) => setPhone(event.target.value)} /></label>
        <label className="narrow"><span className="label">Personas</span><input type="number" min="1" max="30" value={partySize} onChange={(event) => setPartySize(Math.max(1, Number(event.target.value)))} /></label>
      </div>
      <div className="form-row">
        <label><span className="label">Día</span><input type="date" value={dateInput()} disabled /></label>
        <label><span className="label">Hora</span><input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
      </div>
      <label><span className="label">Mesa</span><select value={tableId} onChange={(event) => setTableId(event.target.value)}><option value="">Decidir a la llegada</option>{space.tables.filter((table) => table.status !== 'occupied').map((table) => <option value={table.id} key={table.id}>{table.name} · {table.seats} plazas</option>)}</select></label>
      <label><span className="label">Notas</span><textarea value={notes} placeholder="Alergias, trona, cumpleaños…" onChange={(event) => setNotes(event.target.value)} /></label>
      <button className="btn btn-primary btn-block" disabled={!guestName.trim()} onClick={createReservation}>Guardar reserva</button>
    </aside>
  </main>
}
