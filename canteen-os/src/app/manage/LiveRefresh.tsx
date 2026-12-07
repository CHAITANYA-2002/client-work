'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Re-runs the server page every few seconds so live numbers stay current. */
export function LiveRefresh({ seconds }: { seconds: number }) {
  const router = useRouter()
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, seconds * 1000)
    return () => clearInterval(t)
  }, [router, seconds])
  return null
}
