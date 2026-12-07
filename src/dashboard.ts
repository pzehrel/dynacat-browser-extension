import { applyBackground, applyTheme, cleanHTML, parseInertHTML, rebaseURL, renderableHTML } from './html'
import { isPageSlug, pageSlugFromURL, pageURL, ServerError } from './server'
import type { RequestFailure, ServerConfig } from './server'

export interface PageData {
  readonly slug: string
  readonly updateInterval: number
  readonly dynamicUpdateEnabled: boolean
  theme: string
}

export function dashboardSlug(href: string): string | null {
  const slug = new URL(href).searchParams.get('page')
  return isPageSlug(slug) ? slug : null
}

export function dashboardPath(slug: string): string {
  const query = new URLSearchParams({ page: slug })
  return `index.html?${query}`
}

function stringField(constants: string, name: 'slug' | 'theme'): unknown {
  const value = new RegExp(`^\\s*${name}:\\s*("(?:[^"\\\\]|\\\\.)*")\\s*,`, 'm').exec(constants)?.[1]
  return value ? JSON.parse(value) : null
}

function parsePageData(inert: DocumentFragment): PageData {
  for (const script of inert.querySelectorAll('script:not([src])')) {
    const constants = /\bconst pageData = \{([\s\S]*?)^\s*\};/m.exec(script.textContent ?? '')?.[1]
    if (!constants) continue
    try {
      const slug = stringField(constants, 'slug')
      const theme = stringField(constants, 'theme')
      const updateInterval = Number(/^\s*updateInterval:\s*(\d+)\s*,/m.exec(constants)?.[1])
      const dynamicUpdateEnabled = /^\s*dynamicUpdateEnabled:\s*(true|false)\s*,/m.exec(constants)?.[1]
      if (isPageSlug(slug) && typeof theme === 'string' && Number.isSafeInteger(updateInterval) && dynamicUpdateEnabled) {
        return { slug, theme, updateInterval, dynamicUpdateEnabled: dynamicUpdateEnabled === 'true' }
      }
    }
    catch {
      break
    }
  }
  throw new ServerError('invalid-dashboard')
}

export function readDashboard(html: string, source: URL, server: ServerConfig) {
  const inert = parseInertHTML(html)
  if (inert.querySelector('#login-container')) throw new ServerError('auth')
  const data = parsePageData(inert)
  const body = inert.querySelector('div.body-content')
  if (!body?.querySelector('main#page > #page-content')) throw new ServerError('invalid-dashboard')

  const title = inert.querySelector('title')?.textContent?.trim() || 'Dynacat'
  const scheme = /^\s*<!doctype html>\s*<html [^>]*\bdata-scheme="(light|dark)"/i.exec(html)?.[1] ?? 'dark'
  const css = inert.querySelector('style#theme-style')?.textContent ?? ''
  const background = Array.from(inert.querySelectorAll('style')).find(style => style.textContent?.startsWith('body{background-image:'))

  const originalPage = pageURL(server, data.slug).href
  for (const form of body.querySelectorAll('form[action]')) {
    const action = rebaseURL(form.getAttribute('action'), source)
    if (action !== new URL(`${server.baseURL}/logout`).href) continue

    const link = externalLink(originalPage, '在原站退出登录')
    const icon = form.querySelector('svg')
    if (icon) link.append(icon)
    form.replaceWith(link)
  }

  const shell = body.ownerDocument.createDocumentFragment()
  shell.append(body)
  cleanHTML(shell, source)

  for (const link of shell.querySelectorAll<HTMLAnchorElement>('a.nav-item[href]')) {
    const href = link.getAttribute('href')
    if (!href || href.startsWith('#')) continue
    const slug = pageSlugFromURL(server, href)
    if (slug) link.setAttribute('href', dashboardPath(slug))
  }
  for (const link of shell.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    if (link.getAttribute('href') === new URL(`${server.baseURL}/login`).href) {
      link.target = '_blank'
      link.title = '登录 Dynacat'
      link.setAttribute('aria-label', '登录 Dynacat')
    }
  }

  const editor = shell.querySelector('#editor-toggle')
  if (editor) {
    const editLink = externalLink(originalPage, '在原站编辑')
    editLink.className = editor.className
    editLink.id = editor.id
    editLink.setAttribute('style', editor.getAttribute('style') ?? '')
    editLink.append(...editor.childNodes)
    editor.replaceWith(editLink)
  }

  const loader = shell.querySelector('#page-loading-container .visually-hidden')
  if (loader) loader.textContent = '正在加载'

  return { data, shell, source, title, scheme, css, background: background?.textContent ?? '', originalPage }
}

function externalLink(href: string, label: string): HTMLAnchorElement {
  const link = document.createElement('a')
  link.href = href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.title = label
  link.setAttribute('aria-label', label)
  return link
}

export function applyAppearance(page: ReturnType<typeof readDashboard>) {
  document.title = page.title
  document.documentElement.dataset.theme = page.data.theme
  document.documentElement.dataset.scheme = page.scheme
  applyTheme(page.css, page.source, document.documentElement)
  applyBackground(page.background, page.source, document.body)
}

export const failureMessage: Record<RequestFailure, string> = {
  'auth': '请先在 Dynacat 登录，再重试。',
  'network': '无法连接 Dynacat。',
  'response': 'Dynacat 请求失败。',
  'invalid-dashboard': '此地址未返回 Dynacat 页面。',
  'redirect': 'Dynacat 请求被重定向。',
  'write-rejected': '请在 Dynacat 原站完成此操作。',
}

export function readDashboardContent(html: string, source: URL, originalPage: string): DocumentFragment {
  const content = renderableHTML(html, source)
  for (const widget of content.querySelectorAll('.widget-type-docker-controller, .widget-type-home-assistant')) {
    const actions = widget.querySelectorAll('.docker-ctrl-actions, .docker-ctrl-pull, button.ha-toggle')
    if (!actions.length) continue
    for (const action of actions) action.remove()

    const link = externalLink(originalPage, '在原站操作')
    link.textContent = link.title
    link.className = 'color-primary size-h5'
    widget.querySelector('.widget-content')?.append(link)
  }
  return content
}
