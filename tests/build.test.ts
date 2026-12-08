import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { expect, it } from 'vitest'
import { version } from '../package.json'

it.each(['production', 'firefox'])('packages %s without mandatory site access or page injection', async (mode) => {
  const outDir = await mkdtemp(join(tmpdir(), 'dynacat-build-'))

  try {
    await build({ mode, build: { outDir }, logLevel: 'silent' })
    const manifest = JSON.parse(await readFile(join(outDir, 'manifest.json'), 'utf8'))
    expect(manifest).toMatchObject({
      manifest_version: 3,
      default_locale: 'en',
      version,
      icons: {
        16: expect.any(String),
        32: expect.any(String),
        48: expect.any(String),
        128: expect.any(String),
      },
      chrome_url_overrides: { newtab: 'index.html' },
      action: {
        default_title: '__MSG_settingsTitle__',
        default_icon: {
          16: expect.any(String),
          24: expect.any(String),
          32: expect.any(String),
        },
      },
      permissions: ['storage'],
      optional_host_permissions: ['http://*/*', 'https://*/*'],
      content_security_policy: { extension_pages: expect.stringContaining('frame-src http: https:') },
    })
    expect(manifest).not.toHaveProperty('host_permissions')
    expect(manifest).not.toHaveProperty('content_scripts')

    if (mode === 'firefox') {
      expect(manifest.action).not.toHaveProperty('default_popup')
      expect(manifest.background).toEqual({ scripts: ['settings-worker.js'], type: 'module' })
      expect(manifest.browser_specific_settings.gecko).toMatchObject({
        id: expect.any(String),
        strict_min_version: '128.0',
        data_collection_permissions: { required: ['none'] },
      })
    }
    else {
      expect(manifest.action.default_popup).toBe('popup.html')
      expect(manifest.background).toEqual({ service_worker: 'settings-worker.js', type: 'module' })
      expect(manifest).not.toHaveProperty('browser_specific_settings')
    }

    const descriptionKey = /^__MSG_(\w+)__$/.exec(manifest.description ?? '')?.[1] ?? ''
    expect(descriptionKey, 'localized manifest description').not.toBe('')

    const [defaultKeys, ...translatedKeys] = await Promise.all(['en', 'zh_CN', 'zh_TW'].map(async (locale) => {
      const file = await readFile(join(outDir, '_locales', locale, 'messages.json'), 'utf8')
      const messages = JSON.parse(file) as Record<string, { message: string }>
      expect(messages.pageLanguage?.message).toBe(locale.replace('_', '-'))
      const description = messages[descriptionKey]?.message ?? ''
      expect(description.trim().length, `${locale} extension description`).toBeGreaterThan(0)
      expect(description.length, `${locale} extension description`).toBeLessThanOrEqual(132)
      for (const [key, { message }] of Object.entries(messages)) {
        expect(message.trim(), `${locale} ${key}`).not.toBe('')
      }
      return Object.keys(messages).sort()
    }))
    expect(defaultKeys).toContain('settingsTitle')
    for (const keys of translatedKeys) expect(keys).toEqual(defaultKeys)

    const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')
    for (const icons of [manifest.icons, manifest.action.default_icon]) {
      for (const [size, path] of Object.entries<string>(icons)) {
        const png = await readFile(join(outDir, path))
        expect(png.subarray(0, 8), path).toEqual(pngSignature)
        expect(png.toString('ascii', 12, 16), path).toBe('IHDR')
        expect([png.readUInt32BE(16), png.readUInt32BE(20)], path).toEqual([Number(size), Number(size)])
      }
    }

    const html = await readFile(join(outDir, manifest.chrome_url_overrides.newtab), 'utf8')
    expect(html).toContain('<title>Dynacat</title>')
    const favicon = /<link\b[^>]*\brel="icon"[^>]*\bhref="(\.\/[^"]+)"/.exec(html)?.[1]
    expect(favicon).toBeDefined()
    expect(await readFile(join(outDir, favicon!), 'utf8')).toMatch(/^\s*<svg\b/)
    const frames = html.match(/<iframe\b[^>]*>/g) ?? []
    expect(frames).toHaveLength(1)
    expect(frames[0]).toContain('id="dynacat-view"')
    expect(frames[0]).not.toMatch(/\bsrc\s*=/i)
    expect(html).not.toMatch(/\bautofocus\b/i)
    expect(html).not.toMatch(/id="(?:open-settings|connection-settings|server-form)"/)

    const popup = await readFile(join(outDir, 'popup.html'), 'utf8')
    expect(popup).toContain('<label for="server-address" data-i18n="serverAddress">')
    const background = manifest.background.service_worker ?? manifest.background.scripts[0]
    expect(await readFile(join(outDir, background), 'utf8')).not.toBe('')

    for (const page of [html, popup]) {
      const messageKeys = [...page.matchAll(/\bdata-i18n="([^"]+)"/g)].map(([, key]) => key)
      expect(messageKeys.length).toBeGreaterThan(0)
      for (const key of messageKeys) expect(defaultKeys).toContain(key)

      const scripts = [...page.matchAll(/<script\b([^>]*)>([^<]*)<\/script>/g)]
      expect(scripts).toHaveLength(1)
      const [, attributes, contents] = scripts[0]!
      expect(contents).toBe('')
      const localScript = /\bsrc="(\.\/assets\/[\w.-]+\.js)"/.exec(attributes!)?.[1]
      expect(localScript).toBeDefined()
      expect(await readFile(join(outDir, localScript!), 'utf8')).not.toBe('')
    }
  }
  finally {
    await rm(outDir, { recursive: true, force: true })
  }
})
