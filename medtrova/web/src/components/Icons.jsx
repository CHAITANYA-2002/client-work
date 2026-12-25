const PATHS = {
  grid: ['M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
  crm: ['M5 19v-7M12 19V5M19 19v-4', 'M3 19h18'],
  clients: ['M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-2a4 4 0 0 0-3-3.87M16 2.13a4 4 0 0 1 0 7.75'],
  vendors: ['M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01'],
  sales: ['M3 3v18h18', 'M7 15l4-4 3 3 5-7'],
  assets: ['M4 7h16v12H4zM8 7V4h8v3M8 12h8M8 16h4'],
  install: ['M14.7 6.3a4 4 0 0 0-5-5l2.2 2.2-2.4 2.4-2.2-2.2a4 4 0 0 0 5 5L4 17l3 3 7.7-8.3a4 4 0 0 0 5-5l-2.2 2.2-2.4-2.4 2.2-2.2Z'],
  contract: ['M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6'],
  maintenance: ['M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6'],
  service: ['M20 7h-4V3M4 17h4v4', 'M17 4a9 9 0 0 0-13 8M7 20a9 9 0 0 0 13-8'],
  inventory: ['M21 8 12 3 3 8l9 5 9-5ZM3 8v8l9 5 9-5V8M12 13v8'],
  procurement: ['M3 3h2l2.4 11.5a2 2 0 0 0 2 1.5h7.8a2 2 0 0 0 2-1.6L21 7H6M10 21h.01M18 21h.01'],
  finance: ['M12 2v20M17 6.5C16 5.6 14.2 5 12 5c-3 0-5 1.3-5 3s1.7 2.7 5 3.5 5 2 5 3.5-2 3-5 3c-2.3 0-4.3-.8-5.5-2'],
  feedback: ['M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z', 'M8 10h.01M12 10h.01M16 10h.01'],
  reports: ['M4 20V10M10 20V4M16 20v-7M22 20H2'],
  insights: ['M9 18h6M10 22h4M8.5 14.5A7 7 0 1 1 15.5 14.5C14.5 15.3 14 16 14 18h-4c0-2-.5-2.7-1.5-3.5Z'],
  team: ['M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6M23 11h-6'],
  audit: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z', 'm9 12 2 2 4-5'],
  data: ['M4 6c0-2 3.6-4 8-4s8 2 8 4-3.6 4-8 4-8-2-8-4ZM4 6v6c0 2 3.6 4 8 4s8-2 8-4V6M4 12v6c0 2 3.6 4 8 4s8-2 8-4v-6'],
  prescription: ['M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h6M9 9h2'],
  search: ['m21 21-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'],
  sun: ['M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4', 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0'],
  moon: ['M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z'],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  chevron: ['m9 18 6-6-6-6'],
  plus: ['M12 5v14M5 12h14'],
  arrow: ['M5 12h14M13 6l6 6-6 6'],
  close: ['M6 6l12 12M18 6 6 18'],
}

export default function Icon({ name, size = 18, strokeWidth = 1.8, className = '' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      {(PATHS[name] || PATHS.grid).map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

export function ProductMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="Medtrova">
      <defs><linearGradient id="vv" x1="2" y1="2" x2="30" y2="30"><stop stopColor="#23b7a4" /><stop offset="1" stopColor="#2176ff" /></linearGradient></defs>
      <rect width="32" height="32" rx="8" fill="url(#vv)" />
      <path d="M5 17h5l2.4-6.3 3.7 11 3.1-8.1 1.7 3.4H27" stroke="white" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
