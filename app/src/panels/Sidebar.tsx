import { useState } from 'react'
import { DiscoverPanel } from './DiscoverPanel'
import { PlanPanel } from './PlanPanel'
import { AttractionPlannerPanel } from './AttractionPlannerPanel'
import { WeatherPanel } from './WeatherPanel'
import type { TravelPlan } from '../types'
import { useLanguage } from '../lib/i18n'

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
  const { pick } = useLanguage()
  const [tab, setTab] = useState<'for-you' | 'planner' | 'weather' | 'itinerary'>('planner')

  function generatePlan(nextPlan: TravelPlan) {
    onPlanChange(nextPlan)
    setTab('itinerary')
  }

  return (
    <div className="sidebar">
      <div className="sidebar-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'for-you'}
          className={`sidebar-tab${tab === 'for-you' ? ' is-active' : ''}`}
          onClick={() => setTab('for-you')}
        >
          {pick('推荐', 'For you')}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'planner'}
          className={`sidebar-tab${tab === 'planner' ? ' is-active' : ''}`}
          onClick={() => setTab('planner')}
        >
          {pick('景点规划', 'Planner')}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'weather'}
          className={`sidebar-tab${tab === 'weather' ? ' is-active' : ''}`}
          onClick={() => setTab('weather')}
        >
          {pick('天气行李', 'Weather')}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'itinerary'}
          className={`sidebar-tab${tab === 'itinerary' ? ' is-active' : ''}`}
          onClick={() => setTab('itinerary')}
        >
          {pick('行程', 'Itinerary')}
          {plan ? <span className="sidebar-tab-badge">{plan.days.length}d</span> : null}
        </button>
      </div>

      <div className="sidebar-body">
        {tab === 'for-you' ? (
          <DiscoverPanel bare />
        ) : tab === 'planner' ? (
          <AttractionPlannerPanel onGenerate={generatePlan} />
        ) : tab === 'weather' ? (
          <WeatherPanel />
        ) : (
          <PlanPanel plan={plan} running={running} onPlanChange={onPlanChange} />
        )}
      </div>
    </div>
  )
}
