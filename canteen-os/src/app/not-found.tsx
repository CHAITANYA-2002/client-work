import Link from 'next/link'
import { LogoMark } from '@/components/Logo'

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-6 text-center">
      <div>
        <div className="flex justify-center">
          <LogoMark size={48} />
        </div>
        <h1 className="mt-6 text-4xl font-semibold">This page isn&apos;t on the menu</h1>
        <p className="mt-2 text-sm text-mute">The link may be old or mistyped.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/app" className="btn btn-primary">
            Order food
          </Link>
          <Link href="/" className="btn btn-ghost">
            All screens
          </Link>
        </div>
      </div>
    </main>
  )
}
