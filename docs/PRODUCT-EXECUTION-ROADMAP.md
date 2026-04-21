# Product Execution Roadmap (2026)

This roadmap turns the current codebase into a full modern practice-management
platform while keeping delivery incremental and testable.

## Product Goals

- Deliver reliable desktop + mobile continuity.
- Reduce admin workload (scheduling, reminders, billing flows).
- Increase client self-service (portal + booking + forms).
- Improve retention and monetization (Pro feature depth).
- Preserve privacy/compliance posture as capabilities expand.

## Current Baseline (from codebase)

- Desktop: patients, appointments, billing, invoices, quotes, monthly revenue,
  GDPR, email config, backup/import.
- Mobile: local-first app with core read/write workflows and JSON import from
  desktop exports.
- Architecture: Electron IPC + React renderer + hexagonal application layer +
  shared schema/types.
- Commercial: Free/Pro gating and optional license server.

## Delivery Strategy

- Build by vertical slices, not mega refactors.
- Keep `packages/application` as the domain source of truth.
- Evolve `packages/shared` schema/types with backward-compatible migrations.
- Expose new capabilities through explicit IPC/controller boundaries.
- Ship each epic behind feature flags where appropriate.

---

## Phase A - Foundation and High-ROI Features

### Epic A1: Sync 1.0 (Desktop <-> Mobile)

#### Scope

- Device-level configuration and status visibility.
- Reliable push/pull loops and conflict handling UX.
- Mobile sync transport integration (not only JSON import).
- Initial account/device binding model.

#### Technical Work

1. Harden desktop sync service configuration flow.
2. Add sync state model in mobile app composition layer.
3. Introduce authenticated sync API contract (versioned).
4. Add remote change application paths for mobile entities.
5. Add conflict surfaces and retry semantics in UI.

#### Data/Contract Changes

- Extend sync metadata in `meta` table (source, last success, failures).
- Expand remote-change payload validation and schema versioning.
- Add sync handshake capability/version endpoints.

#### Acceptance Criteria

- A patient created/edited on desktop appears on mobile after sync.
- Billing session edits reconcile deterministically with conflicts.
- Sync status is visible, actionable, and auditable on both clients.

---

### Epic A2: Reminders and No-Show Prevention

#### Scope

- Configurable reminder rules (T-24h, T-2h, custom offsets).
- Appointment lifecycle states (confirmed/cancelled/no-show).
- Reminder delivery logs for operational visibility.

#### Technical Work

1. Add reminder preferences domain model and persistence.
2. Add scheduler job runner in desktop main process.
3. Integrate with existing email sending pathways.
4. Add no-show/cancellation actions in appointments UI.
5. Add KPI counters (no-show rate by month).

#### Acceptance Criteria

- Scheduled reminders are sent once per rule with idempotency guards.
- Failed sends are retriable with visible error state.
- No-show metrics update from appointment state transitions.

---

### Epic A3: Recurring Scheduling + Waitlist

#### Scope

- Recurring appointment templates (weekly, bi-weekly, custom cadence).
- Single-occurrence override/cancel without breaking parent series.
- Waitlist entries and automatic slot proposals.

#### Technical Work

1. Add recurrence model and exception model in shared schema.
2. Generate appointment instances with bounded horizon windows.
3. Add series-aware edit flows in appointments/billing views.
4. Add waitlist model with priority and matching rules.
5. Add conflict detection against practitioner availability.

#### Acceptance Criteria

- Series creation/editing works without duplicate/drift issues.
- Cancelling one occurrence preserves future schedule integrity.
- Waitlisted patients receive deterministic slot suggestions.

---

## Phase B - Competitive Feature Layer

### Epic B1: Client Portal MVP

#### Scope

- Secure client access for booking, forms, and document retrieval.
- Intake/consent submission and controlled file exchange.
- Invoice/quote access and payment status visibility.

#### Technical Work

1. Portal auth + invite model (tokenized onboarding).
2. Public API surface for allowed patient actions.
3. Server-side document access policies and audit events.
4. Booking availability and request/confirmation workflow.
5. Initial portal UI (web-first).

#### Acceptance Criteria

- Invited clients can complete intake and request appointments.
- Portal actions are auditable and permission-scoped.
- Practitioner can approve/reject booking requests in-app.

---

### Epic B2: Telehealth Sessions

#### Scope

- Virtual appointment metadata and join links.
- Session state tracking (scheduled, waiting, completed).
- Post-session note workflow handoff.

#### Technical Work

1. Extend appointment model for telehealth attributes.
2. Provider abstraction for telehealth backends.
3. UI integration in appointment detail + calendar cards.
4. Session-level logs and link lifecycle management.

#### Acceptance Criteria

- Telehealth appointment can be created and joined from app.
- Session metadata remains available in billing/history contexts.

---

### Epic B3: Clinical Notes + Outcomes

#### Scope

- Structured templates (SOAP/DAP).
- Standardized assessments (initial: PHQ-9, GAD-7).
- Outcome trend visualizations per patient.

#### Technical Work

1. Add notes/outcome domain entities in shared/application.
2. Add secure storage and export controls.
3. Add patient timeline panels for clinical context.
4. Add aggregate outcome trend widgets.

#### Acceptance Criteria

- Clinician can record notes and assessments in-session.
- Scores trend over time and are exportable with consent controls.

---

## Phase C - Scale and Differentiation

### Epic C1: Team / Multi-Practitioner / RBAC

#### Scope

- Multi-provider support, locations, and role permissions.
- Per-role access to billing, GDPR, and integrations.

#### Technical Work

1. Replace single-practitioner assumptions in schema and UI.
2. Add org/provider tables and relation updates.
3. Add role and permission enforcement in controllers/use cases.

#### Acceptance Criteria

- Multiple practitioners operate in one workspace safely.
- Role boundaries are enforced server-side/main-process-side.

---

### Epic C2: Advanced Analytics

#### Scope

- Operational and revenue dashboards.
- Aging receivables, utilization, no-show trends, retention signals.

#### Technical Work

1. Add aggregate query paths and cached rollups.
2. Add analytics views with filtering/export.
3. Add Pro-tier reporting packages.

#### Acceptance Criteria

- Monthly review metrics load quickly and match source records.

---

### Epic C3: Integrations and Interoperability

#### Scope

- Stronger calendar/accounting integrations.
- Interop-ready export/API strategy (FHIR-aligned where relevant).

#### Technical Work

1. Connector framework with provider-specific adapters.
2. Mapping layer for external schemas and validation.
3. Audit and consent-aware data exchange policies.

#### Acceptance Criteria

- At least one accounting and one calendar deep integration shipped.
- Interop exports/imports are versioned and documented.

---

## Cross-Cutting Engineering Tracks

### Security & Compliance

- Expand threat model per new surface area (portal, telehealth, APIs).
- Add key management and secret rotation playbooks.
- Preserve audit log completeness for all critical actions.

### Reliability & Observability

- Standardize structured logs for sync/reminders/portal actions.
- Add feature-specific health endpoints and smoke checks.
- Add retry/backoff policy standards for network operations.

### Testing Strategy

- Domain: unit tests in `packages/application`.
- Desktop main adapters/controllers: integration-style tests.
- UI: targeted view tests + Playwright E2E for critical journeys.
- Mobile: route-level behavior tests and sync contract tests.

### Release and Rollout

- Use feature flags for risky features (sync/portal/telehealth).
- Ship pilot cohorts first, then staged general rollout.
- Add migration checks and rollback scripts per schema update.

---

## Milestone Checklist

### M1 (Kickoff complete)

- [ ] Roadmap documented and accepted.
- [ ] Sync 1.0 foundational code work started.
- [ ] Regression tests green for touched modules.

### M2 (Phase A complete)

- [ ] Sync 1.0 usable in production paths.
- [ ] Reminders/no-show released.
- [ ] Recurring + waitlist released.

### M3 (Phase B complete)

- [ ] Client portal MVP live.
- [ ] Telehealth released.
- [ ] Notes/outcomes released.

### M4 (Phase C complete)

- [ ] Team/RBAC delivered.
- [ ] Analytics suite delivered.
- [ ] Integration framework and initial connectors shipped.

