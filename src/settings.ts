type ReloadTarget = 'current' | 'home'

export function createSettingsReload(navigate: (target: ReloadTarget) => void) {
  let state: 'idle' | 'saving' | 'navigating' = 'idle'
  let pending: ReloadTarget | undefined

  function request(target: ReloadTarget) {
    if (state === 'navigating') return
    if (state === 'saving') {
      if (pending !== 'home') pending = target
      return
    }

    state = 'navigating'
    navigate(target)
  }

  return {
    begin() {
      if (state !== 'idle') return false
      state = 'saving'
      return true
    },
    request,
    finish() {
      state = 'idle'
      const target = pending
      pending = undefined
      if (target) request(target)
    },
  }
}
