import { create } from 'zustand'

export interface Toast { id: number; text: string; tone: 'info' | 'error' | 'ready' }

interface ToastState { toasts: Toast[]; push: (text: string, tone?: Toast['tone']) => void; dismiss: (id: number) => void }

const TOAST_MS = 4200
let nextId = 1

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (text, tone = 'info') => {
    const id = nextId++
    set({ toasts: [...get().toasts.slice(-3), { id, text, tone }] })
    setTimeout(() => get().dismiss(id), TOAST_MS)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((toast) => toast.id !== id) }),
}))

export const toast = (text: string, tone?: Toast['tone']) => useToastStore.getState().push(text, tone)
