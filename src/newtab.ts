import './newtab.css'
import { getMessage, localizePage } from './i18n'
import { pageURL, parseServer, storageKey } from './server'
import { serverPermission, settingsRevisionKey } from './settings'
import type { MessageKey } from './i18n'
import type { ServerConfig } from './server'

localizePage()

const view = document.querySelector<HTMLIFrameElement>('#dynacat-view')!
const status = document.querySelector<HTMLElement>('#connection-status')!
const statusMessage = document.querySelector<HTMLParagraphElement>('#status-message')!
const retry = document.querySelector<HTMLButtonElement>('#retry-dashboard')!

let server: ServerConfig | null = null
let reloading = false

function reload() {
  if (reloading) return
  reloading = true
  window.location.reload()
}

function showStatus(key: MessageKey, canRetry = false) {
  statusMessage.textContent = getMessage(key)
  retry.hidden = !canRetry
  status.hidden = false
}

retry.addEventListener('click', reload)

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes[storageKey] || changes[settingsRevisionKey])) reload()
})

chrome.permissions.onRemoved.addListener(async () => {
  if (server && !await chrome.permissions.contains(serverPermission(server))) reload()
})

async function start() {
  const saved = (await chrome.storage.local.get(storageKey))[storageKey]
  server = parseServer(saved)
  if (!server) {
    showStatus('serverSetupRequired')
    return
  }

  if (!await chrome.permissions.contains(serverPermission(server))) {
    showStatus('serverPermissionRequired')
    return
  }
  if (reloading) return

  view.src = pageURL(server).href
  view.hidden = false
}

void start().catch(() => showStatus('serverLoadFailed', true))
