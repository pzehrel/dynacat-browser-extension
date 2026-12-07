import type { PageData } from '../../dashboard'
import type { ServerClient } from '../../server'

export interface DashboardRuntime {
  request: ServerClient['api']
  parseHTML: (html: string) => DocumentFragment
  resolveURL: (value: unknown, kind?: 'link' | 'image' | 'media') => string | null
  originalPage: string
  storagePrefix: string
  reportError: (error: unknown) => void
  onWidgetUpdates: (onUpdate: (widgetId: string, html: string) => void) => void
}

export function initializeDashboard(data: PageData, runtime: DashboardRuntime): Promise<void>
