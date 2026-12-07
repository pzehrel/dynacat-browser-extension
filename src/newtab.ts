import './vendor/css/main.css'
import './vendor/css/site.css'
import './vendor/css/widgets.css'
import './vendor/css/popover.css'
import './vendor/css/utils.css'
import './vendor/css/editor-toggle.css'
import './vendor/css/mobile.css'
import './vendor/css/widget-latest-media.css'
import './vendor/css/widget-torrenting.css'
import './vendor/css/widget-playing.css'
import './newtab.css'
import { applyAppearance, dashboardSlug, failureMessage, readDashboard, readDashboardContent } from './dashboard'
import { rebaseURL } from './html'
import { createServerClient, pageURL, parseServer, ServerError, storageKey } from './server'
import { subscribeToWidgets } from './updates'
import { serverPermission, settingsRevisionKey } from './settings'
import type { ServerConfig } from './server'

const dashboard = document.querySelector<HTMLDivElement>('#dynacat-dashboard')!
const controls = document.querySelector<HTMLDivElement>('#extension-controls')!
const status = document.querySelector<HTMLElement>('#connection-status')!
const statusMessage = document.querySelector<HTMLParagraphElement>('#status-message')!
const openServer = document.querySelector<HTMLAnchorElement>('#open-server')!
const retry = document.querySelector<HTMLButtonElement>('#retry-dashboard')!

let server: ServerConfig | null = null
let updateError: unknown
let reloadTarget: 'current' | 'home' | undefined

function reloadDashboard(target: 'current' | 'home') {
  if (reloadTarget === 'home' || reloadTarget === target) return
  reloadTarget = target
  if (target === 'home') window.location.replace(chrome.runtime.getURL('index.html'))
  else window.location.reload()
}

function showStatus(message: string, link?: { label: string, href: string }, retryAvailable = true) {
  statusMessage.textContent = message
  status.hidden = !message
  openServer.hidden = !link
  retry.hidden = !retryAvailable
  if (link) {
    openServer.textContent = link.label
    openServer.href = link.href
  }
}

function showFailure(error: unknown, config: ServerConfig, original = pageURL(config, null).href) {
  const kind = error instanceof ServerError ? error.kind : 'network'
  const link = kind === 'auth'
    ? { label: '登录 Dynacat', href: pageURL(config, 'login').href }
    : { label: '打开 Dynacat', href: original }
  showStatus(failureMessage[kind], link, kind !== 'write-rejected')
}

async function loadDashboard(config: ServerConfig) {
  const client = createServerClient(config)
  const { url, html } = await client.document(dashboardSlug(window.location.href))
  const page = readDashboard(html, url, config)
  const { initializeDashboard } = await import('./vendor/js/page.js')

  applyAppearance(page)
  dashboard.replaceChildren(page.shell)
  showStatus('')
  await initializeDashboard(page.data, {
    request: client.api,
    parseHTML: html => readDashboardContent(html, page.source, page.originalPage),
    resolveURL: (value, kind) => rebaseURL(value, page.source, kind),
    originalPage: page.originalPage,
    storagePrefix: `dynacat:${config.baseURL}:`,
    reportError: error => showFailure(error, config, page.originalPage),
    onWidgetUpdates(onUpdate) {
      const stop = subscribeToWidgets(client, onUpdate, (error) => {
        updateError = error
        showFailure(error, config, page.originalPage)
      }, () => {
        if (updateError) showStatus('')
        updateError = undefined
      })
      window.addEventListener('pagehide', stop, { once: true })
      window.addEventListener('pageshow', (event) => {
        if (event.persisted) reloadDashboard('current')
      })
    },
  })
  controls.setAttribute('data-dashboard-ready', '')
}

retry.addEventListener('click', () => reloadDashboard('current'))

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes[storageKey] || changes[settingsRevisionKey])) {
    reloadDashboard('home')
  }
})

chrome.permissions.onRemoved.addListener(async () => {
  if (server && !await chrome.permissions.contains(serverPermission(server))) {
    const saved = (await chrome.storage.local.get(storageKey))[storageKey]
    if (parseServer(saved)?.baseURL === server.baseURL) reloadDashboard('current')
  }
})

async function start() {
  const saved = (await chrome.storage.local.get(storageKey))[storageKey]
  server = parseServer(saved)
  if (!server) {
    const setupMessage = '在 Chrome 的扩展程序菜单中打开 Dynacat，填写服务器地址。'
    showStatus(typeof saved === 'string' ? `服务器地址无效。${setupMessage}` : setupMessage, undefined, false)
    return
  }

  if (!await chrome.permissions.contains(serverPermission(server))) {
    showStatus('访问权限已撤销。请在 Chrome 的扩展程序菜单中打开 Dynacat 并重新保存。', undefined, false)
    return
  }

  showStatus('正在连接 Dynacat…', undefined, false)
  try {
    await loadDashboard(server)
  }
  catch (error) {
    dashboard.replaceChildren()
    showFailure(error, server)
  }
}

void start().catch(() => showStatus('无法读取服务器地址。'))
