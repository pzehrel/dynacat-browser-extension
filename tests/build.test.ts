import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { expect, it } from 'vitest'
import { version } from '../package.json'

it('builds a Chrome extension package with the project version', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'dynacat-build-'))

  try {
    await build({ build: { outDir }, logLevel: 'silent' })
    const manifest = await readFile(join(outDir, 'manifest.json'), 'utf8')
    expect(JSON.parse(manifest)).toMatchObject({ manifest_version: 3, version })
    expect(await readFile(join(outDir, 'index.html'), 'utf8')).toContain('<title>Dynacat</title>')
  }
  finally {
    await rm(outDir, { recursive: true, force: true })
  }
})
