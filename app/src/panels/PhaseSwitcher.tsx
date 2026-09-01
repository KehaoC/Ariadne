import { useDocument } from '../canvas/store'
import type { TripPhase } from '../canvas/document'
import { useLanguage } from '../lib/i18n'

/** Phase stepper floating top-center: Explore → Plan → Book. */
export function PhaseSwitcher() {
  const { pick } = useLanguage()
  const { doc, dispatch } = useDocument()
  const phases: { value: TripPhase; label: string; hint: string }[] = [
    { value: 'explore', label: pick('探索', 'Explore'), hint: pick('筛选景点', 'Rate the cards') },
    { value: 'plan', label: pick('规划', 'Plan'), hint: pick('组织路线', 'Shape the route') },
    { value: 'detail', label: pick('预订', 'Book'), hint: pick('完善并支付', 'Refine & pay') },
  ]
  const activeIdx = phases.findIndex((p) => p.value === doc.phase)

  return (
    <div className="phase-switcher">
      {phases.map((p, i) => {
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
            {i < phases.length - 1 && <span className={`phase-line${i < activeIdx ? ' is-done' : ''}`} />}
          </span>
        )
      })}
    </div>
  )
}
