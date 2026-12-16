import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        start: resolve(__dirname, 'start.html'),
        dashboard: resolve(__dirname, 'dashboard.html'),
        admin: resolve(__dirname, 'admin.html'),
        discord: resolve(__dirname, 'discord.html'),
        docs: resolve(__dirname, 'docs.html'),
        share: resolve(__dirname, 'share.html'),
        'yt-dashboard': resolve(__dirname, 'yt-dashboard.html'),
        safety: resolve(__dirname, 'safety/index.html'),
      },
    },
  },
})
