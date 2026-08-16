import { useEffect, useMemo, useRef, useState } from 'react'
import type { BookingItem } from '../lib/agent'
import type { TripPhase } from '../canvas/document'

const KIND_ICON: Record<string, string> = {
  flight: '✈️',
  hotel: '🏨',
  ticket: '🎟️',
  transfer: '🚐',
  activity: '🌊',
  other: '📦',
}

function fmt(price?: { amount?: number; currency?: string }) {
  if (price?.amount == null) return '—'
  const cur = price.currency ?? 'CNY'
  const sym = cur === 'CNY' ? '¥' : cur === 'IDR' ? 'Rp' : `${cur} `
  return `${sym}${price.amount.toLocaleString()}`
}

/** Extract a booking URL the agent embedded in the subtitle, if any. */
function splitSubtitle(subtitle?: string): { text: string; url: string | null } {
  if (!subtitle) return { text: '', url: null }
  const m = subtitle.match(/https?:\/\/\S+/)
  if (!m) return { text: subtitle, url: null }
  return { text: subtitle.replace(m[0], '').replace(/\s{2,}/g, ' ').trim(), url: m[0] }
}

/**
 * The pay-with-agent sheet. The agent proposes bookable items (flights,
 * hotels, tickets); the user pays or declines each — or everything at once.
 * A floating pill announces the pending total; the sheet slides up on click
 * (or auto-opens when a fresh proposal lands in the book phase).
 */
export function CheckoutSheet({
  bookings,
  onSetStatus,
  phase,
}: {
  bookings: BookingItem[]
  onSetStatus: (id: string, status: BookingItem['status']) => Promise<void>
  phase: TripPhase
}) {
  const [open, setOpen] = useState(false)
  const [paying, setPaying] = useState<Set<string>>(new Set())
  const [pulse, setPulse] = useState(false)
  const prevProposedRef = useRef(0)

  const proposed = useMemo(() => bookings.filter((b) => b.status === 'proposed'), [bookings])
  const paid = useMemo(() => bookings.filter((b) => b.status === 'paid'), [bookings])
  const declined = useMemo(() => bookings.filter((b) => b.status === 'declined'), [bookings])
  const dueTotal = proposed.reduce((s, b) => s + (b.price?.amount ?? 0), 0)
  const paidTotal = paid.reduce((s, b) => s + (b.price?.amount ?? 0), 0)

  // Auto-open when a new proposal batch arrives during the book phase; the
  // pill pulses to draw the eye when it stays closed.
  useEffect(() => {
    if (proposed.length > prevProposedRef.current) {
      if (phase === 'detail') setOpen(true)
      setPulse(true)
      const t = setTimeout(() => setPulse(false), 2600)
      prevProposedRef.current = proposed.length
      return () => clearTimeout(t)
    }
    prevProposedRef.current = proposed.length
  }, [proposed.length, phase])

  if (bookings.length === 0) return null

  async function pay(id: string) {
    setPaying((s) => new Set(s).add(id))
    // Mock processing beat — long enough to feel the transaction.
    await new Promise((r) => setTimeout(r, 900))
    await onSetStatus(id, 'paid')
    setPaying((s) => {
      const n = new Set(s)
      n.delete(id)
      return n
    })
  }

  async function payAll() {
    for (const b of proposed) {
      // Sequential reads better as a checkout ritual than a burst.
      // eslint-disable-next-line no-await-in-loop
      await pay(b.id)
    }
  }

  const allPaid = bookings.length > 0 && proposed.length === 0 && declined.length === 0

  return (
    <>
      <button className={`co-pill${open ? ' is-hidden' : ''}${pulse ? ' is-new' : ''}`} onClick={() => setOpen(true)}>
        <span className="co-pill-icon">🧾</span>
        {proposed.length > 0 ? (
          <>
            <strong>{proposed.length} to book</strong>
            <span className="co-pill-total">{fmt({ amount: dueTotal })}</span>
          </>
        ) : (
          <strong>Booked {paid.length} · {fmt({ amount: paidTotal })}</strong>
        )}
      </button>

      {open && (
        <div className="co-backdrop" onClick={() => setOpen(false)}>
          <div className="co-sheet" onClick={(e) => e.stopPropagation()}>
            <header className="co-header">
              <div>
                <h2 className="co-title">Checkout</h2>
                <p className="co-sub">Proposed by your agent from live Fliggy prices</p>
              </div>
              <button className="co-close" onClick={() => setOpen(false)} aria-label="Close">×</button>
            </header>

            <div className="co-list">
              {bookings.map((b) => {
                const { text, url } = splitSubtitle(b.subtitle)
                const isPaying = paying.has(b.id)
                return (
                  <div key={b.id} className={`co-item is-${b.status}`}>
                    <span className="co-item-icon">{KIND_ICON[b.kind] ?? KIND_ICON.other}</span>
                    <div className="co-item-body">
                      <div className="co-item-title">{b.title}</div>
                      {text && <div className="co-item-sub">{text}</div>}
                      <div className="co-item-meta">
                        {b.date && <span>{b.date}</span>}
                        {url && (
                          <a href={url} target="_blank" rel="noreferrer" className="co-link">
                            Booking link ↗
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="co-item-right">
                      <div className="co-item-price">{fmt(b.price)}</div>
                      {b.status === 'proposed' && (
                        <div className="co-item-actions">
                          <button className="co-pay" disabled={isPaying} onClick={() => pay(b.id)}>
                            {isPaying ? <span className="co-spinner" /> : 'Pay'}
                          </button>
                          <button className="co-decline" disabled={isPaying} onClick={() => onSetStatus(b.id, 'declined')}>
                            Skip
                          </button>
                        </div>
                      )}
                      {b.status === 'paid' && <span className="co-chip co-chip-paid">✓ Paid</span>}
                      {b.status === 'declined' && (
                        <button className="co-restore" onClick={() => onSetStatus(b.id, 'proposed')}>
                          Restore
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <footer className="co-footer">
              {allPaid ? (
                <div className="co-success">🎉 All set — flights, stays and tickets are locked in.</div>
              ) : (
                <>
                  <div className="co-total">
                    <span>Due now</span>
                    <strong>{fmt({ amount: dueTotal })}</strong>
                  </div>
                  <button className="co-pay-all" disabled={proposed.length === 0 || paying.size > 0} onClick={payAll}>
                    {paying.size > 0 ? 'Processing…' : `Pay all · ${fmt({ amount: dueTotal })}`}
                  </button>
                </>
              )}
              {paid.length > 0 && !allPaid && (
                <div className="co-paid-note">Already paid: {fmt({ amount: paidTotal })} across {paid.length} item{paid.length > 1 ? 's' : ''}</div>
              )}
            </footer>
          </div>
        </div>
      )}
    </>
  )
}
