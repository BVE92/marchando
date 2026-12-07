import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { roleLabels, useAuthStore, type UserRole } from '../store/authStore'

interface AuditEntry {
  id: number
  user_name: string
  user_role: UserRole
  action: string
  created_at: string
}

export function AuditPanel({ onClose }: { onClose: () => void }) {
  const token = useAuthStore((state) => state.token)
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/audit', { headers: { Authorization: `Bearer ${token}` } })
      const data = await response.json()
      setEntries(data.entries ?? [])
    } finally { setLoading(false) }
  }, [token])
  useEffect(() => { void load() }, [load])
  return <div className="audit-overlay" role="dialog" aria-modal="true" aria-label="Registro de actividad"><aside className="audit-panel"><header><div><h2>Actividad</h2></div><button aria-label="Cerrar" onClick={onClose}><X size={18} /></button></header><div className="audit-summary"><div>Últimos 60 cambios, con quién los hizo</div><button disabled={loading} onClick={() => { setLoading(true); void load() }}><RefreshCw size={14} /> Actualizar</button></div><div className="audit-list">{loading ? <p>Cargando…</p> : entries.map((entry) => <article key={entry.id}><span className={`audit-role ${entry.user_role}`}>{entry.user_name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><div><strong>{entry.action}</strong><small>{entry.user_name} · {roleLabels[entry.user_role]}</small></div><time>{new Date(entry.created_at).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></article>)}{!loading && !entries.length && <p>Aún no hay actividad registrada.</p>}</div></aside></div>
}
