import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsState { soundOn: boolean; toggleSound: () => void }

export const useSettingsStore = create<SettingsState>()(persist((set, get) => ({
  soundOn: true,
  toggleSound: () => set({ soundOn: !get().soundOn }),
}), { name: 'marchando-settings-v1' }))
