import { isFirefox } from './extension'
import { parseServer } from './server'
import { saveServer, saveServerMessage } from './settings'

if (isFirefox()) {
  // The settings page stays open while Firefox displays its permission prompt.
  chrome.action.onClicked.addListener(() => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') })
  })
}
else {
  chrome.runtime.onMessage.addListener((message: { type?: string, address?: unknown }, sender, reply) => {
    if (sender.url !== chrome.runtime.getURL('popup.html') || message?.type !== saveServerMessage) return

    const server = parseServer(message.address)
    if (!server) {
      reply('failed')
      return
    }

    // Chrome's permission dialog can close the popup before the user responds.
    void saveServer(server).then(reply, () => reply('failed'))
    return true
  })
}
