import 'server-only'
import webpush from 'web-push'
import { one, q } from './db'
import { translate, parseLang } from './i18n'

let configured: boolean | null = null

function ready() {
  if (configured !== null) return configured
  const pub = process.env.VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  configured = !!(pub && priv)
  if (configured) webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? 'https://canteen-os-demo.vercel.app', pub!, priv!)
  return configured
}

const MAX_SUBS_PER_PERSON = 5

export async function saveSubscription(customerId: number, sub: { endpoint: string; p256dh: string; auth: string }, lang: string) {
  await q(
    `INSERT INTO push_subs (customer_id, endpoint, p256dh, auth, lang) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE SET customer_id = EXCLUDED.customer_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, lang = EXCLUDED.lang`,
    [customerId, sub.endpoint, sub.p256dh, sub.auth, parseLang(lang)],
  )
  // Keep only the newest few devices per person.
  await q(
    `DELETE FROM push_subs WHERE customer_id = $1 AND id NOT IN (SELECT id FROM push_subs WHERE customer_id = $1 ORDER BY created_at DESC, id DESC LIMIT ${MAX_SUBS_PER_PERSON})`,
    [customerId],
  )
}

export async function removeSubscription(customerId: number, endpoint: string) {
  await q(`DELETE FROM push_subs WHERE customer_id = $1 AND endpoint = $2`, [customerId, endpoint])
}

/** Tells the employee's phones that their order is ready. Never throws: the kitchen must not be blocked by it. */
export async function notifyReady(orderId: number) {
  try {
    if (!ready()) return
    const order = await one<{ customer_id: number | null; token: number }>(`SELECT customer_id, token FROM orders WHERE id = $1`, [orderId])
    if (!order?.customer_id) return
    const subs = await q<{ id: number; endpoint: string; p256dh: string; auth: string; lang: string }>(
      `SELECT id, endpoint, p256dh, auth, lang FROM push_subs WHERE customer_id = $1`,
      [order.customer_id],
    )
    await Promise.all(
      subs.map(async (s) => {
        const lang = parseLang(s.lang)
        const payload = JSON.stringify({
          title: translate(lang, 'Token #{token} is ready', { token: order.token }),
          body: translate(lang, 'Your food is ready. Show this token at the pickup counter.'),
          tag: `order-${orderId}`,
          url: '/app',
        })
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 1800, urgency: 'high', timeout: 4000 })
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode
          if (status === 404 || status === 410) await q(`DELETE FROM push_subs WHERE id = $1`, [s.id])
          else console.error('Push failed', status ?? error)
        }
      }),
    )
  } catch (error) {
    console.error('Ready notification failed', error)
  }
}
