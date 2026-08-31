import { useCallback, useEffect, useState } from 'react'
import { Activity, RefreshCw, ShieldCheck, X } from 'lucide-react'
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
  return <div className="audit-overlay" role="dialog" aria-modal="true" aria-label="Registro de actividad"><aside className="audit-panel"><header><span><Activity size={18} /></span><div><small>CONTROL DE GERENCIA</small><h2>Registro de actividad</h2></div><button onClick={onClose}><X size={18} /></button></header><div className="audit-summary"><div><ShieldCheck size={17} /><span><strong>Trazabilidad activa</strong><small>Todos los cambios quedan vinculados al usuario</small></span></div><button disabled={loading} onClick={() => { setLoading(true); void load() }}><RefreshCw size={14} /> Actualizar</button></div><div className="audit-list">{loading ? <p>Recuperando actividad…</p> : entries.map((entry) => <article key={entry.id}><span className={`audit-role ${entry.user_role}`}>{entry.user_name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><div><strong>{entry.action}</strong><small>{entry.user_name} · {roleLabels[entry.user_role]}</small></div><time>{new Date(entry.created_at).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></article>)}{!loading && !entries.length && <p>Aún no hay actividad registrada.</p>}</div></aside></div>
}
