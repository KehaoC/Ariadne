import { useState } from 'react'

/** Project logo: a simple route glyph, rendered in the accent color. */
function Logo() {
  return (
    <svg className="logo-mark" viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <circle cx="5" cy="19" r="2.2" fill="currentColor" />
      <circle cx="12" cy="8" r="2.2" fill="currentColor" opacity="0.55" />
      <circle cx="19" cy="14" r="2.2" fill="currentColor" opacity="0.3" />
      <path
        d="M6.8 17.4 10.6 9.6M13.4 9.3l4 3.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  )
}

export function TopBar() {
  const [showToast, setShowToast] = useState(false)

  function onLogin() {
    // Auth backend is not wired yet; show a placeholder toast without
    // blocking the onboarding experience.
    setShowToast(true)
    setTimeout(() => setShowToast(false), 2400)
  }

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <Logo />
        <span className="topbar-name">Ariadne</span>
      </div>
      <div className="topbar-actions">
        <button className="btn-login" type="button" onClick={onLogin}>
          Sign in
        </button>
      </div>
      {showToast && <div className="topbar-toast">Sign-in is coming soon</div>}
    </header>
  )
}
