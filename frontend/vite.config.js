import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/transactions': 'http://localhost:3002',
      '/api/goals': 'http://localhost:3002',
      '/api/points': 'http://localhost:3002',
      '/api': 'http://localhost:3001',
    },
  },
})
