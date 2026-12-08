import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The E2E suite runs its own API on another port so it never touches a dev session.
const api = process.env.API_URL ?? 'http://127.0.0.1:3001'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': api,
      '/socket.io': { target: api, ws: true },
    },
  },
})
