import { useSyncExternalStore } from 'react'

const PAGES = [
  'overview', 'today', 'pipeline', 'inbox', 'chats', 'activity', 'customers', 'renewals', 'cases', 'subscriptions', 'invoices', 'plans',
  'movements', 'retention', 'forecast', 'rules', 'check', 'team', 'import', 'settings',
] as const
export type Page = (typeof PAGES)[number]

export interface Route {
  page: Page
  item: string | null
}

export function href(page: Page, item?: string): string {
  return `#/${page}${item ? `/${encodeURIComponent(item)}` : ''}`
}

export function parse(hash: string): Route {
  const [page, item] = hash.replace(/^#\/?/, '').split('/')
  const known = PAGES.find((name) => name === page) ?? 'overview'
  try {
    return { page: known, item: item ? decodeURIComponent(item) : null }
  } catch {
    return { page: known, item: null }
  }
}

function listen(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): Route {
  return parse(useSyncExternalStore(listen, () => window.location.hash))
}
