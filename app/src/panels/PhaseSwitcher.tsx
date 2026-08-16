import { useDocument } from '../canvas/store'
import type { TripPhase } from '../canvas/document'

const PHASES: { value: TripPhase; label: string; hint: string }[] = [
  { value: 'explore', label: 'Explore', hint: 'Rate the cards' },
  { value: 'plan', label: 'Plan', hint: 'Shape the route' },
  { value: 'detail', label: 'Book', hint: 'Refine & pay' },
]

/** Phase stepper floating top-center: Explore → Plan → Book. */
export function PhaseSwitcher() {
  const { doc, dispatch } = useDocument()
  const activeIdx = PHASES.findIndex((p) => p.value === doc.phase)

  return (
    <div className="phase-switcher">
      {PHASES.map((p, i) => {
        const state = i < activeIdx ? 'done' : i === activeIdx ? 'active' : 'todo'
        return (
          <span key={p.value} className="phase-step">
            <button
              className={`phase-btn is-${state}`}
              onClick={() => dispatch({ type: 'setPhase', phase: p.value })}
              title={p.hint}
            >
              <span className="phase-num">{i < activeIdx ? '✓' : i + 1}</span>
              <span className="phase-label">{p.label}</span>
            </button>
            {i < PHASES.length - 1 && <span className={`phase-line${i < activeIdx ? ' is-done' : ''}`} />}
          </span>
        )
      })}
    </div>
  )
}
