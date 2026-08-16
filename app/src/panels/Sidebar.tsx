import { useState } from 'react'
import { DiscoverPanel } from './DiscoverPanel'
import { PlanPanel } from './PlanPanel'
import type { TravelPlan } from '../types'

/**
 * The single left rail: a tab bar toggles between the recommendation feed
 * ("For you") and the full-text itinerary ("Itinerary"). Both live in the same
 * pane so the plan surface never has two competing side panels.
 */
export function Sidebar({
  plan,
  running,
  onPlanChange,
}: {
  plan: TravelPlan | null
  running: boolean
  onPlanChange: (plan: TravelPlan) => void
}) {
  const [tab, setTab] = useState<'for-you' | 'itinerary'>('for-you')

  return (
    <div className="sidebar">
      <div className="sidebar-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'for-you'}
          className={`sidebar-tab${tab === 'for-you' ? ' is-active' : ''}`}
          onClick={() => setTab('for-you')}
        >
          For you
        </button>
        <button
          role="tab"
          aria-selected={tab === 'itinerary'}
          className={`sidebar-tab${tab === 'itinerary' ? ' is-active' : ''}`}
          onClick={() => setTab('itinerary')}
        >
          Itinerary
          {plan ? <span className="sidebar-tab-badge">{plan.days.length}d</span> : null}
        </button>
      </div>

      <div className="sidebar-body">
        {tab === 'for-you' ? (
          <DiscoverPanel bare />
        ) : (
          <PlanPanel plan={plan} running={running} onPlanChange={onPlanChange} />
        )}
      </div>
    </div>
  )
}
