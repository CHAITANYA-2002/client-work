'use client'

// Small touches that make the screens feel alive: a voice for the kitchen, a dot that flies into the
// cart, a buzz, and confetti when food is ready. Each one is optional and silently skipped where the
// browser does not support it or the person asked for reduced motion.

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

let pointer: { x: number; y: number } | null = null
let tracking = false

/** Remembers where the last tap was, so an "add" can fly from the button that was pressed. */
function trackPointer() {
  if (tracking || typeof window === 'undefined') return
  tracking = true
  window.addEventListener('pointerdown', (e) => (pointer = { x: e.clientX, y: e.clientY }), { capture: true, passive: true })
}
trackPointer()

export function buzz(ms: number | number[] = 12) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    // Not every phone allows vibration.
  }
}

/** The cart button that is actually on screen (a page may render one per layout). */
function cartTarget(): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('[data-cart-target]')].find((el) => el.getBoundingClientRect().width > 0)
}

/** A saffron dot flies from the tapped button to the cart bar, which then bumps. */
export function flyToCart() {
  if (typeof document === 'undefined' || reduced() || !pointer) return
  const end = cartTarget()?.getBoundingClientRect()
  const to = end ? { x: end.left + end.width / 2, y: end.top + end.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight - 110 }
  const dot = document.createElement('div')
  dot.className = 'fly-dot'
  dot.style.left = `${pointer.x - 11}px`
  dot.style.top = `${pointer.y - 11}px`
  document.body.appendChild(dot)
  const dx = to.x - pointer.x
  const dy = to.y - pointer.y
  const run = dot.animate(
    [
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 90}px) scale(0.9)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0.6 },
    ],
    { duration: 560, easing: 'cubic-bezier(.3,.7,.4,1)' },
  )
  run.onfinish = () => {
    dot.remove()
    cartTarget()?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' })
  }
}

const CONFETTI = ['#c29a5b', '#2f7d5b', '#d4573b', '#f2c14e', '#fffdf8']

/** A short burst of confetti from the top of the screen. */
export function confetti(pieces = 70) {
  if (typeof document === 'undefined' || reduced()) return
  for (let i = 0; i < pieces; i++) {
    const p = document.createElement('div')
    p.className = 'confetti-bit'
    p.style.left = `${Math.random() * 100}vw`
    p.style.background = CONFETTI[i % CONFETTI.length]
    p.style.width = `${6 + Math.random() * 6}px`
    p.style.height = `${8 + Math.random() * 8}px`
    document.body.appendChild(p)
    const drift = (Math.random() - 0.5) * 220
    const spin = (Math.random() - 0.5) * 900
    const run = p.animate(
      [
        { transform: 'translate(0, -20px) rotate(0deg)', opacity: 1 },
        { transform: `translate(${drift}px, ${window.innerHeight * (0.7 + Math.random() * 0.4)}px) rotate(${spin}deg)`, opacity: 0.9 },
      ],
      { duration: 1600 + Math.random() * 1400, delay: Math.random() * 250, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' },
    )
    run.onfinish = () => p.remove()
  }
}

/** Reads a line aloud, in a Hindi voice when the device has one. Queued, so several orders read in turn. */
export function speak(text: string, lang: 'hi' | 'en' = 'hi') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    const say = new SpeechSynthesisUtterance(text)
    const want = lang === 'hi' ? 'hi' : 'en'
    say.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(want))
    if (voice) say.voice = voice
    say.rate = 0.95
    window.speechSynthesis.speak(say)
  } catch {
    // Speech is a nice-to-have.
  }
}

/** The kitchen announcement for one new ticket: token first, then what to cook. */
export function orderAnnouncement(token: number, items: { qty: number; name: string }[], lang: 'hi' | 'en' = 'hi') {
  // "Boiled Eggs (2)" is read as "Boiled Eggs": the bracket only confuses the voice.
  const shown = items.slice(0, 4).map((i) => `${i.qty} ${i.name.replace(/\s*\(.*?\)/g, "")}`)
  const more = items.length - shown.length
  if (lang === 'hi') return `नया ऑर्डर। टोकन ${token}। ${shown.join(', ')}${more > 0 ? `, और ${more} आइटम` : ''}।`
  return `New order. Token ${token}. ${shown.join(', ')}${more > 0 ? `, and ${more} more` : ''}.`
}
