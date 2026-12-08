import type englishMessages from '../public/_locales/en/messages.json'

export type MessageKey = keyof typeof englishMessages

export function getMessage(key: MessageKey) {
  return chrome.i18n.getMessage(key)
}

export function localizePage() {
  document.documentElement.lang = getMessage('pageLanguage')
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = chrome.i18n.getMessage(element.getAttribute('data-i18n')!)
  }
}
