import { afterEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { OperatorActionView, OperatorMessageView, OperatorTurnView } from '@sentris/shared';
import {
  createContext,
  useContext,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';

import { queryKeys } from '@/lib/queryKeys';
import { createTestQueryClient, renderWithProviders } from '@/test/render-with-providers';

interface TestSelectContextValue {
  value: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
}

const TestSelectContext = createContext<TestSelectContextValue>({ value: '' });

function formatSelectValue(value: string): string {
  return value
    .split('_')
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(' ');
}

mock.module('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    disabled,
    children,
  }: {
    value: string;
    onValueChange?: (value: string) => void;
    disabled?: boolean;
    children: ReactNode;
  }) => (
    <TestSelectContext.Provider value={{ value, onValueChange, disabled }}>
      {children}
    </TestSelectContext.Provider>
  ),
  SelectContent: ({ children, ...props }: HTMLAttributes<HTMLDivElement>) => (
    <div {...props}>{children}</div>
  ),
  SelectItem: ({
    value,
    children,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & { value: string; children: ReactNode }) => {
    const select = useContext(TestSelectContext);
    return (
      <button
        {...props}
        type="button"
        role="option"
        aria-selected={select.value === value}
        disabled={select.disabled}
        onClick={() => select.onValueChange?.(value)}
      >
        {children}
      </button>
    );
  },
  SelectTrigger: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => {
    const select = useContext(TestSelectContext);
    return (
      <button {...props} type="button" role="combobox" disabled={select.disabled}>
        {children}
      </button>
    );
  },
  SelectValue: () => <>{formatSelectValue(useContext(TestSelectContext).value)}</>,
}));

mock.module('@/features/findings/AssigneePicker', () => ({
  AssigneePicker: ({
    value,
    onChange,
    disabled,
  }: {
    value: string | null;
    onChange: (userId: string | null) => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      role="combobox"
      aria-label="Select assignee"
      disabled={disabled}
      onClick={() => onChange('user-1')}
    >
      {value === 'user-1' ? 'Application Security' : 'Unassigned'}
    </button>
  ),
}));

import { OperatorTimeline } from '../OperatorTimeline';

afterEach(cleanup);

const messages: OperatorMessageView[] = [
  {
    id: 'message-1',
    sessionId: 'session-1',
    turnId: 'turn-1',
    sequence: 1,
    role: 'user',
    content: 'Cancel the current run',
    createdAt: '2026-08-02T10:00:00.000Z',
  },
  {
    id: 'message-2',
    sessionId: 'session-1',
    turnId: 'turn-1',
    sequence: 2,
    role: 'assistant',
    content: 'I found the active run.',
    createdAt: '2026-08-02T10:00:01.000Z',
  },
];

const pendingAction: OperatorActionView = {
  id: 'action-1',
  sessionId: 'session-1',
  turnId: 'turn-1',
  toolCallId: 'tool-1',
  commandName: 'cancel_run',
  effect: 'consequential',
  approvalMode: 'ask',
  approvalRequired: true,
  status: 'pending_approval',
  version: 4,
  arguments: { runId: 'sentris-run-1' },
  result: null,
  error: null,
  runId: 'sentris-run-1',
  createdAt: '2026-08-02T10:00:00.500Z',
  decidedAt: null,
  completedAt: null,
};

describe('OperatorTimeline', () => {
  it('renders durable messages, approval controls, and a linked run', () => {
    const onDecision = mock(() => {});

    renderWithProviders(
      <OperatorTimeline
        messages={messages}
        actions={[pendingAction]}
        isActive
        onDecision={onDecision}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getByText('Cancel the current run')).toBeInTheDocument();
    expect(screen.getByText('I found the active run.')).toBeInTheDocument();
    expect(screen.getByText('Needs approval')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /workflow run/i })).toHaveAttribute(
      'href',
      '/runs/sentris-run-1',
    );
    expect(screen.getByLabelText('1 recorded action')).toBeInTheDocument();
    expect(screen.queryByText('Operator is working')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onDecision).toHaveBeenCalledWith(pendingAction, 'approved');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDecision).toHaveBeenCalledWith(pendingAction, 'rejected');
  });

  it('renders a durable Operator question and returns the selected answer', () => {
    const onDecision = mock(() => {});
    const questionAction: OperatorActionView = {
      ...pendingAction,
      id: 'question-action',
      commandName: 'request_user_input',
      effect: 'execute',
      runId: null,
      arguments: {
        question: 'Which package should I inspect?',
        description: 'Choose one package or provide another.',
        options: ['axios', 'lodash'],
        allowFreeform: true,
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={messages}
        actions={[questionAction]}
        isActive
        onDecision={onDecision}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getByText('Which package should I inspect?')).toBeInTheDocument();
    expect(screen.getByText('Needs input')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'lodash' }));
    expect(onDecision).toHaveBeenCalledWith(questionAction, 'approved', {
      response: 'lodash',
      selectedOption: 'lodash',
    });
  });

  it('leaves one timeline marker when a pending question is elevated above the composer', () => {
    const questionAction: OperatorActionView = {
      ...pendingAction,
      id: 'elevated-question-action',
      commandName: 'request_user_input',
      effect: 'execute',
      runId: null,
      arguments: {
        question: 'Which package should I inspect?',
        options: ['axios', 'lodash'],
        allowFreeform: true,
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={messages}
        actions={[questionAction]}
        isActive
        elevatedDecisionActionId={questionAction.id}
        onDecision={mock(() => {})}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(
      screen.getByText('Answer in the pinned question below to continue.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'lodash' })).not.toBeInTheDocument();
  });

  it('groups consecutive actions and collapses completed activity from older turns', () => {
    const oldAction: OperatorActionView = {
      ...pendingAction,
      id: 'old-action',
      turnId: 'turn-old',
      commandName: 'list_runs',
      effect: 'read',
      status: 'succeeded',
      approvalRequired: false,
      runId: null,
      result: [],
      createdAt: '2026-08-02T09:00:01.000Z',
      completedAt: '2026-08-02T09:00:02.000Z',
    };
    const latestActions: OperatorActionView[] = [
      {
        ...oldAction,
        id: 'latest-action-1',
        turnId: 'turn-latest',
        commandName: 'list_workflows',
        createdAt: '2026-08-02T10:00:01.000Z',
      },
      {
        ...oldAction,
        id: 'latest-action-2',
        turnId: 'turn-latest',
        commandName: 'list_runs',
        createdAt: '2026-08-02T10:00:02.000Z',
      },
    ];
    const turns: OperatorTurnView[] = [
      {
        id: 'turn-old',
        sessionId: 'session-1',
        status: 'completed',
        temporalWorkflowId: null,
        temporalRunId: null,
        context: null,
        error: null,
        createdAt: '2026-08-02T09:00:00.000Z',
        startedAt: '2026-08-02T09:00:00.000Z',
        completedAt: '2026-08-02T09:00:03.000Z',
      },
      {
        id: 'turn-latest',
        sessionId: 'session-1',
        status: 'completed',
        temporalWorkflowId: null,
        temporalRunId: null,
        context: null,
        error: null,
        createdAt: '2026-08-02T10:00:00.000Z',
        startedAt: '2026-08-02T10:00:00.000Z',
        completedAt: '2026-08-02T10:00:03.000Z',
      },
    ];

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[oldAction, ...latestActions]}
        turns={turns}
        isActive={false}
        onDecision={mock(() => {})}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    const olderActivity = screen.getByText('Show activity').closest('details');
    expect(olderActivity).not.toHaveAttribute('open');
    expect(screen.getByLabelText('2 recorded actions')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Show activity'));
    expect(olderActivity).toHaveAttribute('open');
  });

  it('presents a completed plan and its execution as one pipeline', () => {
    const planId = '11111111-1111-4111-8111-111111111111';
    const workflowId = '22222222-2222-4222-8222-222222222222';
    const versionId = '33333333-3333-4333-8333-333333333333';
    const runId = 'sentris-run-plan';
    const planSteps = [
      {
        id: 'draft',
        label: 'Prepare workflow draft',
        commandName: 'propose_workflow_from_template' as const,
        arguments: {
          templateId: '44444444-4444-4444-8444-444444444444',
          runtimeInputDefaults: { liveUrls: ['https://example.com'] },
        },
        effect: 'execute' as const,
      },
      {
        id: 'save',
        label: 'Save workflow version',
        commandName: 'apply_workflow_draft' as const,
        arguments: {},
        bindings: [
          {
            sourceStepId: 'draft',
            sourcePointer: '/draftId' as const,
            targetPointer: '/draftId' as const,
          },
        ],
        effect: 'consequential' as const,
      },
      {
        id: 'run',
        label: 'Run saved workflow',
        commandName: 'run_workflow' as const,
        arguments: { inputs: { liveUrls: ['https://example.com'] } },
        bindings: [
          {
            sourceStepId: 'save',
            sourcePointer: '/workflowId' as const,
            targetPointer: '/workflowId' as const,
          },
          {
            sourceStepId: 'save',
            sourcePointer: '/versionId' as const,
            targetPointer: '/versionId' as const,
          },
        ],
        effect: 'execute' as const,
      },
    ];
    const planAction: OperatorActionView = {
      ...pendingAction,
      id: planId,
      turnId: 'turn-proposal',
      commandName: 'propose_operator_plan',
      effect: 'execute',
      approvalRequired: false,
      status: 'succeeded',
      result: {
        kind: 'operator-plan',
        planId,
        title: 'Create and run website scan',
        summary: 'Prepare, save, and run one workflow.',
        steps: planSteps,
      },
      runId: null,
      completedAt: '2026-08-02T10:00:01.500Z',
    };
    const executionActions: OperatorActionView[] = [
      {
        ...pendingAction,
        id: 'draft-action',
        turnId: 'turn-execute',
        toolCallId: `operator:plan:${planId}:draft`,
        commandName: 'propose_workflow_from_template',
        effect: 'execute',
        approvalRequired: false,
        status: 'succeeded',
        result: { kind: 'workflow-draft', draftId: 'draft-id' },
        runId: null,
        createdAt: '2026-08-02T10:00:04.000Z',
        completedAt: '2026-08-02T10:00:04.500Z',
      },
      {
        ...pendingAction,
        id: 'save-action',
        turnId: 'turn-execute',
        toolCallId: `operator:plan:${planId}:save`,
        commandName: 'apply_workflow_draft',
        effect: 'consequential',
        approvalRequired: true,
        status: 'succeeded',
        result: { workflowId, versionId },
        runId: null,
        createdAt: '2026-08-02T10:00:05.000Z',
        completedAt: '2026-08-02T10:00:05.500Z',
      },
      {
        ...pendingAction,
        id: 'run-action',
        turnId: 'turn-execute',
        toolCallId: `operator:plan:${planId}:run`,
        commandName: 'run_workflow',
        effect: 'execute',
        approvalRequired: false,
        status: 'succeeded',
        arguments: {
          workflowId,
          versionId,
          inputs: { liveUrls: ['https://example.com'] },
        },
        result: { runId },
        runId,
        createdAt: '2026-08-02T10:00:06.000Z',
        completedAt: '2026-08-02T10:00:06.500Z',
      },
    ];
    const followUpAction: OperatorActionView = {
      ...pendingAction,
      id: 'follow-up-action',
      turnId: 'turn-follow-up',
      toolCallId: 'follow-up:get-run',
      commandName: 'get_run',
      effect: 'read',
      approvalRequired: false,
      status: 'succeeded',
      arguments: { runId },
      result: {
        run: { id: runId, workflowId, status: 'COMPLETED' },
        status: { status: 'COMPLETED' },
        terminal: true,
        diagnostics: {
          trace: { availability: 'available', totalEvents: 10, failedEventCount: 1 },
          findings: { availability: 'available', total: 0, items: [] },
          artifacts: { availability: 'available', total: 0, items: [] },
        },
      },
      runId: null,
      createdAt: '2026-08-02T10:00:08.000Z',
      completedAt: '2026-08-02T10:00:08.500Z',
    };
    const planMessages: OperatorMessageView[] = [
      {
        id: 'plan-request',
        sessionId: 'session-1',
        turnId: 'turn-proposal',
        sequence: 1,
        role: 'user',
        content: 'Create and run a website scan workflow',
        createdAt: '2026-08-02T10:00:00.000Z',
      },
      {
        id: 'plan-ready',
        sessionId: 'session-1',
        turnId: 'turn-proposal',
        sequence: 2,
        role: 'assistant',
        content: 'Plan ready for review. Select Run plan or Revise.',
        createdAt: '2026-08-02T10:00:02.000Z',
      },
      {
        id: 'execute-control-message',
        sessionId: 'session-1',
        turnId: 'turn-execute',
        sequence: 1,
        role: 'user',
        content: `Run Operator plan ${planId}: Create and run website scan`,
        createdAt: '2026-08-02T10:00:03.000Z',
      },
      {
        id: 'plan-result',
        sessionId: 'session-1',
        turnId: 'turn-execute',
        sequence: 2,
        role: 'assistant',
        content: 'Created the workflow and completed its first run.',
        createdAt: '2026-08-02T10:00:07.000Z',
      },
      {
        id: 'follow-up-control-message',
        sessionId: 'session-1',
        turnId: 'turn-follow-up',
        sequence: 1,
        role: 'user',
        content: `Automatic follow-up for workflow run ${runId}: inspect the terminal outcome.`,
        createdAt: '2026-08-02T10:00:08.000Z',
      },
      {
        id: 'follow-up-result',
        sessionId: 'session-1',
        turnId: 'turn-follow-up',
        sequence: 2,
        role: 'assistant',
        content: 'The workflow completed with one trace failure and no findings.',
        createdAt: '2026-08-02T10:00:09.000Z',
      },
    ];
    const turns: OperatorTurnView[] = [
      {
        id: 'turn-proposal',
        sessionId: 'session-1',
        status: 'completed',
        temporalWorkflowId: null,
        temporalRunId: null,
        context: null,
        journey: null,
        error: null,
        createdAt: '2026-08-02T10:00:00.000Z',
        startedAt: '2026-08-02T10:00:00.000Z',
        completedAt: '2026-08-02T10:00:02.000Z',
      },
      {
        id: 'turn-execute',
        sessionId: 'session-1',
        status: 'completed',
        temporalWorkflowId: null,
        temporalRunId: null,
        context: null,
        journey: { kind: 'execute_plan', planActionId: planId },
        error: null,
        createdAt: '2026-08-02T10:00:03.000Z',
        startedAt: '2026-08-02T10:00:03.000Z',
        completedAt: '2026-08-02T10:00:07.000Z',
      },
      {
        id: 'turn-follow-up',
        sessionId: 'session-1',
        status: 'completed',
        temporalWorkflowId: null,
        temporalRunId: null,
        context: { path: `/runs/${runId}`, runId },
        journey: { kind: 'run_follow_up', runId },
        error: null,
        createdAt: '2026-08-02T10:00:08.000Z',
        startedAt: '2026-08-02T10:00:08.000Z',
        completedAt: '2026-08-02T10:00:09.000Z',
      },
    ];

    const { container } = renderWithProviders(
      <OperatorTimeline
        messages={planMessages}
        actions={[planAction, ...executionActions, followUpAction]}
        turns={turns}
        isActive={false}
        onDecision={mock(() => {})}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(container.querySelectorAll('[data-operator-turn-group]')).toHaveLength(1);
    expect(
      screen.queryByText('Plan ready for review. Select Run plan or Revise.'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^Run Operator plan /)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Automatic follow-up for workflow run /)).not.toBeInTheDocument();
    expect(screen.getByText('Create and run website scan')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Create and run website scan Completed/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /workflow run/i })).toHaveAttribute(
      'href',
      `/runs/${runId}`,
    );
    expect(screen.getAllByRole('link', { name: /workflow run/i })).toHaveLength(1);
    expect(
      screen.getByText('Created the workflow and completed its first run.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The workflow completed with one trace failure and no findings.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Recorded run results' })).toBeInTheDocument();
  });

  it('opens configure-and-run without repeating a structured saved workflow list', () => {
    const onRunSavedWorkflow = mock(() => {});
    const workflowId = '22222222-2222-4222-8222-222222222222';
    const listAction: OperatorActionView = {
      ...pendingAction,
      id: 'list-workflows-action',
      commandName: 'list_workflows',
      effect: 'read',
      status: 'succeeded',
      approvalRequired: false,
      runId: null,
      arguments: { limit: 25 },
      result: [
        {
          id: workflowId,
          name: 'npm package investigation',
          description: 'Investigate one npm package',
          organizationId: 'organization-1',
          lastRun: null,
          latestRunStatus: null,
          runCount: 3,
          nodeCount: 8,
          createdAt: '2026-08-01T10:00:00.000Z',
          updatedAt: '2026-08-02T10:00:00.000Z',
          tags: ['npm'],
        },
      ],
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[
          {
            id: 'workflow-list-summary',
            sessionId: 'session-1',
            turnId: 'turn-1',
            sequence: 2,
            role: 'assistant',
            content:
              'Here are your existing workflows:\n\n- **npm package investigation** — Investigate one npm package',
            createdAt: '2026-08-02T10:00:01.000Z',
          },
        ]}
        actions={[listAction]}
        isActive={false}
        onDecision={mock(() => {})}
        onRunSavedWorkflow={onRunSavedWorkflow}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.queryByRole('link', { name: 'npm package investigation' })).toBeNull();
    expect(screen.queryByText('Result')).not.toBeInTheDocument();
    expect(screen.queryByText('Input')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show details for list_workflows' }));
    expect(screen.getByRole('link', { name: 'npm package investigation' })).toHaveAttribute(
      'href',
      `/workflows/${workflowId}`,
    );
    expect(screen.getByText('Input')).toBeInTheDocument();
    expect(screen.getByText(/"limit": 25/)).toBeInTheDocument();
    expect(
      screen.getByText('1 saved workflow is shown above. Choose Configure & run to continue.'),
    ).toBeInTheDocument();
    const summary = screen.getByText('Show Operator summary');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(
      screen.getByRole('button', { name: 'Configure and run npm package investigation' }),
    );
    expect(onRunSavedWorkflow).toHaveBeenCalledWith({
      workflowId,
      name: 'npm package investigation',
    });
  });

  it('preserves the inspected immutable workflow version when configuring a run', () => {
    const onRunSavedWorkflow = mock(() => {});
    const workflowId = '22222222-2222-4222-8222-222222222222';
    const versionId = '33333333-3333-4333-8333-333333333333';
    const inspectionAction: OperatorActionView = {
      ...pendingAction,
      id: 'inspect-workflow-action',
      commandName: 'get_workflow',
      effect: 'read',
      status: 'succeeded',
      approvalRequired: false,
      runId: null,
      arguments: { workflowId, version: 4 },
      result: {
        id: workflowId,
        name: 'npm package investigation',
        description: 'Investigate one npm package',
        versionId,
        version: 4,
        runtimeInputs: [
          {
            id: 'packageSpec',
            label: 'npm package and optional version',
            type: 'text',
            required: true,
            hasDefaultValue: false,
          },
        ],
        nodeCount: 8,
        edgeCount: 7,
        editableGraph: null,
        credentialPlaceholder: '__SENTRIS_PRESERVE_CREDENTIAL__',
        nodes: [{ id: 'entry', type: 'core.workflow.entrypoint', label: 'Start' }],
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[inspectionAction]}
        isActive={false}
        onDecision={mock(() => {})}
        onRunSavedWorkflow={onRunSavedWorkflow}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.queryByText('Version 4 · 8 nodes · 1 input')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show details for get_workflow' }));
    expect(screen.getByText('Version 4 · 8 nodes · 1 input')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Configure and run npm package investigation' }),
    );
    expect(onRunSavedWorkflow).toHaveBeenCalledWith({
      workflowId,
      name: 'npm package investigation',
      versionId,
      version: 4,
    });
  });

  it('disables the proposal save action after a succeeded apply for the same draft', () => {
    const draftId = '11111111-1111-4111-8111-111111111111';
    const proposalAction: OperatorActionView = {
      ...pendingAction,
      id: 'proposal-action',
      commandName: 'propose_workflow_draft',
      status: 'succeeded',
      approvalRequired: false,
      result: {
        kind: 'workflow-draft',
        draftId,
        mode: 'create',
        workflowId: null,
        baseVersionId: null,
        name: 'Operator workflow',
        digest: 'Create a workflow',
        validation: { valid: true, errors: [] },
        diff: {
          metadataChanged: ['name'],
          addedNodeIds: ['entry'],
          removedNodeIds: [],
          changedNodeIds: [],
          addedEdgeIds: [],
          removedEdgeIds: [],
          changedEdgeIds: [],
        },
      },
    };
    const applyAction: OperatorActionView = {
      ...pendingAction,
      id: 'apply-action',
      commandName: 'apply_workflow_draft',
      status: 'succeeded',
      approvalRequired: false,
      result: {
        kind: 'workflow-applied',
        draftId,
        workflowId: '22222222-2222-4222-8222-222222222222',
        versionId: '33333333-3333-4333-8333-333333333333',
        version: 1,
        created: true,
        name: 'Operator workflow',
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[proposalAction, applyAction]}
        isActive={false}
        onDecision={mock(() => {})}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /save version/i })).not.toBeInTheDocument();
  });

  it('renders a compact edit proposal through the existing draft review card', () => {
    const draftId = '11111111-1111-4111-8111-111111111111';
    const proposalAction: OperatorActionView = {
      ...pendingAction,
      id: 'edit-proposal-action',
      commandName: 'propose_workflow_edits',
      status: 'succeeded',
      approvalRequired: false,
      arguments: {
        workflowId: '22222222-2222-4222-8222-222222222222',
        baseVersionId: '33333333-3333-4333-8333-333333333333',
        operations: [
          {
            operation: 'patch_node',
            nodeId: 'agent',
            setParameters: { modelId: 'gemini-2.5-pro' },
          },
        ],
      },
      result: {
        kind: 'workflow-draft',
        draftId,
        mode: 'update',
        workflowId: '22222222-2222-4222-8222-222222222222',
        baseVersionId: '33333333-3333-4333-8333-333333333333',
        name: 'Operator workflow',
        digest: 'edit-digest',
        validation: { valid: true, errors: [] },
        diff: {
          metadataChanged: [],
          addedNodeIds: [],
          removedNodeIds: [],
          changedNodeIds: ['agent'],
          addedEdgeIds: [],
          removedEdgeIds: [],
          changedEdgeIds: [],
        },
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[proposalAction]}
        isActive={false}
        onDecision={mock(() => {})}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getByText('propose_workflow_edits')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save version/i })).toBeEnabled();
  });

  it('routes an invalid draft through the durable revision handoff', () => {
    const draftId = '11111111-1111-4111-8111-111111111111';
    const proposalAction: OperatorActionView = {
      ...pendingAction,
      id: 'invalid-proposal-action',
      commandName: 'propose_workflow_draft',
      status: 'succeeded',
      approvalRequired: false,
      result: {
        kind: 'workflow-draft',
        draftId,
        mode: 'create',
        workflowId: null,
        baseVersionId: null,
        name: 'Invalid workflow',
        digest: 'invalid-digest',
        validation: { valid: false, errors: ['entry.output cannot connect to scanner.input'] },
        diff: {
          metadataChanged: ['name'],
          addedNodeIds: ['entry', 'scanner'],
          removedNodeIds: [],
          changedNodeIds: [],
          addedEdgeIds: ['entry-scanner'],
          removedEdgeIds: [],
          changedEdgeIds: [],
        },
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[proposalAction]}
        isActive={false}
        onDecision={mock(() => {})}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getByRole('link', { name: /revise with operator/i })).toHaveAttribute(
      'href',
      `/operator/session-1?reviseDraftId=${draftId}`,
    );
  });

  it('starts the saved improved version with the original run inputs only after a click', () => {
    const onRunCommand = mock(() => undefined);
    const sourceRunId = 'sentris-run-source';
    const workflowId = '22222222-2222-4222-8222-222222222222';
    const versionId = '33333333-3333-4333-8333-333333333333';
    const applyAction: OperatorActionView = {
      ...pendingAction,
      id: 'apply-improvement-action',
      commandName: 'apply_workflow_draft',
      status: 'succeeded',
      approvalRequired: false,
      result: {
        kind: 'workflow-applied',
        draftId: '11111111-1111-4111-8111-111111111111',
        workflowId,
        versionId,
        version: 2,
        created: false,
        name: 'Improved workflow',
        sourceRunId,
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[applyAction]}
        isActive={false}
        onDecision={mock(() => {})}
        onRunCommand={onRunCommand}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(onRunCommand).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /run improved version/i }));
    expect(onRunCommand).toHaveBeenCalledWith({
      message: `Run improved workflow version ${versionId} using inputs from run ${sourceRunId}`,
      directCommand: {
        commandName: 'run_workflow',
        arguments: { workflowId, versionId, sourceRunId, inputs: {} },
      },
    });
  });

  it('renders a structured run comparison and offers revision of the candidate', () => {
    const onRunCommand = mock(() => undefined);
    const comparisonAction: OperatorActionView = {
      ...pendingAction,
      id: 'compare-action',
      commandName: 'compare_runs',
      effect: 'read',
      status: 'succeeded',
      approvalRequired: false,
      runId: null,
      arguments: {
        sourceRunId: 'sentris-run-source',
        candidateRunId: 'sentris-run-candidate',
      },
      result: {
        kind: 'run-comparison',
        assessment: 'improved',
        comparable: true,
        source: {
          runId: 'sentris-run-source',
          workflowId: '22222222-2222-4222-8222-222222222222',
          workflowVersionId: '33333333-3333-4333-8333-333333333333',
          status: 'FAILED',
          durationMs: 10_000,
          trace: { availability: 'available', failedEventCount: 2 },
          findings: { availability: 'available', total: 1 },
        },
        candidate: {
          runId: 'sentris-run-candidate',
          workflowId: '22222222-2222-4222-8222-222222222222',
          workflowVersionId: '44444444-4444-4444-8444-444444444444',
          status: 'COMPLETED',
          durationMs: 8_000,
          trace: { availability: 'available', failedEventCount: 0 },
          findings: { availability: 'available', total: 2 },
        },
        changes: {
          statusChanged: true,
          failedEventCountDelta: -2,
          findingTotalDelta: 1,
          durationDeltaMs: -2_000,
        },
        successCriteria: {
          benchmarkVersionId: '44444444-4444-4444-8444-444444444444',
          criteria: [
            {
              criterion: {
                id: 'report',
                title: 'Produces an investigation report',
                kind: 'output_assertion',
                nodeRef: 'agent',
                path: '/report',
                operator: 'not_empty',
              },
              source: { outcome: 'failed', message: 'The declared output was empty' },
              candidate: {
                outcome: 'passed',
                message: 'The declared output was not empty',
              },
              assessment: 'improved',
            },
          ],
        },
        caveats: ['Finding and duration changes are observations, not proof of workflow quality.'],
      },
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[comparisonAction]}
        isActive={false}
        onDecision={mock(() => {})}
        onRunCommand={onRunCommand}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getAllByText('Improved')).toHaveLength(2);
    expect(screen.getByText('Failure events')).toBeInTheDocument();
    expect(screen.getByText('-2')).toBeInTheDocument();
    expect(screen.getByText('Declared success criteria')).toBeInTheDocument();
    expect(screen.getByText('Produces an investigation report')).toBeInTheDocument();
    expect(screen.getByText('Source failed → Candidate passed')).toBeInTheDocument();
    expect(screen.queryByText(/"kind": "run-comparison"/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Keep candidate' }));
    expect(onRunCommand).toHaveBeenCalledWith({
      message:
        'Keep candidate workflow version 44444444-4444-4444-8444-444444444444 from run sentris-run-candidate',
      directCommand: {
        commandName: 'promote_workflow_version',
        arguments: {
          workflowId: '22222222-2222-4222-8222-222222222222',
          versionId: '44444444-4444-4444-8444-444444444444',
          baseVersionId: '33333333-3333-4333-8333-333333333333',
          candidateRunId: 'sentris-run-candidate',
        },
      },
    });
    onRunCommand.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Revise again' }));
    expect(onRunCommand).toHaveBeenCalledWith({
      message:
        'Try another evidence-based improvement from candidate run sentris-run-candidate, then rerun and compare it.',
      journey: { kind: 'improve_run', sourceRunId: 'sentris-run-candidate' },
    });
  });

  it('edits recorded finding triage through one durable action', async () => {
    const onRunCommand = mock(() => Promise.resolve<boolean | undefined>(undefined));
    const runId = 'sentris-run-evidence';
    const findingId = 'fo_v1_operator-evidence';
    const queryClient = createTestQueryClient();
    const findingDetail = {
      id: findingId,
      timestamp: '2026-08-02T10:00:01.000Z',
      severity: 'high',
      name: 'Exposed package token',
      asset_key: 'lodash@4.17.20',
      workflow_name: 'NPM Dependency CVE Hunt',
      run_id: runId,
      component_id: 'osv.query',
      node_ref: 'query-osv',
      raw: {
        description: 'A vulnerable package version is installed.',
        evidence: { advisory: 'GHSA-example', installedVersion: '4.17.20' },
        remediation: 'Upgrade lodash to 4.18.0 or later.',
      },
      availability: 'available',
      triage: {
        status: 'new',
        assigneeUserId: null,
        severityOverride: null,
        notes: 'Needs owner review.',
        updatedAt: '2026-08-02T10:00:01.000Z',
      },
    } as const;
    queryClient.setQueryData(queryKeys.findings.detail(findingId), findingDetail);
    queryClient.setQueryData(queryKeys.orgMembers.all(), {
      members: [
        {
          userId: 'user-1',
          displayName: 'Application Security',
          email: 'appsec@example.com',
          role: 'MEMBER',
          avatarUrl: null,
        },
      ],
    });
    const inspectionAction: OperatorActionView = {
      ...pendingAction,
      id: 'inspection-action',
      commandName: 'get_run',
      effect: 'read',
      status: 'succeeded',
      approvalRequired: false,
      runId: null,
      arguments: { runId },
      result: {
        run: {
          id: runId,
          workflowId: '22222222-2222-4222-8222-222222222222',
          status: 'COMPLETED',
        },
        status: { status: 'COMPLETED' },
        terminal: true,
        diagnostics: {
          trace: { availability: 'available', totalEvents: 12, failedEventCount: 1 },
          findings: {
            availability: 'available',
            total: 5,
            severityCounts: [
              { severity: 'critical', count: 0 },
              { severity: 'high', count: 2 },
              { severity: 'medium', count: 3 },
              { severity: 'low', count: 0 },
              { severity: 'info', count: 0 },
              { severity: 'none', count: 0 },
            ],
            items: [
              { id: findingId, name: 'Exposed package token', severity: 'high' },
              {
                id: 'fo_v1_operator-evidence-2',
                name: 'Code injection',
                severity: 'high',
              },
              {
                id: 'fo_v1_operator-evidence-3',
                name: 'Prototype pollution',
                severity: 'medium',
              },
              { id: 'fo_v1_operator-evidence-4', name: 'ReDoS', severity: 'medium' },
              {
                id: 'fo_v1_operator-evidence-5',
                name: 'Unsafe property path',
                severity: 'medium',
              },
            ],
          },
          artifacts: {
            availability: 'available',
            total: 1,
            items: [
              {
                id: '77777777-7777-4777-8777-777777777777',
                runId,
                workflowId: '22222222-2222-4222-8222-222222222222',
                workflowVersionId: '33333333-3333-4333-8333-333333333333',
                componentRef: 'report',
                fileId: '88888888-8888-4888-8888-888888888888',
                name: 'report.json',
                mimeType: 'application/json',
                size: 512,
                destinations: ['run'],
                createdAt: '2026-08-02T10:01:00.000Z',
              },
            ],
          },
        },
      },
    };
    const summaryMessage: OperatorMessageView = {
      id: 'summary-message',
      sessionId: 'session-1',
      turnId: inspectionAction.turnId,
      sequence: 3,
      role: 'assistant',
      content: 'The run completed with one finding and one artifact.',
      createdAt: '2026-08-02T10:00:02.000Z',
    };
    const timeline = (actions: OperatorActionView[], active = false) => (
      <OperatorTimeline
        messages={[summaryMessage]}
        actions={actions}
        isActive={active}
        runCommandDisabled={active}
        onDecision={mock(() => {})}
        onRunCommand={onRunCommand}
      />
    );

    const { rerender } = renderWithProviders(timeline([inspectionAction]), {
      initialEntries: ['/operator/session-1'],
      queryClient,
    });

    expect(screen.getByRole('region', { name: 'Recorded run results' })).toBeInTheDocument();
    expect(screen.queryByText('Run details')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 3 of 5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter by Critical: 0 findings' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Filter by High: 2 findings' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Filter by Medium: 3 findings' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter by Low: 0 findings' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Filter by Info: 0 findings' })).toBeDisabled();
    expect(screen.queryByText('Very Low')).not.toBeInTheDocument();
    expect(screen.getByText('Exposed package token')).toBeInTheDocument();
    expect(screen.queryByText('ReDoS')).not.toBeInTheDocument();
    expect(screen.getByText('report.json')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view all/i })).toHaveAttribute(
      'href',
      `/findings?runId=${runId}`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show details for Exposed package token' }));
    expect(screen.getByText('lodash@4.17.20')).toBeInTheDocument();
    expect(screen.getByText('A vulnerable package version is installed.')).toBeInTheDocument();
    expect(screen.getByText(/GHSA-example/)).toBeInTheDocument();
    expect(screen.getByText('Upgrade lodash to 4.18.0 or later.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open finding' })).toHaveAttribute(
      'href',
      `/findings?findingId=${encodeURIComponent(findingId)}`,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Ask Operator about Exposed package token' }),
    );
    expect(onRunCommand).toHaveBeenCalledWith({
      message: `Inspect finding ${findingId}`,
      directCommand: {
        commandName: 'get_finding',
        arguments: { findingId },
      },
    });
    onRunCommand.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Edit triage' }));
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('New');
    expect(screen.getByRole('combobox', { name: 'Select assignee' })).toHaveTextContent(
      'Unassigned',
    );
    expect(screen.getByLabelText('Notes')).toHaveValue('Needs owner review.');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    expect(screen.getByRole('option', { name: 'Triaged' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Verified' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Triaged' }));
    onRunCommand.mockImplementationOnce(() => Promise.reject(new Error('Turn creation failed')));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save changes' })).not.toBeDisabled(),
    );
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Triaged');
    expect(screen.getByLabelText('Notes')).toHaveValue('Needs owner review.');

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onRunCommand).toHaveBeenCalledWith({
      message: `Update triage for finding ${findingId}`,
      directCommand: {
        commandName: 'update_finding_triage',
        arguments: {
          findingId,
          status: 'triaged',
        },
      },
    });

    const triageAction: OperatorActionView = {
      ...pendingAction,
      id: 'triage-action',
      turnId: 'triage-turn',
      commandName: 'update_finding_triage',
      effect: 'execute',
      approvalRequired: false,
      status: 'executing',
      arguments: {
        findingId,
        status: 'triaged',
      },
      error: null,
    };
    rerender(timeline([inspectionAction, triageAction], true));
    expect(screen.getByText('Updating triage…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    rerender(
      timeline([
        inspectionAction,
        { ...triageAction, status: 'rejected', error: 'Triage was rejected' },
      ]),
    );
    expect(screen.getByText('Triage update was not approved.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save changes' })).not.toBeDisabled();

    onRunCommand.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onRunCommand).toHaveBeenCalledWith({
      message: `Update triage for finding ${findingId}`,
      directCommand: {
        commandName: 'update_finding_triage',
        arguments: {
          findingId,
          status: 'triaged',
        },
      },
    });

    const retryAction: OperatorActionView = {
      ...triageAction,
      id: 'triage-retry-action',
    };
    expect(retryAction.id).not.toBe(triageAction.id);
    rerender(timeline([inspectionAction, retryAction], true));
    expect(screen.getByText('Updating triage…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    rerender(timeline([inspectionAction, { ...retryAction, status: 'succeeded' }]));
    expect(screen.getByText('Triage updated.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Select assignee' })).toBeDisabled();
    expect(screen.getByLabelText('Notes')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    queryClient.setQueryData(queryKeys.findings.detail(findingId), {
      ...findingDetail,
      triage: {
        ...findingDetail.triage,
        status: 'triaged',
      },
    });
    rerender(timeline([inspectionAction, { ...retryAction, status: 'succeeded' }]));
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.getByText('triaged')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit triage' }));
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Triaged');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    fireEvent.click(screen.getByRole('option', { name: 'In Progress' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Select assignee' }));
    fireEvent.change(screen.getByLabelText('Notes'), {
      target: { value: 'Owned by application security.' },
    });
    onRunCommand.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onRunCommand).toHaveBeenCalledWith({
      message: `Update triage for finding ${findingId}`,
      directCommand: {
        commandName: 'update_finding_triage',
        arguments: {
          findingId,
          status: 'in_progress',
          assigneeUserId: 'user-1',
          notes: 'Owned by application security.',
        },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Show 2 more findings' }));
    expect(screen.getByText('ReDoS')).toBeInTheDocument();
    expect(screen.getByText('Unsafe property path')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show fewer findings' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Filter by Medium: 3 findings' }));
    expect(screen.getByText('Showing 3 of 3 Medium')).toBeInTheDocument();
    expect(screen.queryByText('Exposed package token')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view all/i })).toHaveAttribute(
      'href',
      `/findings?runId=${runId}&severity=medium`,
    );
  });

  it('collapses recovered input-change argument failures behind the reviewed proposal', () => {
    const onRunCommand = mock(() => undefined);
    const sourceRunId = 'sentris-run-source';
    const workflowId = '22222222-2222-4222-8222-222222222222';
    const versionId = '33333333-3333-4333-8333-333333333333';
    const inputChanges = {
      set: [{ inputId: 'target', value: 'new.example.com' }],
      unset: [],
    };
    const actions: OperatorActionView[] = [
      {
        ...pendingAction,
        id: 'get-run-action',
        commandName: 'get_run',
        effect: 'read',
        approvalRequired: false,
        status: 'succeeded',
        result: { run: { id: sourceRunId, workflowId, status: 'COMPLETED' } },
        error: null,
        runId: null,
      },
      {
        ...pendingAction,
        id: 'recovered-input-change-number',
        commandName: 'propose_run_input_changes',
        effect: 'execute',
        approvalRequired: false,
        status: 'failed',
        result: null,
        error: 'Invalid arguments for propose_run_input_changes: expected object, received number',
        runId: null,
      },
      {
        ...pendingAction,
        id: 'recovered-input-change-enum',
        commandName: 'propose_run_input_changes',
        effect: 'execute',
        approvalRequired: false,
        status: 'failed',
        result: null,
        error: 'Invalid arguments for propose_run_input_changes: invalid enum value for operation',
        runId: null,
      },
      {
        ...pendingAction,
        id: 'reviewed-input-change',
        commandName: 'propose_run_input_changes',
        effect: 'execute',
        approvalRequired: false,
        status: 'succeeded',
        result: {
          kind: 'run-input-proposal',
          sourceRunId,
          workflowId,
          versionId,
          sourceScopePreserved: true,
          changes: [
            {
              operation: 'set',
              inputId: 'target',
              label: 'Target',
              type: 'text',
              before: 'old.example.com',
              after: 'new.example.com',
            },
          ],
          inputChanges,
        },
        error: null,
        runId: null,
      },
    ];

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={actions}
        isActive={false}
        onDecision={mock(() => {})}
        onRunCommand={onRunCommand}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getByText('Reviewed input changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run with changes' })).toBeInTheDocument();
    expect(screen.getByText('2 recovered attempts')).toBeInTheDocument();
    expect(screen.queryByText(/expected object, received number/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('2 recovered attempts'));
    expect(screen.getByText(/expected object, received number/i)).toBeInTheDocument();
    expect(screen.getByText(/invalid enum value/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Run with changes' }));
    expect(onRunCommand).toHaveBeenCalledWith({
      message: `Run workflow version ${versionId} with the reviewed input changes from source run ${sourceRunId}`,
      directCommand: {
        commandName: 'run_workflow',
        arguments: {
          workflowId,
          versionId,
          inputs: {},
          sourceRunId,
          inputChanges,
        },
      },
    });
  });

  it('keeps unrecovered input-change argument failures visible', () => {
    const unrecoveredFailure: OperatorActionView = {
      ...pendingAction,
      id: 'unrecovered-input-change',
      commandName: 'propose_run_input_changes',
      effect: 'execute',
      approvalRequired: false,
      status: 'failed',
      result: null,
      error: 'Invalid arguments for propose_run_input_changes: expected object, received number',
      runId: null,
    };

    renderWithProviders(
      <OperatorTimeline
        messages={[]}
        actions={[unrecoveredFailure]}
        isActive={false}
        onDecision={mock(() => {})}
      />,
      { initialEntries: ['/operator/session-1'] },
    );

    expect(screen.getByText(/expected object, received number/i)).toBeInTheDocument();
    expect(screen.queryByText(/recovered attempt/i)).not.toBeInTheDocument();
  });
});
