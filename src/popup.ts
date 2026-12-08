import './popup.css'
import { extensionOrigin, isFirefox } from './extension'
import { getMessage, localizePage } from './i18n'
import { parseServer, storageKey } from './server'
import { saveServer, saveServerMessage, serverPermission } from './settings'
import type { MessageKey } from './i18n'
import type { SaveResult } from './settings'

localizePage()
const firefox = isFirefox()
document.body.classList.toggle('settings-page', firefox)

const form = document.querySelector<HTMLFormElement>('#server-form')!
const fields = document.querySelector<HTMLFieldSetElement>('#server-settings')!
const address = document.querySelector<HTMLInputElement>('#server-address')!
const message = document.querySelector<HTMLParagraphElement>('#settings-message')!
const copyAddress = document.querySelector<HTMLButtonElement>('#copy-address')!

const saveMessages: Record<SaveResult, MessageKey> = {
  'saved': 'serverSaved',
  'denied': 'serverPermissionDenied',
  'revoked': 'serverPermissionRevoked',
  'cleanup-failed': 'oldServerPermissionCleanupFailed',
  'failed': 'serverSaveFailed',
}

function showMessage(key: MessageKey | '', error = false) {
  const text = key ? getMessage(key) : ''
  message.textContent = text
  message.hidden = !text
  message.toggleAttribute('data-error', error)
}

function showInvalidAddress() {
  address.setAttribute('aria-invalid', 'true')
  showMessage('invalidServerAddress', true)
}

address.addEventListener('input', () => {
  address.removeAttribute('aria-invalid')
  showMessage('')
})

copyAddress.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(extensionOrigin())
    showMessage('extensionAddressCopied')
  }
  catch {
    showMessage('extensionAddressCopyFailed', true)
  }
})

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (fields.disabled) return

  const next = parseServer(address.value)
  if (!next) {
    showInvalidAddress()
    return
  }

  fields.disabled = true
  showMessage('')
  try {
    // Firefox requires the save gesture in the page requesting permission.
    const result: SaveResult = firefox
      ? await saveServer(next)
      : await chrome.runtime.sendMessage({ type: saveServerMessage, address: next.baseURL })
    if (result === 'saved' || result === 'cleanup-failed') address.value = next.baseURL
    showMessage(saveMessages[result], result !== 'saved')
  }
  catch {
    showMessage(saveMessages.failed, true)
  }
  finally {
    fields.disabled = false
  }
})

async function loadSettings() {
  try {
    const saved = (await chrome.storage.local.get(storageKey))[storageKey]
    const server = parseServer(saved)
    if (server) {
      address.value = server.baseURL
      if (!await chrome.permissions.contains(serverPermission(server))) showMessage(saveMessages.revoked, true)
    }
    else if (typeof saved === 'string') {
      address.value = saved
      showInvalidAddress()
    }
  }
  catch {
    showMessage('serverLoadFailed', true)
  }
  finally {
    fields.disabled = false
  }
}

void loadSettings()
