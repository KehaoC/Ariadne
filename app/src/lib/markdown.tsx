/**
 * A minimal, dependency-free markdown renderer for the agent chat: bold,
 * italic, inline code, links, headings, and bullet/numbered lists. Enough for
 * the agent's short, structured replies without pulling in a full parser.
 */
import type { ReactNode } from 'react'

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  // Split on the strongest constructs first, then recurse via a simple token
  // scan. Handles **bold**, *italic*, `code`, and [text](url).
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g
  const parts = text.split(re)
  parts.forEach((part, i) => {
    if (!part) return
    let m
    if ((m = part.match(/^\*\*([^*]+)\*\*$/))) {
      nodes.push(<strong key={i}>{m[1]}</strong>)
    } else if ((m = part.match(/^\*([^*]+)\*$/))) {
      nodes.push(<em key={i}>{m[1]}</em>)
    } else if ((m = part.match(/^`([^`]+)`$/))) {
      nodes.push(<code key={i} className="md-code">{m[1]}</code>)
    } else if ((m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/))) {
      nodes.push(
        <a key={i} href={m[2]} target="_blank" rel="noreferrer" className="md-link">
          {m[1]}
        </a>,
      )
    } else {
      nodes.push(part)
    }
  })
  return nodes
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  let list: { kind: 'ul' | 'ol'; items: ReactNode[] } | null = null
  let key = 0

  const flushList = () => {
    if (!list) return
    const { kind, items } = list
    blocks.push(
      kind === 'ul' ? (
        <ul key={`l${key++}`} className="md-list">{items.map((it, i) => <li key={i}>{it}</li>)}</ul>
      ) : (
        <ol key={`l${key++}`} className="md-list">{items.map((it, i) => <li key={i}>{it}</li>)}</ol>
      ),
    )
    list = null
  }

  for (const line of lines) {
    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      flushList()
      const level = Math.min(heading[1].length, 4)
      const Tag = (({ 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4' }) as const)[level as 1 | 2 | 3 | 4]
      blocks.push(<Tag key={`h${key++}`} className="md-heading">{inline(heading[2])}</Tag>)
      continue
    }
    const ul = line.match(/^\s*[-*]\s+(.*)$/)
    if (ul) {
      if (!list || list.kind !== 'ul') { flushList(); list = { kind: 'ul', items: [] } }
      list.items.push(inline(ul[1]))
      continue
    }
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (ol) {
      if (!list || list.kind !== 'ol') { flushList(); list = { kind: 'ol', items: [] } }
      list.items.push(inline(ol[1]))
      continue
    }
    if (line.trim() === '') {
      flushList()
      continue
    }
    flushList()
    blocks.push(<p key={`p${key++}`} className="md-p">{inline(line)}</p>)
  }
  flushList()
  return <div className="md">{blocks}</div>
}
