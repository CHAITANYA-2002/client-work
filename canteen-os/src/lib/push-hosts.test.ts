import { describe, expect, it } from 'vitest'
import { isPushEndpoint } from './push-hosts'

describe('isPushEndpoint', () => {
  it('accepts the browser push services', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true)
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true)
    expect(isPushEndpoint('https://web.push.apple.com/abc')).toBe(true)
    expect(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=abc')).toBe(true)
  })

  it('refuses anything else, so the server cannot be pointed at other addresses', () => {
    expect(isPushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false)
    expect(isPushEndpoint('https://evil.example.com/fcm.googleapis.com')).toBe(false)
    expect(isPushEndpoint('https://fcm.googleapis.com.evil.example/abc')).toBe(false)
    expect(isPushEndpoint('https://169.254.169.254/latest')).toBe(false)
    expect(isPushEndpoint('not a url')).toBe(false)
  })
})
