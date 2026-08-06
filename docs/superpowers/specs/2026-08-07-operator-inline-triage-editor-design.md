# Operator Inline Triage Editor Design

## Goal

Turn an expanded finding in recorded Operator run results into a compact triage workspace. A user can change the finding's status, assignee, and notes without leaving the chat, while preserving the Operator's durable action ledger and existing Ask/Auto behavior.

## User Experience

An expanded finding continues to show its canonical asset, status, source, description, evidence, and remediation. Its action area contains:

- **Open finding** for the full Findings experience.
- **Edit triage** for inline changes.

Opening **Edit triage** reveals one compact form containing:

- a status selector limited to the current status and valid next transitions;
- the existing organization-member assignee picker;
- a notes field initialized from canonical triage data;
- **Cancel** and **Save changes** controls.

The form submits only fields that differ from the canonical finding. Saving status, assignee, and notes together creates one Operator action rather than one action per control. Save is disabled when nothing changed or another Operator action is active.

The existing hard-coded **Accept risk** and **Mark fixed** shortcuts are removed so there is one consistent triage interaction. Valid transitions still make those outcomes available when appropriate.

## Architecture and Data Flow

No backend, database, or shared command change is required. The existing `update_finding_triage` command already accepts `status`, `assigneeUserId`, and `notes` together.

1. `OperatorRunEvidenceCard` loads canonical finding detail through `useFindingDetailQuery`.
2. The editor derives its initial values from that detail. Draft values are local to the expanded finding editor; server data is not copied into a global store.
3. **Save changes** constructs one strict `update_finding_triage` command containing the finding ID and changed fields only.
4. The normal Operator turn boundary records and executes the command using the session's existing Ask/Auto policy.
5. `useOperatorSessionStream` observes the durable action ledger. A successful triage action invalidates the current organization's Findings query root once.
6. The detail query refetches canonical triage state. The editor synchronizes to that result and closes after the saved values are visible.

The durable action ledger is per Operator session. Finding queries and member queries remain organization-scoped.

## Feedback and Failure Behavior

Feedback is derived from the latest matching durable action rather than optimistic success state:

- unfinished: show **Updating triage…** and lock the editor;
- succeeded: show **Triage updated.** while canonical data refetches;
- failed: show the action error and retain the user's draft for correction or retry;
- rejected: show that the update was not approved and retain the draft.

The feedback formatter must work for status-only, assignee-only, notes-only, and combined updates. It must not require a status field.

If organization members cannot be loaded, status and notes remain usable and the assignee control shows its existing unavailable/empty behavior. The full finding link remains available as a fallback.

## Reuse and Boundaries

- Reuse `AssigneePicker`; do not introduce a second member selector.
- Reuse `VALID_TRANSITIONS`; do not duplicate the finding state machine.
- Reuse the existing Operator command and action feedback path; do not call the Findings mutation directly from the Operator card.
- Keep draft state inside the inline editor. Canonical detail remains owned by TanStack Query.

## Verification

Focused frontend verification must demonstrate:

1. The editor initializes from canonical status, assignee, and notes.
2. Invalid status transitions are not offered.
3. One save emits one `update_finding_triage` command containing only changed fields.
4. Save is disabled when unchanged or while an update is unfinished.
5. Failure and rejection preserve the draft; success displays durable feedback and canonical refreshed values.
6. A successful durable action invalidates the organization-scoped Findings cache only once.

Run focused tests, frontend type checking, focused lint/format checks, and one real local browser flow that changes at least two fields together and confirms the saved canonical result.

## Out of Scope

- Bulk triage across multiple findings
- Ticket creation or notification routing
- Severity overrides
- New approval modes or backend endpoints
- Changes to the full Findings page triage controls
