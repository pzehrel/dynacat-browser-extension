import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'chrome116',
    modulePreload: { polyfill: false },
  },
})
