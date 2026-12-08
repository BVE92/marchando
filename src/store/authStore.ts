import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type UserRole = 'manager' | 'waiter' | 'kitchen'

export interface SessionUser {
  id: string
  name: string
  email: string
  role: UserRole
}

interface AuthState {
  token: string | null
  user: SessionUser | null
  loading: boolean
  error: string | null
  login: (email: string, password: string) => Promise<boolean>
  loginDemo: (role: UserRole) => Promise<boolean>
  logout: () => void
}

const roles: readonly UserRole[] = ['manager', 'waiter', 'kitchen']

/** The /demo page embeds the app in iframes with ?embed=<role>; each panel signs in as that role. */
export function embeddedRole(): UserRole | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('embed')
  return roles.find((role) => role === value) ?? null
}

const embedded = embeddedRole()

export const roleLabels: Record<UserRole, string> = { manager: 'Gerencia', waiter: 'Sala', kitchen: 'Cocina' }

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      loading: false,
      error: null,
      login: async (email, password) => {
        set({ loading: true, error: null })
        try {
          const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error ?? 'No se pudo iniciar sesión')
          set({ token: data.token, user: data.user, loading: false })
          return true
        } catch (error) {
          set({ loading: false, error: error instanceof Error ? error.message : 'Error de conexión' })
          return false
        }
      },
      loginDemo: async (role) => {
        set({ loading: true, error: null })
        try {
          const response = await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error ?? 'No se pudo abrir la demostración')
          set({ token: data.token, user: data.user, loading: false })
          return true
        } catch (error) {
          set({ loading: false, error: error instanceof Error ? error.message : 'Error de conexión' })
          return false
        }
      },
      logout: () => set({ token: null, user: null, error: null }),
    }),
    {
      // Embedded panels keep their own session so the waiter and kitchen frames don't overwrite each other.
      name: embedded ? `marchando-auth-v1-${embedded}` : 'marchando-auth-v1',
      storage: createJSONStorage(() => (embedded ? sessionStorage : localStorage)),
      partialize: ({ token, user }) => ({ token, user }),
    },
  ),
)
