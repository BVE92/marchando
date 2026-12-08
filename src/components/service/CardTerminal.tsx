import { useEffect, useState } from 'react'
import { Nfc, X } from 'lucide-react'
import { money } from './format.ts'

type Phase = 'waiting' | 'processing' | 'approved' | 'declined'

/** Simulated terminal round trip; long enough to read, short enough not to annoy. */
const PROCESSING_MS = 1400
const APPROVED_HOLD_MS = 900

type Props = {
  amount: number
  onApproved: (authCode: string) => void
  onCancel: () => void
}

/**
 * A card terminal ("datáfono") stand-in: shows what the guest would see, then either approves
 * with an authorisation code that is stored on the payment, or declines so the waiter can retry
 * or switch to cash. No real payment provider is involved.
 */
export function CardTerminal({ amount, onApproved, onCancel }: Props) {
  const [phase, setPhase] = useState<Phase>('waiting')
  const [authCode] = useState(() => String(Math.floor(100000 + Math.random() * 900000)))

  useEffect(() => {
    if (phase !== 'approved') return
    const id = setTimeout(() => onApproved(authCode), APPROVED_HOLD_MS)
    return () => clearTimeout(id)
  }, [phase, authCode, onApproved])

  const present = (outcome: 'approved' | 'declined') => {
    setPhase('processing')
    setTimeout(() => setPhase(outcome), PROCESSING_MS)
  }

  return <div className="terminal-overlay" role="dialog" aria-modal="true" aria-label="Datáfono">
    <div className={`terminal ${phase}`}>
      <div className="terminal-screen">
        <span className="terminal-brand">LA ESQUINA · TPV 01</span>
        <strong className="terminal-amount">{money.format(amount)}</strong>
        <p className="terminal-message" aria-live="polite">
          {phase === 'waiting' && 'Acerque, inserte o deslice la tarjeta'}
          {phase === 'processing' && 'Procesando…'}
          {phase === 'approved' && <>Operación aprobada<small>AUT {authCode}</small></>}
          {phase === 'declined' && <>Denegada<small>Tarjeta no autorizada</small></>}
        </p>
        {phase === 'waiting' && <Nfc className="terminal-contactless" size={40} />}
      </div>
      <div className="terminal-actions">
        {(phase === 'waiting' || phase === 'declined') && <>
          <button className="btn btn-pay" onClick={() => present('approved')}>{phase === 'declined' ? 'Reintentar' : 'Simular tarjeta'}</button>
          {phase === 'waiting' && <button className="btn btn-ghost" onClick={() => present('declined')}>Simular rechazo</button>}
        </>}
        <button className="btn btn-ghost terminal-cancel" disabled={phase === 'processing' || phase === 'approved'} onClick={onCancel}><X size={16} /> Cancelar</button>
      </div>
    </div>
  </div>
}
