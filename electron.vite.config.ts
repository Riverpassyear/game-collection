import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

const shared = resolve(__dirname, 'src/shared')

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: { '@shared': shared } }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: { '@shared': shared } }
  },
  renderer: {
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src/renderer/src'),
        '@shared': shared
      }
    },
    // Atomic editors save through a temp folder inside src; watching it can hit
    // EBUSY on Windows and would otherwise crash the whole dev server.
    server: {
      watch: {
        ignored: ['**/.*.tmpdir/**', '**/*.tmp']
      }
    },
    plugins: [react()]
  }
})
