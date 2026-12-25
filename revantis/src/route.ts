import { useSyncExternalStore } from 'react'

export type Page = 'passbook' | 'customers' | 'renewals' | 'stayed' | 'what-if' | 'your-book'

export interface Route {
  page: Page
  item: string | null
}

const PAGES: Page[] = ['passbook', 'customers', 'renewals', 'stayed', 'what-if', 'your-book']

export function href(page: Page, item?: string): string {
  return `#/${page}${item ? `/${encodeURIComponent(item)}` : ''}`
}

export function parse(hash: string): Route {
  const [page, item] = hash.replace(/^#\/?/, '').split('/')
  const known = PAGES.find((name) => name === page) ?? 'passbook'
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
