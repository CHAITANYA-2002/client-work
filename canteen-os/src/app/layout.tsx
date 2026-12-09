import type { Metadata, Viewport } from 'next'
import './globals.css'

const FONTS = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700;800&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'

export const metadata: Metadata = {
  title: { default: 'Rasoi · Corporate canteen system', template: '%s · Rasoi' },
  description: 'Ordering, billing, kitchen tickets, payments, employees and sales analytics for a corporate canteen.',
  icons: { icon: '/icon.svg', apple: '/pwa-icon/180' },
  appleWebApp: { capable: true, title: 'Canteen', statusBarStyle: 'default' },
}

export const viewport: Viewport = { themeColor: '#1f5641', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href={FONTS} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  )
}
