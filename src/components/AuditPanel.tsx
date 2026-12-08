import { useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { roleLabels, useAuthStore, type UserRole } from '../store/authStore'

interface AuditEntry {
  id: number
  user_name: string
  user_role: UserRole
  action: string
  simulated: boolean
  created_at: string
}

export function AuditPanel({ onClose }: { onClose: () => void }) {
  const token = useAuthStore((state) => state.token)
  const [withSimulation, setWithSimulation] = useState(false)
  const [reloads, setReloads] = useState(0)
  const requestKey = `${withSimulation}:${reloads}`
  const [result, setResult] = useState<{ key: string; entries: AuditEntry[]; failed: boolean } | null>(null)
  const loading = result?.key !== requestKey
  const entries = result?.entries ?? []
  const failed = !loading && !!result?.failed

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/audit${withSimulation ? '?simulated=1' : ''}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status))
        const data = await response.json() as { entries?: AuditEntry[] }
        setResult({ key: requestKey, entries: data.entries ?? [], failed: false })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.error('Audit log failed to load', error)
        setResult({ key: requestKey, entries: [], failed: true })
      })
    return () => controller.abort()
  }, [token, withSimulation, requestKey])

  return (
    <div className="audit-overlay" role="dialog" aria-modal="true" aria-label="Registro de actividad">
      <aside className="audit-panel">
        <header><div><h2>Actividad</h2></div><button aria-label="Cerrar" onClick={onClose}><X size={18} /></button></header>
        <div className="audit-summary">
          <label className="audit-toggle"><input type="checkbox" checked={withSimulation} onChange={(event) => setWithSimulation(event.target.checked)} /> Incluir simulación</label>
          <button disabled={loading} onClick={() => setReloads((count) => count + 1)}><RefreshCw size={14} /> Actualizar</button>
        </div>
        <div className="audit-list">
          {loading ? <p>Cargando…</p> : failed ? <p>No se pudo cargar la actividad.</p> : entries.map((entry) => (
            <article key={entry.id} className={entry.simulated ? 'simulated' : ''}>
              <span className={`audit-role ${entry.user_role}`}>{entry.user_name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
              <div><strong>{entry.action}</strong><small>{entry.user_name} · {roleLabels[entry.user_role]}{entry.simulated ? ' · simulado' : ''}</small></div>
              <time>{new Date(entry.created_at).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
            </article>
          ))}
          {!loading && !failed && !entries.length && <p>{withSimulation ? 'Aún no hay actividad registrada.' : 'Nadie ha tocado nada todavía. Marca “Incluir simulación” para ver al personal simulado.'}</p>}
        </div>
      </aside>
    </div>
  )
}
