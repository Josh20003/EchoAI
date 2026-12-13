import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.echoai/**', '**/*.sqlite*'] },
    watch: { ignored: ['**/.echoai/**'] },
    port: 3000,
    open: true,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:3001'
    }
  }
})
