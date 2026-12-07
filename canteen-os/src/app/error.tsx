'use client'

import { LogoMark } from '@/components/Logo'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-6 text-center">
      <div>
        <div className="flex justify-center">
          <LogoMark size={48} />
        </div>
        <h1 className="mt-6 text-3xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-mute">Usually a weak network. Nothing you ordered is lost.</p>
        <button onClick={reset} className="btn btn-primary mt-6">
          Try again
        </button>
      </div>
    </main>
  )
}
