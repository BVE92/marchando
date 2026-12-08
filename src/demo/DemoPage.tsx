import { useState } from 'react'
import { ExternalLink, RotateCcw } from 'lucide-react'
import './DemoPage.css'

const repoUrl = import.meta.env.VITE_REPO_URL as string | undefined

/** Resets the shared demo with a throwaway session that never touches the visitor's stored login. */
async function resetSharedDemo(): Promise<string> {
  const login = await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'manager' }) })
  if (!login.ok) return 'No se pudo conectar con el servidor'
  const { token } = await login.json() as { token: string }
  const reset = await fetch('/api/demo/reset', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
  if (reset.ok) return 'Servicio de ejemplo restablecido'
  const { error } = await reset.json().catch(() => ({ error: undefined })) as { error?: string }
  return error ?? 'No se pudo restablecer'
}

export function DemoPage() {
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reset = async () => {
    setBusy(true)
    setMessage(await resetSharedDemo())
    setBusy(false)
  }

  return (
    <div className="demo-page">
      <header className="demo-head">
        <div className="wordmark">marchando<span>.</span></div>
        <p>Sala y cocina conectadas en tiempo real. Pide algo a la izquierda, pulsa <strong>Marchar</strong> y míralo aparecer en cocina; cuando cocina lo deja en el pase, la mesa se ilumina en sala. Si no tocas nada, el personal simulado sigue trabajando.</p>
        <div className="demo-actions">
          <button onClick={() => void reset()} disabled={busy}><RotateCcw size={15} /> {busy ? 'Restableciendo…' : 'Restablecer demo'}</button>
          <a href="/">Abrir la app completa <ExternalLink size={14} /></a>
          {repoUrl && <a href={repoUrl} target="_blank" rel="noopener noreferrer">Código fuente <ExternalLink size={14} /></a>}
        </div>
        {message && <p className="demo-message" role="status">{message}</p>}
      </header>
      <main className="demo-frames">
        <section aria-label="Sala">
          <h2><span className="dot waiter" />Sala · camarero</h2>
          <iframe title="Vista de sala" src="/?embed=waiter" />
        </section>
        <section aria-label="Cocina">
          <h2><span className="dot kitchen" />Cocina · pantalla KDS</h2>
          <iframe title="Vista de cocina" src="/?embed=kitchen" />
        </section>
      </main>
    </div>
  )
}
