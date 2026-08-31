import { useState } from "react";
import {
  ChefHat,
  DoorOpen,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { type UserRole, useAuthStore } from "../store/authStore";
import "./LoginView.css";

const profiles = [
  {
    role: "Gerencia",
    value: "manager",
    icon: ShieldCheck,
    detail: "Acceso completo, plano y auditoría",
  },
  {
    role: "Sala",
    value: "waiter",
    icon: UtensilsCrossed,
    detail: "Mesas, comandas, cobros y reservas",
  },
  {
    role: "Cocina",
    value: "kitchen",
    icon: ChefHat,
    detail: "Producción y estados de comandas",
  },
] as const;

export function LoginView() {
  const loginDemo = useAuthStore((state) => state.loginDemo);
  const loading = useAuthStore((state) => state.loading);
  const error = useAuthStore((state) => state.error);
  const [role, setRole] = useState<UserRole>("manager");

  const selectedProfile =
    profiles.find((profile) => profile.value === role) ?? profiles[0];

  return (
    <main className="login-shell">
      <section className="login-brand">
        <div className="login-brand-mark">
          <Sparkles size={30} />
        </div>
        <small>HOSPITALITY OPERATING SYSTEM</small>
        <h1>VenueGrid</h1>
        <p>
          El espacio, el servicio y la cocina trabajando sobre una misma
          realidad.
        </p>
        <div className="login-feature-grid">
          <div>
            <strong>Tiempo real</strong>
            <span>Sala y cocina sincronizadas</span>
          </div>
          <div>
            <strong>Control operativo</strong>
            <span>Roles, permisos y trazabilidad</span>
          </div>
          <div>
            <strong>Persistencia real</strong>
            <span>Datos protegidos en PostgreSQL</span>
          </div>
        </div>
      </section>
      <section className="login-card">
        <div className="login-heading">
          <span>
            <DoorOpen size={18} />
          </span>
          <div>
            <small>DEMO INTERACTIVA</small>
            <h2>Explora el producto</h2>
            <p>
              Elige un perfil para descubrir su flujo de trabajo. No necesitas
              contraseña.
            </p>
          </div>
        </div>
        <div className="demo-profiles">
          {profiles.map((profile) => {
            const Icon = profile.icon;
            return (
              <button
                type="button"
                aria-pressed={role === profile.value}
                className={role === profile.value ? "active" : ""}
                key={profile.value}
                onClick={() => setRole(profile.value)}
              >
                <Icon size={18} />
                <span>
                  <strong>{profile.role}</strong>
                  <small>{profile.detail}</small>
                </span>
              </button>
            );
          })}
        </div>
        {error && <p className="login-error">{error}</p>}
        <button
          className="login-submit demo-entry"
          disabled={loading}
          onClick={() => void loginDemo(role)}
        >
          <DoorOpen size={17} />
          {loading
            ? "Preparando el local…"
            : `Entrar como ${selectedProfile.role}`}
        </button>
        <footer>
          <ShieldCheck size={14} /> Demo pública · Datos compartidos entre
          visitantes
        </footer>
      </section>
    </main>
  );
}
