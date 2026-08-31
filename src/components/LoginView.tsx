import { useState } from 'react'
import { ChefHat, LockKeyhole, ShieldCheck, Sparkles, UtensilsCrossed } from 'lucide-react'
import { useAuthStore } from '../store/authStore'
import './LoginView.css'

const profiles = [
  { role: 'Gerencia', email: 'gerencia@salagrid.dev', icon: ShieldCheck, detail: 'Acceso completo, plano y auditoría' },
  { role: 'Sala', email: 'sala@salagrid.dev', icon: UtensilsCrossed, detail: 'Mesas, comandas, cobros y reservas' },
  { role: 'Cocina', email: 'cocina@salagrid.dev', icon: ChefHat, detail: 'Producción y estados de comandas' },
] as const

export function LoginView() {
  const login = useAuthStore((state) => state.login)
  const loading = useAuthStore((state) => state.loading)
  const error = useAuthStore((state) => state.error)
  const [email, setEmail] = useState<string>(profiles[0].email)
  const [password, setPassword] = useState('')

  const submit = (event: React.FormEvent) => { event.preventDefault(); void login(email, password) }

  return <main className="login-shell"><section className="login-brand"><div className="login-brand-mark"><Sparkles size={30} /></div><small>HOSPITALITY OPERATING SYSTEM</small><h1>SalaGrid</h1><p>El espacio, el servicio y la cocina trabajando sobre una misma realidad.</p><div className="login-feature-grid"><div><strong>Tiempo real</strong><span>Sala y cocina sincronizadas</span></div><div><strong>Control operativo</strong><span>Roles, permisos y trazabilidad</span></div><div><strong>Persistencia real</strong><span>Datos protegidos en PostgreSQL</span></div></div></section><section className="login-card"><div className="login-heading"><span><LockKeyhole size={18} /></span><div><small>ACCESO AL LOCAL</small><h2>Iniciar sesión</h2><p>Selecciona un perfil e introduce su contraseña privada.</p></div></div><div className="demo-profiles">{profiles.map((profile) => { const Icon = profile.icon; return <button className={email === profile.email ? 'active' : ''} key={profile.email} onClick={() => { setEmail(profile.email); setPassword('') }}><Icon size={18} /><span><strong>{profile.role}</strong><small>{profile.detail}</small></span></button> })}</div><form onSubmit={submit}><label><span>Correo profesional</span><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label><span>Contraseña</span><input type="password" autoComplete="current-password" placeholder="Contraseña del perfil" value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className="login-error">{error}</p>}<button className="login-submit" disabled={loading || !password}>{loading ? 'Conectando con el local…' : 'Entrar en SalaGrid'}</button></form><footer><ShieldCheck size={14} /> Entorno privado de portfolio · Acceso cifrado</footer></section></main>
}
