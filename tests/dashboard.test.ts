// @vitest-environment jsdom

import { describe, expect, it } from 'vitest'
import { applyAppearance, dashboardSlug, readDashboard, readDashboardContent } from '../src/dashboard'
import { rebaseURL, renderableHTML } from '../src/html'
import { parseServer } from '../src/server'

const server = parseServer('http://server.test:8080/dash')!
const source = new URL(`${server.baseURL}/news`)

describe('dashboard shell', () => {
  it('reads upstream configuration, preserves navigation and mounts the original layout', () => {
    const dashboard = readDashboard(`<!doctype html>
      <html lang="en" id="top" data-theme="day" data-scheme="light">
      <head>
        <script>
          const pageData = {
              /**/
              slug: "新闻",
              updateInterval: 1500,
              /**/
              baseURL: "/dash",
              theme: "day",
              dynamicUpdateEnabled: true,
          };
          window.untrustedScriptRan = true;
        </script>
        <title>我的仪表板</title>
        <style id="theme-style">:root { --bgh: 120; --color-primary: hsl(50, 55%, 60%); --other: red; }</style>
        <style>body{background-image:url(assets/wall.jpg);background-size:cover;background-position:center;background-attachment:fixed}</style>
      </head>
      <body><div class="flex flex-column body-content">
        <nav>
          <a class="nav-item" href="/dash/markets" data-key-bind="M">Markets</a>
          <a class="nav-item" href="/dashboard/elsewhere">Outside</a>
          <a class="nav-item" href="#top">Top</a>
          <a href="/dash/login">Login</a>
          <button id="editor-toggle" class="self-center">Edit</button>
        </nav>
        <main id="page">
          <input type="radio" name="column" value="0" checked>
          <div id="page-content"></div>
        </main>
      </div></body></html>`, source, server)

    expect(dashboard.data).toEqual({ slug: '新闻', updateInterval: 1500, theme: 'day', dynamicUpdateEnabled: true })
    expect(dashboard.title).toBe('我的仪表板')
    expect(dashboard.scheme).toBe('light')

    const shell = dashboard.shell
    const [local, external, fragment] = shell.querySelectorAll('a.nav-item')
    const localHref = new URL(local!.getAttribute('href')!, 'chrome-extension://example/index.html')
    expect(dashboardSlug(localHref.href)).toBe('markets')
    expect(local!.getAttribute('data-key-bind')).toBe('M')
    expect(external!.getAttribute('href')).toBe('http://server.test:8080/dashboard/elsewhere')
    expect(fragment!.getAttribute('href')).toBe('#top')
    expect(shell.querySelector('a[href$="/login"]')?.getAttribute('target')).toBe('_blank')
    expect(shell.querySelector('a#editor-toggle')?.getAttribute('href')).toBe('http://server.test:8080/dash/%E6%96%B0%E9%97%BB')
    expect(shell.querySelector<HTMLInputElement>('input[name="column"]')?.checked).toBe(true)
    expect(shell.querySelector('script')).toBeNull()

    applyAppearance(dashboard)
    expect(document.documentElement.style.getPropertyValue('--bgh')).toBe('120')
    expect(document.documentElement.style.getPropertyValue('--other')).toBe('')
    expect(document.body.style.backgroundImage).toContain('http://server.test:8080/dash/assets/wall.jpg')
  })

  it('distinguishes a login page from an unsupported dashboard', () => {
    expect(() => readDashboard('<main id="login-container">Login</main>', source, server))
      .toThrowError(expect.objectContaining({ kind: 'auth' }))
    expect(() => readDashboard('<main id="page">Another app</main>', source, server))
      .toThrowError(expect.objectContaining({ kind: 'invalid-dashboard' }))
  })
})

describe('remote content', () => {
  it('keeps widget markup and strips active content and focus requests before mounting', () => {
    const remote = renderableHTML(`
      <base href="https://example.net/">
      <script src="https://example.net/script.js"></script>
      <link rel="stylesheet" href="https://example.net/style.css">
      <style>@import "https://example.net/style.css";</style>
      <div class="widget" data-widget-id="4">
        <iframe src="https://example.net/iframe"></iframe>
        <object data="https://example.net/object"></object>
        <template shadowrootmode="open"><img src="https://example.net/img"></template>
        <form action="https://example.net/form"><input autofocus formenctype="text/plain" form="extension" name="x" type="text"></form>
        <a href="jav&#x61;script:alert(1)" onclick="alert(1)" ping="https://example.net/ping">unsafe</a>
        <a href="./article" target="_blank">article</a>
        <img src="images/photo.png" srcset="images/a.png 1x, /dash/b.png 2x" data-fallback-src="/dash/f.png" onerror="alert(1)">
        <svg viewBox="0 0 12 12"><path d="M0 0L10 10" fill="url(https://example.net/x#y)" /><image href="./logo.svg" onload="alert(1)"></image><use href="https://example.net/asset.svg#a"></use></svg>
        <span style="--percent: 25%;--unsafe: image-set('https://example.net/style.png'); width: 2rem; background-image: url('./bg.png')"></span>
      </div>`, source)

    expect(remote.querySelector('script, style, link, base, iframe, object, template')).toBeNull()
    expect(remote.querySelector('[autofocus], [onerror], [onload], [onclick], [action], [form], [ping]')).toBeNull()
    expect(remote.querySelector('a')?.getAttribute('href')).toBeNull()
    expect(remote.querySelector('a[target="_blank"]')?.getAttribute('href')).toBe('http://server.test:8080/dash/article')
    expect(remote.querySelector('a[target="_blank"]')?.getAttribute('rel')).toBe('noopener noreferrer')
    const img = remote.querySelector('img')!
    expect(img.getAttribute('src')).toBe('http://server.test:8080/dash/images/photo.png')
    expect(img.getAttribute('srcset')).toBe('http://server.test:8080/dash/images/a.png 1x, http://server.test:8080/dash/b.png 2x')
    expect(img.getAttribute('data-fallback-src')).toBe('http://server.test:8080/dash/f.png')
    expect(remote.querySelector('svg image')?.getAttribute('href')).toBe('http://server.test:8080/dash/logo.svg')
    expect(remote.querySelector('svg use')?.hasAttribute('href')).toBe(false)
    expect(remote.querySelector('svg path')?.hasAttribute('fill')).toBe(false)
    const style = remote.querySelector('span')!.style
    expect(style.getPropertyValue('--percent')).toBe('25%')
    expect(style.getPropertyValue('--unsafe')).toBe('')
    expect(style.width).toBe('2rem')
    expect(style.backgroundImage).toContain('http://server.test:8080/dash/bg.png')
  })

  it('keeps only valid links and image URLs across schemes and markup attributes', () => {
    for (const scheme of ['javascript', 'JAVASCRIPT', 'vbscript', 'chrome-extension', 'file', 'data']) {
      for (const path of ['test', '//server.test/test']) {
        const url = `${scheme}:${path}`
        const html = renderableHTML(`
          <a href="${url}" data-url="${url}">Link</a>
          <img src="${url}" data-fallback-src="${url}">
        `, source)
        expect(html.querySelector('[href], [src], [data-url], [data-fallback-src]')).toBeNull()
      }
    }

    expect(rebaseURL('//cdn.example/icon.svg', source, 'image')).toBe('http://cdn.example/icon.svg')
    expect(rebaseURL('mailto:user@example.com', source)).toBe('mailto:user@example.com')
    expect(rebaseURL('data:image/svg+xml,%3Csvg%3E', source, 'image')).toBe('data:image/svg+xml,%3Csvg%3E')
    expect(rebaseURL('https://user:pass@cdn.example/icon.svg', source, 'image')).toBeNull()
  })

  it('offers an original-page link for protected widgets', () => {
    const html = '<div class="widget widget-type-home-assistant"><div class="widget-content"><button class="ha-toggle" onclick="post()">Toggle</button></div></div>'
    const content = readDashboardContent(html, source, source.href)
    expect(content.querySelector('.ha-toggle')).toBeNull()
    expect(content.querySelector('a')?.getAttribute('href')).toBe(source.href)
  })
})
