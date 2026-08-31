import { create } from 'zustand'
import { persist } from 'zustand/middleware'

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
    { name: 'marchando-auth-v1', partialize: ({ token, user }) => ({ token, user }) },
  ),
)
