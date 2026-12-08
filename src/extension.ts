export function isFirefox() {
  return chrome.runtime.getURL('').startsWith('moz-extension://')
}

export function extensionOrigin() {
  const { protocol, host } = new URL(chrome.runtime.getURL(''))
  return `${protocol}//${host}`
}
