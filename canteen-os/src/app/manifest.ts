import type { MetadataRoute } from 'next'
import { getCanteen } from '@/lib/store'

// Read at request time: the build must never touch the database.
export const dynamic = 'force-dynamic'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const canteen = await getCanteen()
  return {
    name: `${canteen.name} · Order food`,
    short_name: 'Canteen',
    description: 'Order from your desk and pick up at the counter when your token is ready.',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    background_color: '#f6f1e8',
    theme_color: '#1f5641',
    icons: [
      { src: '/pwa-icon/192', sizes: '192x192', type: 'image/png' },
      { src: '/pwa-icon/512', sizes: '512x512', type: 'image/png' },
      { src: '/pwa-icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
