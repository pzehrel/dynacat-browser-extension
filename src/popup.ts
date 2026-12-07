import './popup.css'
import { pageURL, parseServer, storageKey } from './server'
import { saveServerMessage, serverPermission } from './settings'
import type { SaveResult } from './settings'

const form = document.querySelector<HTMLFormElement>('#server-form')!
const fields = document.querySelector<HTMLFieldSetElement>('#server-settings')!
const address = document.querySelector<HTMLInputElement>('#server-address')!
const message = document.querySelector<HTMLParagraphElement>('#settings-message')!
const copyAddress = document.querySelector<HTMLButtonElement>('#copy-address')!
const openServer = document.querySelector<HTMLAnchorElement>('#open-server')!

const invalidAddress = '请输入有效的 HTTP 或 HTTPS 地址。'
const permissionRevoked = '访问权限已撤销，请重新保存。'
const saveMessage: Record<SaveResult, string> = {
  'saved': '已保存。',
  'denied': '未授予访问权限。',
  'revoked': permissionRevoked,
  'cleanup-failed': '地址已保存，无法撤销旧服务器的访问权限。',
  'failed': '无法保存服务器地址。',
}

function showMessage(text: string, error = false) {
  message.textContent = text
  message.hidden = !text
  message.toggleAttribute('data-error', error)
}

function showInvalidAddress() {
  address.setAttribute('aria-invalid', 'true')
  showMessage(invalidAddress, true)
}

address.addEventListener('input', () => {
  address.removeAttribute('aria-invalid')
  showMessage('')
})

copyAddress.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(`chrome-extension://${chrome.runtime.id}`)
    showMessage('已复制扩展地址。')
  }
  catch {
    showMessage('无法复制扩展地址。', true)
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
    const result: SaveResult = await chrome.runtime.sendMessage({ type: saveServerMessage, address: next.baseURL })
    if (result === 'saved' || result === 'cleanup-failed') {
      address.value = next.baseURL
      openServer.href = pageURL(next).href
      openServer.hidden = false
    }
    showMessage(saveMessage[result], result !== 'saved')
  }
  catch {
    showMessage(saveMessage.failed, true)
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
      openServer.href = pageURL(server).href
      openServer.hidden = false
      if (!await chrome.permissions.contains(serverPermission(server))) showMessage(permissionRevoked, true)
    }
    else if (typeof saved === 'string') {
      address.value = saved
      showInvalidAddress()
    }
  }
  catch {
    showMessage('无法读取服务器地址。', true)
  }
  finally {
    fields.disabled = false
  }
}

void loadSettings()
