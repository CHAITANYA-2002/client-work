'use client'

import { useEffect, useState } from 'react'
import { BellRing, Check, X } from 'lucide-react'
import { useT } from '@/components/Lang'
import { postJson } from '@/lib/client'

type State = 'hidden' | 'ask' | 'ios' | 'on' | 'blocked'
const DISMISS_KEY = 'rasoi-push-dismissed'

function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

function isIosBrowserTab() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  return ios && !installed
}

/** Offers "tell me when my food is ready" notifications, and keeps this phone's subscription current. */
export function PushPrompt({ publicKey }: { publicKey: string }) {
  const { t } = useT()
  const [state, setState] = useState<State>('hidden')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    if (!supported) {
      if (/iphone|ipad|ipod/i.test(navigator.userAgent) && isIosBrowserTab() && !localStorage.getItem(DISMISS_KEY)) setState('ios')
      return
    }
    if (Notification.permission === 'denied') return
    navigator.serviceWorker
      .register('/sw.js')
      .then(async (reg) => {
        const existing = await reg.pushManager.getSubscription()
        if (existing && Notification.permission === 'granted') {
          // Re-send quietly so the server has this phone even after a demo reset.
          await postJson('/api/app/push', existing.toJSON()).catch(() => {})
          return
        }
        if (!localStorage.getItem(DISMISS_KEY)) setState('ask')
      })
      .catch(() => {})
  }, [])

  async function turnOn() {
    setBusy(true)
    setError(null)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'blocked' : 'ask')
        return
      }
      const reg = await navigator.serviceWorker.ready
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }))
      await postJson('/api/app/push', sub.toJSON())
      setState('on')
      setTimeout(() => setState('hidden'), 2500)
    } catch {
      setError(t('Could not turn on notifications.'))
    } finally {
      setBusy(false)
    }
  }

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, '1')
    setState('hidden')
  }

  if (state === 'hidden') return null

  return (
    <div className="mx-5 mt-3 rounded-2xl border border-saffron/40 bg-saffron-soft/60 p-3.5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-night text-saffron">{state === 'on' ? <Check size={17} /> : <BellRing size={17} />}</span>
        <div className="min-w-0 flex-1 text-sm">
          {state === 'on' ? (
            <p className="pt-2 font-semibold">{t('Notifications are on')}</p>
          ) : state === 'blocked' ? (
            <p className="pt-0.5 text-ink-2">{t('Notifications are blocked. Allow them in your browser settings.')}</p>
          ) : (
            <>
              <p className="font-semibold">{t('Get a notification when your food is ready')}</p>
              <p className="mt-0.5 text-xs text-ink-2">
                {state === 'ios' ? t('On iPhone: tap Share, then Add to Home Screen, and open the app from there to get notifications.') : t('Even with this app closed.')}
              </p>
              {state === 'ask' && (
                <div className="mt-2.5 flex gap-2">
                  <button onClick={turnOn} disabled={busy} className="rounded-xl bg-leaf px-4 py-2 text-xs font-bold text-[#fffdf8] disabled:opacity-60">
                    {t('Turn on')}
                  </button>
                  <button onClick={dismiss} className="rounded-xl px-3 py-2 text-xs font-semibold text-mute">
                    {t('Not now')}
                  </button>
                </div>
              )}
              {error && <p className="mt-2 text-xs font-semibold text-chili">{error}</p>}
            </>
          )}
        </div>
        {state !== 'on' && (
          <button onClick={dismiss} className="p-1 text-mute" aria-label={t('Close')}>
            <X size={15} />
          </button>
        )}
      </div>
    </div>
  )
}
