import { X } from 'lucide-react'
import { useToastStore } from '../store/toastStore'

export function Toasts() {
  const toasts = useToastStore((state) => state.toasts)
  const dismiss = useToastStore((state) => state.dismiss)
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((item) => (
        <div key={item.id} className={`toast ${item.tone}`}>
          <span>{item.text}</span>
          <button aria-label="Descartar aviso" onClick={() => dismiss(item.id)}><X size={14} /></button>
        </div>
      ))}
    </div>
  )
}
