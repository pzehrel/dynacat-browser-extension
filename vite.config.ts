import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import manifest from './public/manifest.json' with { type: 'json' }

export default defineConfig(({ mode }) => {
  const firefox = mode === 'firefox'
  const { default_popup: settingsPage, ...action } = manifest.action

  return {
    base: './',
    plugins: [{
      name: 'firefox-manifest',
      apply: () => firefox,
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'manifest.json',
          source: JSON.stringify({
            ...manifest,
            action,
            background: { scripts: [manifest.background.service_worker], type: 'module' },
            browser_specific_settings: {
              gecko: {
                id: 'dynacat-browser-extension@pzehrel.github.io',
                strict_min_version: '128.0',
                data_collection_permissions: { required: ['none'] },
              },
            },
          }, null, 2) + '\n',
        })
      },
    }],
    build: {
      outDir: `dist/${firefox ? 'gecko' : 'chromium'}`,
      target: firefox ? 'firefox128' : 'chrome116',
      modulePreload: { polyfill: false },
      rolldownOptions: {
        input: {
          'index': resolve(import.meta.dirname, manifest.chrome_url_overrides.newtab),
          'popup': resolve(import.meta.dirname, settingsPage),
          'settings-worker': resolve(import.meta.dirname, 'src/settings-worker.ts'),
        },
        output: {
          entryFileNames: chunk => chunk.name === 'settings-worker' ? manifest.background.service_worker : 'assets/[name]-[hash].js',
        },
      },
    },
  }
})
