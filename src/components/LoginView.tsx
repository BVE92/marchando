import { useState } from 'react'
import { type UserRole, useAuthStore } from '../store/authStore'
import './LoginView.css'

const profiles: Array<{ role: UserRole; title: string; detail: string }> = [
  { role: 'waiter', title: 'Sala', detail: 'Mesas, comandas, cobros y reservas' },
  { role: 'kitchen', title: 'Cocina', detail: 'Pantalla de cocina y barra' },
  { role: 'manager', title: 'Gerencia', detail: 'Todo lo anterior, plano y actividad' },
]

export function LoginView() {
  const loginDemo = useAuthStore((state) => state.loginDemo)
  const loading = useAuthStore((state) => state.loading)
  const error = useAuthStore((state) => state.error)
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null)

  const enter = (role: UserRole) => {
    setPendingRole(role)
    void loginDemo(role)
  }

  return (
    <main className="login">
      <div className="login-inner">
        <div className="login-wordmark">marchando<span>.</span></div>
        <p className="login-venue">La Esquina · Madrid</p>
        <h1>¿Qué puesto vas a llevar?</h1>
        <div className="login-roles">
          {profiles.map((profile) => (
            <button key={profile.role} className={`login-role role-${profile.role}`} disabled={loading} onClick={() => enter(profile.role)}>
              <strong>{profile.title}</strong>
              <span>{loading && pendingRole === profile.role ? 'Entrando…' : profile.detail}</span>
            </button>
          ))}
        </div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <p className="login-footnote">Demo abierta: sin contraseña y con datos compartidos entre visitantes. El servicio se mueve solo y se reinicia cada mañana.</p>
        <a className="login-demo-link" href="/demo">Ver sala y cocina en paralelo →</a>
      </div>
    </main>
  )
}
