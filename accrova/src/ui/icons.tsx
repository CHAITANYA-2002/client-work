import type { Page } from '../route'

const PATHS: Record<Page | 'menu' | 'search' | 'sun' | 'moon', string> = {
  overview: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z',
  movements: 'M7 20V5M7 5L3.5 8.5M7 5l3.5 3.5M17 4v15M17 19l-3.5-3.5M17 19l3.5-3.5',
  customers: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500',
  renewals: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500M12 8v4.500l3 2',
  retention: 'M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM4 16h4v4H4z',
  forecast: 'M3 18l5-6 4 3 4-6M16 9l5-5M21 4h-4M21 4v4',
  today: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 15l2 2 4-4',
  pipeline: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z',
  inbox: 'M4 6h16v12H4zM4 7l8 6 8-6',
  chats: 'M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5',
  activity: 'M3 12h4l3-7 4 14 3-7h4',
  cases: 'M12 4l9 16H3zM12 10v4M12 17v.200',
  subscriptions: 'M4 9h13l-3-3M20 15H7l3 3',
  invoices: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  plans: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  rules: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  check: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5',
  team: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.500 19c.4-3.500 2.500-5.500 5.500-5.500s5.100 2 5.500 5.500M17 8v6M14 11h6',
  settings: 'M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  menu: 'M4 7h16M4 12h16M4 17h16',
  import: 'M12 15V4M12 4L8 8M12 4l4 4M4 15v5h16v-5',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.800 1.800M17.200 17.200L19 19M19 5l-1.800 1.800M6.800 17.200L5 19',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
}

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** The letter A as a peak: small amounts adding up. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" />
      <path d="M8 24.500L16 7.500l8 17M12 19.500h8" />
    </svg>
  )
}
