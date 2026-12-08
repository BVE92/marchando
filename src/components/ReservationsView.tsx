import { useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Phone, Users, X } from 'lucide-react'
import { liveTables, localDate } from '../domain/index.ts'
import { useNow } from '../hooks/useNow.ts'
import { addReservation, assignReservation, cancelReservation, seatReservation } from '../store/actions.ts'
import { useVenue } from '../store/venueStore.ts'
import './ReservationsView.css'

const timeText = (iso: string) => new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const dayTitle = (day: string) => new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00:00`))
const shiftDay = (day: string, delta: number) => {
  const date = new Date(`${day}T12:00:00`)
  date.setDate(date.getDate() + delta)
  return localDate(date)
}

export function ReservationsView() {
  const reservations = useVenue((venue) => venue.service.reservations)
  const service = useVenue((venue) => venue.service)
  const spaces = useVenue((venue) => venue.floor.spaces)
  const now = useNow()
  const today = localDate(new Date(now))
  const [day, setDay] = useState(today)
  const [filter, setFilter] = useState<'all' | 'booked' | 'seated'>('all')
  const tables = liveTables({ service }, spaces.flatMap((space) => space.tables), now)

  const ofDay = reservations
    .filter((reservation) => localDate(new Date(reservation.time)) === day && reservation.status !== 'cancelled' && reservation.status !== 'completed')
    .sort((a, b) => a.time.localeCompare(b.time))
  const visible = ofDay.filter((reservation) => filter === 'all' || reservation.status === filter)
  const bookedCovers = ofDay.filter((reservation) => reservation.status === 'booked').reduce((sum, reservation) => sum + reservation.partySize, 0)
  const unassigned = ofDay.filter((reservation) => reservation.status === 'booked' && !reservation.tableId).length

  return <main className="bookings">
    <section className="bookings-day">
      <header className="bookings-head">
        <div>
          <div className="day-switch">
            <button className="btn btn-ghost" aria-label="Día anterior" disabled={day <= today} onClick={() => setDay(shiftDay(day, -1))}><ChevronLeft size={18} /></button>
            <h1>Reservas · <span>{day === today ? 'hoy' : dayTitle(day)}</span></h1>
            <button className="btn btn-ghost" aria-label="Día siguiente" onClick={() => setDay(shiftDay(day, 1))}><ChevronRight size={18} /></button>
          </div>
          <p>{ofDay.length} reservas · {bookedCovers} cubiertos por llegar{unassigned > 0 && <> · <b className="warn">{unassigned} sin mesa</b></>}</p>
        </div>
        <div className="seg">
          {([['all', 'Todas'], ['booked', 'Por llegar'], ['seated', 'Sentadas']] as const).map(([id, label]) => <button key={id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      </header>
      <div className="bookings-list">
        {visible.map((reservation) => {
          const table = tables.find((entry) => entry.table.id === reservation.tableId)
          const isToday = day === today
          return <article className={`booking ${reservation.status}`} key={reservation.id}>
            <time>{timeText(reservation.time)}</time>
            <div className="booking-guest">
              <strong>{reservation.guestName}</strong>
              <span><Users size={14} /> {reservation.partySize}{reservation.phone && <><Phone size={13} /> {reservation.phone}</>}</span>
              {reservation.notes && <small>{reservation.notes}</small>}
            </div>
            {reservation.status === 'seated'
              ? <span className="booking-seated"><Check size={16} /> En {table?.table.name ?? 'mesa'}</span>
              : <>
                <select aria-label={`Mesa para ${reservation.guestName}`} value={reservation.tableId ?? ''} onChange={(event) => assignReservation(reservation.id, event.target.value || undefined)}>
                  <option value="">Sin mesa</option>
                  {tables.map((entry) => <option key={entry.table.id} value={entry.table.id}>{entry.table.name} · {entry.table.seats} pl.{entry.order && isToday ? ' · ocupada' : ''}</option>)}
                </select>
                <div className="booking-actions">
                  <button className="btn btn-primary" disabled={!reservation.tableId || !isToday || !!table?.order}
                    title={!isToday ? 'Solo se sienta el día de la reserva' : !reservation.tableId ? 'Asigna una mesa primero' : table?.order ? 'La mesa sigue ocupada' : undefined}
                    onClick={() => seatReservation(reservation.id)}>Sentar</button>
                  <button className="btn btn-ghost" aria-label={`Cancelar reserva de ${reservation.guestName}`} title="Cancelar reserva" onClick={() => cancelReservation(reservation.id)}><X size={18} /></button>
                </div>
              </>}
          </article>
        })}
        {!visible.length && <p className="bookings-empty">No hay reservas en esta vista.</p>}
      </div>
    </section>
    <BookingForm key={day} day={day} minDay={today} tables={tables.map((entry) => entry.table)} />
  </main>
}

function BookingForm({ day, minDay, tables }: { day: string; minDay: string; tables: Array<{ id: string; name: string; seats: number }> }) {
  const [guestName, setGuestName] = useState('')
  const [phone, setPhone] = useState('')
  const [partySize, setPartySize] = useState(2)
  const [date, setDate] = useState(day)
  const [time, setTime] = useState('21:00')
  const [tableId, setTableId] = useState('')
  const [notes, setNotes] = useState('')
  const save = () => {
    if (!guestName.trim() || !time || !date) return
    const ok = addReservation({ guestName: guestName.trim(), phone: phone.trim(), partySize, time: new Date(`${date}T${time}:00`).toISOString(), tableId: tableId || undefined, notes: notes.trim() })
    if (ok) { setGuestName(''); setPhone(''); setPartySize(2); setTableId(''); setNotes('') }
  }
  return <aside className="booking-form">
    <h2>Nueva reserva</h2>
    <label><span className="label">Nombre</span><input value={guestName} placeholder="Nombre del cliente" onChange={(event) => setGuestName(event.target.value)} /></label>
    <div className="form-row">
      <label><span className="label">Teléfono</span><input value={phone} inputMode="tel" placeholder="600 000 000" onChange={(event) => setPhone(event.target.value)} /></label>
      <label className="narrow"><span className="label">Personas</span><input type="number" min="1" max="30" value={partySize} onChange={(event) => setPartySize(Math.max(1, Number(event.target.value)))} /></label>
    </div>
    <div className="form-row">
      <label><span className="label">Día</span><input type="date" min={minDay} value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label><span className="label">Hora</span><input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
    </div>
    <label><span className="label">Mesa</span><select value={tableId} onChange={(event) => setTableId(event.target.value)}><option value="">Decidir a la llegada</option>{tables.map((table) => <option value={table.id} key={table.id}>{table.name} · {table.seats} plazas</option>)}</select></label>
    <label><span className="label">Notas</span><textarea value={notes} placeholder="Alergias, trona, cumpleaños…" onChange={(event) => setNotes(event.target.value)} /></label>
    <button className="btn btn-primary btn-block" disabled={!guestName.trim()} onClick={save}>Guardar reserva</button>
  </aside>
}
