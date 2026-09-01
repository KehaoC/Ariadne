# Ariadne project instructions

## Authoritative product specification

`TRAVEL_AGENT_MASTER_SPEC.md` is the long-term product and engineering authority for Phase 2 through Phase 7.

Before auditing, planning, or implementing any Phase 2–7 work, read that file completely and follow it. Treat the latest user instruction as the active phase while preserving the cross-phase principles and architecture in the master specification.

## Phase discipline

- Implement only the phase the user explicitly requests.
- Do not pre-build later phases.
- Preserve working functionality from Phase 1 and every completed phase.
- Extend the existing architecture instead of rewriting the application without necessity.
- Keep the product visual, structured, editable, explainable, and user-controlled.
- Never fabricate live or externally changing data. Preserve source, freshness, verification, and confidence metadata where applicable.
- Keep secrets server-side and give external providers loading, empty, error, and fallback states.

## Required workflow

For each requested phase:

1. Audit the current repository and previously completed phases.
2. Provide a concise file/component/service architecture plan.
3. Implement the requested phase directly when requirements are clear.
4. Run build, typecheck, lint, tests, and relevant end-to-end checks available in the repository.
5. Report real data sources, fallbacks, placeholders, credentials, limitations, and the best next step.
