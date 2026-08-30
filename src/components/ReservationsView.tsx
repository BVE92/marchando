import { useState } from 'react'
import { CalendarDays, Check, Clock3, MapPin, Phone, Plus, UserRoundCheck, Users, X } from 'lucide-react'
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

  return <main className="reservations-shell">
    <header className="reservations-command">
      <div className="reservations-title"><span><CalendarDays size={22} /></span><div><small>AGENDA DE SALA</small><h1>Reservas de hoy</h1><p>{new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</p></div></div>
      <ReservationMetric label="Reservas activas" value={String(active.length)} detail={`${bookedCovers} cubiertos previstos`} />
      <ReservationMetric label="Sin mesa" value={String(unassigned)} detail={unassigned ? 'Requieren asignación' : 'Todo organizado'} alert={unassigned > 0} />
      <ReservationMetric label="Capacidad" value={`${space.tables.reduce((sum, table) => sum + table.seats, 0)}`} detail={`${space.tables.length} mesas en ${space.name}`} />
    </header>

    <section className="reservations-layout">
      <div className="reservations-agenda">
        <header><div><small>PLANIFICACIÓN</small><h2>Llegadas y asignaciones</h2></div><div className="reservation-filters"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>Todas</button><button className={filter === 'booked' ? 'active' : ''} onClick={() => setFilter('booked')}>Pendientes</button><button className={filter === 'seated' ? 'active' : ''} onClick={() => setFilter('seated')}>Sentadas</button></div></header>
        <div className="reservation-list">
          {visible.map((reservation) => {
            const table = space.tables.find((item) => item.id === reservation.tableId)
            return <article className={`reservation-card ${reservation.status}`} key={reservation.id}>
              <div className="reservation-time"><Clock3 size={15} /><strong>{timeText(reservation.time)}</strong><small>{reservation.status === 'seated' ? 'EN SALA' : 'RESERVA'}</small></div>
              <div className="reservation-guest"><strong>{reservation.guestName}</strong><span><Users size={12} /> {reservation.partySize} personas {reservation.phone && <><i /> <Phone size={11} /> {reservation.phone}</>}</span>{reservation.notes && <small>{reservation.notes}</small>}</div>
              <div className="reservation-table-select"><label><MapPin size={12} /> Mesa asignada</label><select value={reservation.tableId ?? ''} disabled={reservation.status === 'seated'} onChange={(event) => {
                const nextTableId = event.target.value || undefined
                assignReservation(reservation.id, nextTableId)
                if (nextTableId) updateTable(nextTableId, { status: 'reserved' }, false)
              }}><option value="">Sin asignar</option>{space.tables.map((item) => <option disabled={item.status === 'occupied' && item.id !== reservation.tableId} key={item.id} value={item.id}>{item.name} · {item.seats} plazas{item.status === 'occupied' ? ' · ocupada' : ''}</option>)}</select></div>
              <div className="reservation-actions">{reservation.status === 'booked' ? <><button className="seat-guest" disabled={!reservation.tableId} onClick={() => seatReservation(reservation)}><UserRoundCheck size={15} /> Sentar</button><button className="cancel-booking" aria-label={`Cancelar reserva de ${reservation.guestName}`} onClick={() => cancelReservation(reservation)}><X size={16} /></button></> : <button className="seated-label"><Check size={15} /> Mesa {table?.name.replace('Mesa ', '')}</button>}</div>
            </article>
          })}
          {!visible.length && <div className="empty-reservations"><CalendarDays size={31} /><strong>No hay reservas en esta vista</strong><small>Las nuevas reservas aparecerán aquí ordenadas por hora.</small></div>}
        </div>
      </div>

      <aside className="new-reservation-panel">
        <header><span><Plus size={18} /></span><div><small>NUEVA ENTRADA</small><h2>Añadir reserva</h2></div></header>
        <label><span>Nombre del cliente</span><input value={guestName} placeholder="Nombre y apellidos" onChange={(event) => setGuestName(event.target.value)} /></label>
        <div className="reservation-form-row"><label><span>Teléfono</span><input value={phone} placeholder="600 000 000" onChange={(event) => setPhone(event.target.value)} /></label><label><span>Comensales</span><input type="number" min="1" max="30" value={partySize} onChange={(event) => setPartySize(Math.max(1, Number(event.target.value)))} /></label></div>
        <div className="reservation-form-row"><label><span>Fecha</span><input type="date" value={dateInput()} disabled /></label><label><span>Hora</span><input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label></div>
        <label><span>Mesa inicial</span><select value={tableId} onChange={(event) => setTableId(event.target.value)}><option value="">Asignar más tarde</option>{space.tables.filter((table) => table.status !== 'occupied').map((table) => <option value={table.id} key={table.id}>{table.name} · {table.seats} plazas</option>)}</select></label>
        <label><span>Notas y preferencias</span><textarea value={notes} placeholder="Alergias, celebración, ubicación preferida…" onChange={(event) => setNotes(event.target.value)} /></label>
        <button className="create-reservation" disabled={!guestName.trim()} onClick={createReservation}><CalendarDays size={16} /> Confirmar reserva</button>
        <div className="reservation-form-tip"><MapPin size={17} /><p><strong>Asignación flexible</strong><span>Puedes crear la reserva sin mesa y decidirla cuando llegue el cliente.</span></p></div>
      </aside>
    </section>
  </main>
}

function ReservationMetric({ label, value, detail, alert = false }: { label: string; value: string; detail: string; alert?: boolean }) {
  return <div className={`reservation-metric ${alert ? 'alert' : ''}`}><small>{label}</small><strong>{value}</strong><span>{detail}</span></div>
}
