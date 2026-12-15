import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { dcPlugin, sharedCssPlugin } from './build/dc-plugin'

export default defineConfig({
  plugins: [dcPlugin(), sharedCssPlugin(), react()],
  server: { port: 5310, strictPort: true, host: true },
})
