import { parseServer, storageKey } from './server'
import type { ServerConfig } from './server'

export const settingsRevisionKey = 'serverSettingsRevision'
export const saveServerMessage = 'save-server'

export function serverPermission(config: ServerConfig) {
  return { origins: [config.permissionPattern] }
}

export type SaveResult = 'saved' | 'denied' | 'revoked' | 'cleanup-failed' | 'failed'

export async function saveServer(config: ServerConfig): Promise<SaveResult> {
  const permission = serverPermission(config)
  if (!await chrome.permissions.request(permission)) return 'denied'

  return navigator.locks.request(storageKey, async () => {
    const stored = await chrome.storage.local.get([storageKey, settingsRevisionKey])
    const previous = parseServer(stored[storageKey])
    if (!await chrome.permissions.contains(permission)) return 'revoked'

    await chrome.storage.local.set({
      [storageKey]: config.baseURL,
      // Notify open new tabs even when reauthorizing the same address.
      [settingsRevisionKey]: stored[settingsRevisionKey] !== true,
    })
    if (previous && previous.permissionPattern !== config.permissionPattern) {
      try {
        if (!await chrome.permissions.remove(serverPermission(previous))) return 'cleanup-failed'
      }
      catch {
        return 'cleanup-failed'
      }
    }
    return 'saved'
  })
}
