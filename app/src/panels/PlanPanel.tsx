import { useCallback, useRef, useState } from 'react'
import type { Activity, TravelPlan } from '../types'

const CATEGORY_ICON: Record<string, string> = {
  transport: '🚗',
  stay: '🏨',
  food: '🍜',
  attraction: '🎡',
  shopping: '🛍️',
  other: '📍',
}

type EditableFieldProps = {
  value: string
  onCommit: (next: string) => void
  className?: string
  placeholder?: string
}

/**
 * An inline text editor: renders as plain text, becomes an input on click,
 * commits on blur or Enter (Escape cancels). Used throughout the plan panel so
 * every user edit flows back to the bridge (and thus to the agent's next read).
 */
function EditableField({ value, onCommit, className, placeholder }: EditableFieldProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const ref = useRef<HTMLInputElement | null>(null)

  const start = () => {
    setDraft(value)
    setEditing(true)
    requestAnimationFrame(() => ref.current?.select())
  }
  const commit = () => {
    setEditing(false)
    const next = draft.trim()
    if (next !== value) onCommit(next)
  }
  const cancel = () => {
    setEditing(false)
    setDraft(value)
  }

  if (editing) {
    return (
      <input
        ref={ref}
        className={`editable-input ${className ?? ''}`}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          else if (e.key === 'Escape') cancel()
        }}
        autoFocus
      />
    )
  }
  return (
    <span
      className={`editable ${className ?? ''}`}
      title="Click to edit"
      onClick={start}
    >
      {value || <span className="editable-placeholder">{placeholder ?? '—'}</span>}
    </span>
  )
}

function ActivityRow({ activity, onChange }: { activity: Activity; onChange: (a: Activity) => void }) {
  const patch = (k: keyof Activity, v: string) => onChange({ ...activity, [k]: v })
  return (
    <li className="activity">
      <span className="activity-time">
        <EditableField value={activity.time} onCommit={(v) => patch('time', v)} placeholder="Time" />
      </span>
      <span className="activity-body">
        <span className="activity-title">
          {CATEGORY_ICON[activity.category] ?? '📍'}{' '}
          <EditableField value={activity.title} onCommit={(v) => patch('title', v)} placeholder="Activity" />
          {activity.cost && (
            <span className="activity-cost">
              <EditableField value={activity.cost} onCommit={(v) => patch('cost', v)} />
            </span>
          )}
        </span>
        <span className="activity-desc">
          <EditableField value={activity.description} onCommit={(v) => patch('description', v)} placeholder="Description" />
        </span>
        <span className="activity-loc">
          <EditableField value={activity.location} onCommit={(v) => patch('location', v)} placeholder="Location" />
        </span>
      </span>
    </li>
  )
}

export function PlanPanel({
  plan,
  running,
  onPlanChange,
}: {
  plan: TravelPlan | null
  running: boolean
  onPlanChange: (plan: TravelPlan) => void
}) {
  const patchPlan = useCallback(
    (patch: Partial<TravelPlan>) => {
      if (!plan) return
      onPlanChange({ ...plan, ...patch })
    },
    [plan, onPlanChange],
  )

  const patchDay = useCallback(
    (dayIndex: number, patch: Partial<TravelPlan['days'][number]>) => {
      if (!plan) return
      const days = plan.days.map((d, i) => (i === dayIndex ? { ...d, ...patch } : d))
      onPlanChange({ ...plan, days })
    },
    [plan, onPlanChange],
  )

  const patchActivity = useCallback(
    (dayIndex: number, activityIndex: number, activity: Activity) => {
      if (!plan) return
      const days = plan.days.map((d, i) => {
        if (i !== dayIndex) return d
        const activities = d.activities.map((a, j) => (j === activityIndex ? activity : a))
        return { ...d, activities }
      })
      onPlanChange({ ...plan, days })
    },
    [plan, onPlanChange],
  )

  if (!plan) {
    return (
      <div className="plan-panel plan-empty">
        <div className="plan-empty-hero">🗺️</div>
        <h2>Composing your route…</h2>
        <p>The agent is weaving your must-go places into a day-by-day route. It lands here in a moment.</p>
        <p className="plan-empty-hint">Once it lands, click any text to edit — changes sync straight back.</p>
        {running && <div className="plan-loading">Planning…</div>}
      </div>
    )
  }

  return (
    <div className="plan-panel">
      <header className="plan-header">
        <h1><EditableField value={plan.title} onCommit={(v) => patchPlan({ title: v })} /></h1>
        <div className="plan-meta">
          <span className="plan-dest">
            📍 <EditableField value={plan.destination} onCommit={(v) => patchPlan({ destination: v })} placeholder="Destination" />
          </span>
          {(plan.startDate || plan.endDate) && (
            <span className="plan-dates">
              <EditableField value={plan.startDate} onCommit={(v) => patchPlan({ startDate: v })} placeholder="Start date" />
              {' → '}
              <EditableField value={plan.endDate} onCommit={(v) => patchPlan({ endDate: v })} placeholder="End date" />
            </span>
          )}
        </div>
        <p className="plan-summary">
          <EditableField value={plan.summary} onCommit={(v) => patchPlan({ summary: v })} placeholder="One-line summary" />
        </p>
      </header>

      <div className="plan-days">
        {plan.days.map((day, di) => (
          <section className="plan-day" key={day.day} style={{ animationDelay: `${Math.min(di, 10) * 80}ms` }}>
            <div className="plan-day-head">
              <span className="plan-day-num">Day {day.day}</span>
              <span className="plan-day-title">
                <EditableField value={day.title} onCommit={(v) => patchDay(di, { title: v })} placeholder="Day theme" />
              </span>
              {day.date && (
                <span className="plan-day-date">
                  <EditableField value={day.date} onCommit={(v) => patchDay(di, { date: v })} />
                </span>
              )}
            </div>
            <p className="plan-day-notes">
              <EditableField value={day.notes} onCommit={(v) => patchDay(di, { notes: v })} placeholder="Notes" />
            </p>
            {day.activities.length > 0 && (
              <ul className="plan-activities">
                {day.activities.map((a, ai) => (
                  <ActivityRow key={`${day.day}-${ai}`} activity={a} onChange={(na) => patchActivity(di, ai, na)} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {running && <div className="plan-loading">Updating…</div>}
      <p className="plan-edit-hint">✏️ Click any text to edit — changes sync back to the agent.</p>
    </div>
  )
}
