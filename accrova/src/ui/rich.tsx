import { Fragment, type ReactNode } from 'react'

/** Shows **bold**, _slanted_ and "- " list lines. The text stays text, so nobody can slip in HTML. */
export function Rich({ text }: { text: string }) {
  const inline = (line: string): ReactNode[] =>
    line.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <b key={i}>{part.slice(2, -2)}</b>
      if (/^_[^_]+_$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>
      return <Fragment key={i}>{part}</Fragment>
    })
  return <div className="rich">{text.split('\n').map((line, i) => <p key={i} className={line.startsWith('- ') ? 'item' : undefined}>{inline(line.startsWith('- ') ? line.slice(2) : line)}</p>)}</div>
}

export function wrap(text: string, from: number, to: number, kind: 'bold' | 'slant' | 'list'): string {
  if (kind === 'list') {
    const start = text.lastIndexOf('\n', from - 1) + 1
    return text.slice(0, start) + text.slice(start, to).split('\n').map((l) => (l.startsWith('- ') ? l : `- ${l}`)).join('\n') + text.slice(to)
  }
  const mark = kind === 'bold' ? '**' : '_'
  return `${text.slice(0, from)}${mark}${text.slice(from, to) || 'text'}${mark}${text.slice(to)}`
}
