import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'chrome116',
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: {
        'index': resolve(import.meta.dirname, 'index.html'),
        'popup': resolve(import.meta.dirname, 'popup.html'),
        'settings-worker': resolve(import.meta.dirname, 'src/settings-worker.ts'),
      },
      output: {
        entryFileNames: chunk => chunk.name === 'settings-worker' ? 'settings-worker.js' : 'assets/[name]-[hash].js',
      },
    },
  },
})
