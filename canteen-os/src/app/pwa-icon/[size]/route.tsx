import { ImageResponse } from 'next/og'

const SIZES = new Set([180, 192, 512])

/** PNG app icons (home screen, splash) drawn from the cloche mark. */
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const size = Number((await ctx.params).size)
  if (!SIZES.has(size)) return new Response('Not found', { status: 404 })
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: 'flex', background: '#1f5641' }}>
        <svg width={size} height={size} viewBox="0 0 64 64">
          <path d="M15 41a17 17 0 0 1 34 0z" fill="#c29a5b" />
          <circle cx="32" cy="21.5" r="2.6" fill="#c29a5b" />
          <rect x="11" y="42.5" width="42" height="3.2" rx="1.6" fill="#f5ecdc" />
        </svg>
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=604800' } },
  )
}
