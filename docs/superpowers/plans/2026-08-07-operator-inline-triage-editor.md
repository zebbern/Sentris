# Operator Inline Triage Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user update one recorded run finding's valid next status, organization assignee, and notes through one durable Operator action without leaving the chat.

**Architecture:** Keep canonical finding data in the existing TanStack Query detail cache and draft form data inside a focused inline editor component. Submit changed fields through the existing `update_finding_triage` command, derive progress and errors from the per-session durable action ledger, and refetch the organization-scoped Findings cache after success.

**Tech Stack:** React 19, TypeScript, TanStack Query, Radix UI, Zod shared schemas, Bun test, Testing Library

## Global Constraints

- Do not add a backend endpoint, database change, shared command, or direct Findings mutation path.
- Submit status, assignee, and notes together as one `update_finding_triage` action containing changed fields only.
- Use `VALID_TRANSITIONS` as the only status-transition source and `AssigneePicker` as the only member selector.
- Keep draft state local to the expanded finding editor and canonical server state in TanStack Query.
- Preserve the existing Operator Ask/Auto policy and durable per-session action ledger.
- Keep bulk triage, ticket creation, notifications, severity overrides, and full Findings-page changes out of scope.

---

### Task 1: Organization-scoped durable triage refresh

**Files:**

- Modify: `frontend/src/lib/queryKeys.ts`
- Modify: `frontend/src/hooks/queries/useFindingsQueries.ts`
- Modify: `frontend/src/hooks/queries/useOperatorQueries.ts`
- Test: `frontend/src/hooks/queries/__tests__/useOperatorStreams.test.tsx`

**Interfaces:**

- Produces: `queryKeys.findings.root(): readonly ['findings', string]`
- Consumes: successful `OperatorActionView` records whose `commandName` is `update_finding_triage`
- Produces: one Findings-root invalidation per successful action ID for the mounted Operator session

- [ ] **Step 1: Preserve the focused failing stream assertion**

Add a session-stream snapshot containing this action and assert exactly one root invalidation even when the same snapshot is emitted twice:

```ts
const triageAction: OperatorActionView = {
  id: '33333333-3333-4333-8333-333333333333',
  sessionId: session.id,
  turnId: '44444444-4444-4444-8444-444444444444',
  toolCallId: 'triage-tool-1',
  commandName: 'update_finding_triage',
  effect: 'execute',
  approvalMode: 'auto',
  approvalRequired: false,
  status: 'succeeded',
  version: 1,
  arguments: { findingId: 'finding-1', status: 'triaged' },
  result: {},
  error: null,
  runId: null,
  createdAt: '2026-08-07T10:00:00.000Z',
  decidedAt: null,
  completedAt: '2026-08-07T10:00:01.000Z',
};

expect(invalidateQueries).toHaveBeenCalledWith({
  queryKey: queryKeys.findings.root(),
});
expect(invalidateQueries).toHaveBeenCalledTimes(1);
```

- [ ] **Step 2: Run the stream test and confirm RED against the pre-change baseline**

Run: `bun --cwd=frontend test src/hooks/queries/__tests__/useOperatorStreams.test.tsx`

Expected: failure because the Operator session stream does not invalidate Findings after a successful durable triage action.

- [ ] **Step 3: Add the canonical Findings root and session-owned action tracking**

Add the root factory:

```ts
root: () => ['findings', getOrgScope()] as const,
```

In `useOperatorSessionStream`, keep a ref containing `{ sessionId, actionIds: Set<string> }`. When `query.data.actions` changes, validate new successful `update_finding_triage` arguments with `OperatorUpdateFindingTriageInputSchema`, remember each action ID, and call:

```ts
void queryClient.invalidateQueries({ queryKey: queryKeys.findings.root() });
```

Use `queryKeys.findings.root()` for existing Findings mutation cancellation, lookup, fallback, and invalidation calls so all cache operations remain organization-scoped.

- [ ] **Step 4: Run the stream test and confirm GREEN**

Run: `bun --cwd=frontend test src/hooks/queries/__tests__/useOperatorStreams.test.tsx`

Expected: all stream tests pass without React `act(...)` warnings.

- [ ] **Step 5: Commit the cache boundary**

```powershell
git add -- frontend/src/lib/queryKeys.ts frontend/src/hooks/queries/useFindingsQueries.ts frontend/src/hooks/queries/useOperatorQueries.ts frontend/src/hooks/queries/__tests__/useOperatorStreams.test.tsx
git commit -s -m "fix(operator): refresh findings after durable triage"
```

### Task 2: Compact one-action triage editor

**Files:**

- Create: `frontend/src/features/operator/OperatorFindingTriageEditor.tsx`
- Modify: `frontend/src/features/operator/OperatorRunEvidenceCard.tsx`
- Modify: `frontend/src/features/operator/OperatorTimeline.tsx`
- Test: `frontend/src/features/operator/__tests__/OperatorTimeline.test.tsx`

**Interfaces:**

- Consumes: `FindingDetailResponse`, the latest matching `OperatorActionView | null`, `disabled: boolean`, and `onCommand(request: OperatorRunCommandRequest): void`
- Produces: one `OperatorRunCommandRequest` whose `directCommand.commandName` is `update_finding_triage`
- Produces: `OperatorFindingTriageFeedback` for status-only, assignee-only, notes-only, and combined action arguments

- [x] **Step 1: Replace the quick-action test with a failing editor journey**

Seed `queryKeys.orgMembers.all()` with one member, expand a canonical `new` finding, open **Edit triage**, and assert the editor initializes to `new`, unassigned, and the existing notes. Assert `verified` is not offered from `new`. Change status to `triaged`, select the member, edit notes, and click **Save changes**.

Assert one command:

```ts
expect(onRunCommand).toHaveBeenCalledWith({
  message: `Update triage for finding ${findingId}`,
  directCommand: {
    commandName: 'update_finding_triage',
    arguments: {
      findingId,
      status: 'triaged',
      assigneeUserId: 'user-1',
      notes: 'Owned by application security.',
    },
  },
});
```

Also assert **Save changes** starts disabled when nothing differs.

- [x] **Step 2: Run the timeline test and confirm RED**

Run: `bun --cwd=frontend test src/features/operator/__tests__/OperatorTimeline.test.tsx`

Expected: failure because the card still exposes hard-coded quick actions and no combined editor.

- [x] **Step 3: Create the focused editor component**

Define:

```ts
interface OperatorFindingTriageEditorProps {
  finding: FindingDetailResponse;
  action: OperatorActionView | null;
  disabled: boolean;
  onCancel: () => void;
  onCommand: (request: OperatorRunCommandRequest) => void;
}
```

Initialize local `status`, `assigneeUserId`, and `notes` from `finding.triage`. Build status choices from the canonical current status plus `VALID_TRANSITIONS[currentStatus]`. Reuse `AssigneePicker`, the shared Select components, and `Textarea`.

Construct changed arguments only:

```ts
const argumentsToSave: OperatorCommandInputMap['update_finding_triage'] = { findingId: finding.id };
if (status !== currentStatus) argumentsToSave.status = status;
if (assigneeUserId !== currentAssignee) argumentsToSave.assigneeUserId = assigneeUserId;
if (notes !== currentNotes) argumentsToSave.notes = notes || null;
```

Because the shared input requires at least one update field, only call `onCommand` when `hasChanges` is true. Disable Save while unchanged, globally disabled, or the latest matching action is unfinished.

- [x] **Step 4: Integrate one consistent action area**

Pass the session action list from `OperatorTimeline` into `OperatorRunEvidenceCard`. In `FindingInlineDetails`, retain **Open finding**, replace **Accept risk** and **Mark fixed** with **Edit triage**, and render `OperatorFindingTriageEditor` while open.

Keep `findLatestFindingTriageAction(actions, finding.id)` as the sole matching rule. After a succeeded action, close the editor only when the refetched canonical `finding.triage` matches every field present in that action's validated arguments.

- [x] **Step 5: Generalize durable action feedback**

Render the following without assuming `status` exists:

```tsx
if (isUnfinishedAction(action.status)) return <p>Updating triage…</p>;
if (action.status === 'succeeded') return <p>Triage updated.</p>;
if (action.status === 'failed')
  return <p role="alert">Triage update failed: {action.error ?? 'Unknown error'}</p>;
if (action.status === 'rejected') return <p>Triage update was not approved.</p>;
```

Keep the editor mounted with its draft on failed or rejected actions. On success, update the mocked canonical detail cache, rerender, and assert the editor closes and the new status, assignee, and notes are visible.

- [x] **Step 6: Run the timeline test and confirm GREEN**

Run: `bun --cwd=frontend test src/features/operator/__tests__/OperatorTimeline.test.tsx`

Expected: all timeline tests pass, including unchanged-save, valid-transition, combined-command, durable failure, and canonical-success assertions.

- [x] **Step 7: Commit the complete editor slice**

```powershell
git add -- docs/superpowers/plans/2026-08-07-operator-inline-triage-editor.md frontend/src/features/operator/OperatorFindingTriageEditor.tsx frontend/src/features/operator/OperatorRunEvidenceCard.tsx frontend/src/features/operator/OperatorTimeline.tsx frontend/src/features/operator/__tests__/OperatorTimeline.test.tsx
git commit -s -m "feat(operator): add inline finding triage editor"
```

### Task 3: Integrated verification

**Files:**

- Verify only; no production files should change.

**Interfaces:**

- Consumes: the completed cache boundary and inline editor
- Produces: fresh automated and real-user evidence for the approved design

- [ ] **Step 1: Run focused tests**

```powershell
bun --cwd=frontend test src/features/operator/__tests__/OperatorTimeline.test.tsx src/hooks/queries/__tests__/useOperatorStreams.test.tsx
```

Expected: all focused tests pass without warnings.

- [ ] **Step 2: Run static verification**

```powershell
bun --cwd=frontend run typecheck
bun --cwd=frontend x eslint src/features/operator/OperatorFindingTriageEditor.tsx src/features/operator/OperatorRunEvidenceCard.tsx src/features/operator/OperatorTimeline.tsx src/features/operator/__tests__/OperatorTimeline.test.tsx src/hooks/queries/useOperatorQueries.ts src/hooks/queries/useFindingsQueries.ts src/hooks/queries/__tests__/useOperatorStreams.test.tsx src/lib/queryKeys.ts --cache --cache-location ../.cache/eslint/frontend/ --cache-strategy content
bun --cwd=frontend x prettier --check src/features/operator/OperatorFindingTriageEditor.tsx src/features/operator/OperatorRunEvidenceCard.tsx src/features/operator/OperatorTimeline.tsx src/features/operator/__tests__/OperatorTimeline.test.tsx src/hooks/queries/useOperatorQueries.ts src/hooks/queries/useFindingsQueries.ts src/hooks/queries/__tests__/useOperatorStreams.test.tsx src/lib/queryKeys.ts
```

Expected: TypeScript, ESLint, and Prettier pass.

- [ ] **Step 3: Verify the real local user journey**

Confirm the active instance with `bun run instance show`, reload its Operator page, expand a recorded finding, open **Edit triage**, change at least two of status, assignee, and notes, and save. Observe one durable action, **Updating triage…** while active when visible, **Triage updated.** on success, and the refetched canonical values in the same card. Check browser console warnings and errors.

- [ ] **Step 4: Inspect repository state**

Run: `git status --short && git log -3 --oneline`

Expected: the two intended commits are present; `Agent Pipeline Live v4.dc.html` and `design-qa.md` remain untracked and untouched.
