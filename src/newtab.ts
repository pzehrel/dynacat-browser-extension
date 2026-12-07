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
import { createSettingsReload } from './settings'
import type { ServerConfig } from './server'

const dashboard = document.querySelector<HTMLDivElement>('#dynacat-dashboard')!
const controls = document.querySelector<HTMLDivElement>('#extension-controls')!
const settings = document.querySelector<HTMLElement>('#connection-settings')!
const form = document.querySelector<HTMLFormElement>('#server-form')!
const address = document.querySelector<HTMLInputElement>('#server-address')!
const settingsError = document.querySelector<HTMLParagraphElement>('#settings-error')!
const openSettings = document.querySelector<HTMLButtonElement>('#open-settings')!
const cancelSettings = document.querySelector<HTMLButtonElement>('#cancel-settings')!
const saveSettings = document.querySelector<HTMLButtonElement>('#save-settings')!
const status = document.querySelector<HTMLElement>('#connection-status')!
const statusMessage = document.querySelector<HTMLParagraphElement>('#status-message')!
const openServer = document.querySelector<HTMLAnchorElement>('#open-server')!
const retry = document.querySelector<HTMLButtonElement>('#retry-dashboard')!

let server: ServerConfig | null = null
let updateError: unknown
const settingsReload = createSettingsReload((target) => {
  if (target === 'home') window.location.replace(chrome.runtime.getURL('index.html'))
  else window.location.reload()
})

function setSettingsOpen(open: boolean) {
  settings.hidden = !open
  openSettings.setAttribute('aria-expanded', String(open))
}

function showSettingsError(message: string) {
  settingsError.textContent = message
  settingsError.hidden = !message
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

function permission(config: ServerConfig) {
  return { origins: [config.permissionPattern] }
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
        if (event.persisted) window.location.reload()
      })
    },
  })
  controls.setAttribute('data-dashboard-ready', '')
}

openSettings.addEventListener('click', () => {
  const open = settings.hidden === true
  if (open) showSettingsError('')
  setSettingsOpen(open)
})
cancelSettings.addEventListener('click', () => {
  address.value = server?.baseURL ?? ''
  showSettingsError('')
  setSettingsOpen(false)
})
retry.addEventListener('click', () => settingsReload.request('current'))

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const next = parseServer(address.value)
  if (!next) {
    showSettingsError('请输入有效的 HTTP 或 HTTPS 地址。')
    return
  }

  if (!settingsReload.begin()) return

  saveSettings.disabled = true
  showSettingsError('')
  try {
    const granted = await chrome.permissions.request(permission(next))
    if (!granted) {
      showSettingsError('未授予访问权限。')
      return
    }

    const stored = await navigator.locks.request(storageKey, async () => {
      if (!await chrome.permissions.contains(permission(next))) return false
      const previous = parseServer((await chrome.storage.local.get(storageKey))[storageKey])
      await chrome.storage.local.set({ [storageKey]: next.baseURL })
      if (previous && previous.permissionPattern !== next.permissionPattern) {
        await chrome.permissions.remove(permission(previous))
      }
      return true
    })

    if (!stored) {
      showSettingsError('访问权限已撤销。')
      return
    }
    settingsReload.request('home')
  }
  catch {
    showSettingsError('无法保存服务器地址。')
  }
  finally {
    saveSettings.disabled = false
    settingsReload.finish()
  }
})

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[storageKey]) {
    settingsReload.request('home')
  }
})

chrome.permissions.onRemoved.addListener(async () => {
  if (server && !await chrome.permissions.contains(permission(server))) {
    settingsReload.request('current')
  }
})

async function start() {
  const saved = (await chrome.storage.local.get(storageKey))[storageKey]
  server = parseServer(saved)
  if (!server) {
    if (typeof saved === 'string') {
      address.value = saved
      showSettingsError('请输入有效的 HTTP 或 HTTPS 地址。')
    }
    setSettingsOpen(true)
    return
  }

  address.value = server.baseURL
  openSettings.hidden = false
  if (!await chrome.permissions.contains(permission(server))) {
    showSettingsError('访问权限已撤销，请重新保存。')
    setSettingsOpen(true)
    return
  }

  cancelSettings.hidden = false
  showStatus('正在连接 Dynacat…', undefined, false)
  try {
    await loadDashboard(server)
  }
  catch (error) {
    dashboard.replaceChildren()
    showFailure(error, server)
  }
}

void start().catch(() => {
  showSettingsError('无法读取服务器地址。')
  setSettingsOpen(true)
})
