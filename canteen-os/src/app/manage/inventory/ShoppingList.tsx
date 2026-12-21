'use client'

import { useState } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'

/** Copy or WhatsApp the shopping list to whoever buys the groceries. */
export function ShareList({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="flex gap-2">
      <button onClick={copy} className="btn btn-ghost px-3 py-1.5 text-xs">
        {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy list'}
      </button>
      <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary px-3 py-1.5 text-xs">
        <MessageCircle size={14} /> Send on WhatsApp
      </a>
    </div>
  )
}
