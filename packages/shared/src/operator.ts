import { z } from 'zod';

import { ArtifactMetadataSchema } from './artifacts.js';
import { ExecutionStatusSchema } from './execution.js';
import { LLM_PROVIDER_IDS } from './ai-model-catalog.js';
import { FindingTriageStatusSchema, UpdateFindingTriageSchema } from './finding-triage.js';
import { AgentCapabilityTraceSchema } from './mcp-capabilities.js';
import {
  FindingDataAvailabilitySchema,
  FindingObservationSeveritySchema,
} from './findings/findingObservation.js';
import type { JsonValue, McpOperationInvocationRequest } from './mcp-invocation.js';
import { WorkflowRuntimeInputDescriptorSchema } from './workflow-runtime-inputs.js';
import {
  WorkflowEdgeSchema,
  WorkflowGraphObjectSchema,
  WorkflowNodeSchema,
  WorkflowSuccessCriteriaSchema,
  WorkflowSuccessCriterionSchema,
  type WorkflowGraph,
} from './workflow-graph.js';

export const OPERATOR_APPROVAL_MODES = ['ask', 'auto'] as const;
export const OperatorApprovalModeSchema = z.enum(OPERATOR_APPROVAL_MODES);
export type OperatorApprovalMode = z.infer<typeof OperatorApprovalModeSchema>;

export const OPERATOR_COMMAND_EFFECTS = ['read', 'execute', 'consequential'] as const;
export const OperatorCommandEffectSchema = z.enum(OPERATOR_COMMAND_EFFECTS);
export type OperatorCommandEffect = z.infer<typeof OperatorCommandEffectSchema>;

export const OPERATOR_SESSION_STATUSES = ['active', 'archived'] as const;
export const OperatorSessionStatusSchema = z.enum(OPERATOR_SESSION_STATUSES);
export type OperatorSessionStatus = z.infer<typeof OperatorSessionStatusSchema>;

export const OPERATOR_TURN_STATUSES = [
  'queued',
  'running',
  'awaiting_approval',
  'completed',
  'failed',
  'cancelled',
] as const;
export const OperatorTurnStatusSchema = z.enum(OPERATOR_TURN_STATUSES);
export type OperatorTurnStatus = z.infer<typeof OperatorTurnStatusSchema>;

export const OPERATOR_MESSAGE_ROLES = ['user', 'assistant'] as const;
export const OperatorMessageRoleSchema = z.enum(OPERATOR_MESSAGE_ROLES);
export type OperatorMessageRole = z.infer<typeof OperatorMessageRoleSchema>;

export const OPERATOR_ACTION_STATUSES = [
  'proposed',
  'pending_approval',
  'approved',
  'rejected',
  'executing',
  'succeeded',
  'failed',
] as const;
export const OperatorActionStatusSchema = z.enum(OPERATOR_ACTION_STATUSES);
export type OperatorActionStatus = z.infer<typeof OperatorActionStatusSchema>;

export const OperatorModelConfigSchema = z
  .object({
    provider: z.enum(LLM_PROVIDER_IDS),
    modelId: z.string().trim().min(1).max(191),
    apiKeySecretId: z.string().uuid(),
    baseUrl: z.string().trim().url().max(2_048).optional().nullable(),
  })
  .strict();
export type OperatorModelConfig = z.infer<typeof OperatorModelConfigSchema>;

export const OperatorRouteContextSchema = z
  .object({
    path: z.string().trim().min(1).max(2_048),
    workflowId: z.string().uuid().optional(),
    runId: z.string().trim().min(1).max(191).optional(),
  })
  .strict();
export type OperatorRouteContext = z.infer<typeof OperatorRouteContextSchema>;

const WorkflowIdSchema = z.string().uuid();
const RunIdSchema = z.string().trim().min(1).max(191);
const FindingIdSchema = z.string().trim().min(1).max(512);
const MAX_OPERATOR_WORKFLOW_DRAFT_BYTES = 256 * 1024;
const MAX_OPERATOR_WORKFLOW_EDIT_BYTES = 128 * 1024;
const MAX_OPERATOR_WORKFLOW_DRAFT_NODES = 200;
const MAX_OPERATOR_WORKFLOW_DRAFT_EDGES = 1_000;
const MAX_OPERATOR_WORKFLOW_EDIT_OPERATIONS = 100;
const MAX_OPERATOR_TEMPLATE_RUNTIME_DEFAULTS = 25;

export const OperatorListWorkflowsInputSchema = z
  .object({
    search: z.string().trim().min(1).max(191).optional(),
    limit: z.number().int().min(1).max(100).default(25),
  })
  .strict();

export const OperatorGetWorkflowInputSchema = z
  .object({
    workflowId: WorkflowIdSchema,
    versionId: z.string().uuid().optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const OperatorWorkflowSummaryResultSchema = z
  .object({
    id: WorkflowIdSchema,
    name: z.string().trim().min(1),
    description: z.string().nullable(),
    organizationId: z.string().nullable(),
    lastRun: z.string().datetime().nullable(),
    latestRunStatus: ExecutionStatusSchema.nullable(),
    runCount: z.number().int().nonnegative(),
    nodeCount: z.number().int().nonnegative(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    tags: z.array(z.string()),
  })
  .strict();
export type OperatorWorkflowSummaryResult = z.infer<typeof OperatorWorkflowSummaryResultSchema>;

export const OperatorListWorkflowsResultSchema = z
  .array(OperatorWorkflowSummaryResultSchema)
  .max(100);
export type OperatorListWorkflowsResult = z.infer<typeof OperatorListWorkflowsResultSchema>;

export const OperatorListComponentsInputSchema = z
  .object({
    search: z.string().trim().min(1).max(191).optional(),
    category: z.string().trim().min(1).max(64).optional(),
    limit: z.number().int().min(1).max(100).default(50),
  })
  .strict();

export const OperatorListWorkflowTemplatesInputSchema = z
  .object({
    search: z.string().trim().min(1).max(191).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    tags: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
    requiredComponentIds: z.array(z.string().trim().min(1).max(191)).max(20).optional(),
    limit: z.number().int().min(1).max(20).default(10),
  })
  .strict();

export const OperatorWorkflowTemplateRequiredSecretSchema = z
  .object({
    name: z.string().trim().min(1).max(191),
    type: z.string().trim().min(1).max(100),
    description: z.string().max(1_000).optional(),
  })
  .strict();

export const OperatorWorkflowTemplateSummarySchema = z
  .object({
    id: WorkflowIdSchema,
    name: z.string().trim().min(1).max(255),
    description: z.string().max(8_000).nullable(),
    category: z.string().max(100).nullable(),
    tags: z.array(z.string().max(100)).max(50),
    isOfficial: z.boolean(),
    isVerified: z.boolean(),
    nodeCount: z.number().int().nonnegative(),
    edgeCount: z.number().int().nonnegative(),
    componentIds: z.array(z.string().trim().min(1).max(191)).max(100),
    runtimeInputs: z.array(WorkflowRuntimeInputDescriptorSchema).max(50),
    requiredSecrets: z.array(OperatorWorkflowTemplateRequiredSecretSchema).max(50),
  })
  .strict();

export const OperatorListWorkflowTemplatesResultSchema = z
  .array(OperatorWorkflowTemplateSummarySchema)
  .max(20);

export const OperatorProposeWorkflowFromTemplateInputSchema = z
  .object({
    templateId: WorkflowIdSchema,
    name: z.string().trim().min(1).max(191).optional(),
    description: z.string().max(8_000).optional(),
    summary: z.string().trim().min(1).max(2_000).optional(),
    runtimeInputDefaults: z.record(z.string().trim().min(1).max(191), z.json()).default({}),
  })
  .strict()
  .superRefine((value, context) => {
    if (Object.keys(value.runtimeInputDefaults).length > MAX_OPERATOR_TEMPLATE_RUNTIME_DEFAULTS) {
      context.addIssue({
        code: 'custom',
        message: `Template proposal supports at most ${MAX_OPERATOR_TEMPLATE_RUNTIME_DEFAULTS} runtime-input defaults`,
        path: ['runtimeInputDefaults'],
      });
    }
  });

export const OperatorGetComponentInputSchema = z
  .object({ componentId: z.string().trim().min(1).max(191) })
  .strict();

export const OperatorWorkflowGraphSchema = WorkflowGraphObjectSchema.extend({
  name: z.string().trim().min(1).max(191),
  description: z.string().max(8_000).optional(),
  nodes: z.array(WorkflowNodeSchema).min(1).max(MAX_OPERATOR_WORKFLOW_DRAFT_NODES),
  edges: z.array(WorkflowEdgeSchema).max(MAX_OPERATOR_WORKFLOW_DRAFT_EDGES),
}).superRefine((graph, context) => {
  const portInputs = new Set<string>();
  for (const edge of graph.edges) {
    const targetHandle = edge.targetHandle ?? edge.sourceHandle;
    if (!targetHandle || targetHandle === 'tools') continue;
    const key = `${edge.target}:${targetHandle}`;
    if (portInputs.has(key)) {
      context.addIssue({
        code: 'custom',
        message: 'Multiple edges cannot connect to the same non-tools input port',
        path: ['edges'],
      });
      break;
    }
    portInputs.add(key);
  }

  const serialized = JSON.stringify(graph);
  if (new TextEncoder().encode(serialized).byteLength > MAX_OPERATOR_WORKFLOW_DRAFT_BYTES) {
    context.addIssue({
      code: 'custom',
      message: `Workflow draft exceeds ${MAX_OPERATOR_WORKFLOW_DRAFT_BYTES} bytes`,
      path: [],
    });
  }
});

export const OperatorWorkflowInspectionResultSchema = z
  .object({
    id: WorkflowIdSchema,
    name: z.string().trim().min(1),
    description: z.string().nullable(),
    versionId: z.string().uuid(),
    version: z.number().int().positive(),
    runtimeInputs: z.array(WorkflowRuntimeInputDescriptorSchema),
    nodeCount: z.number().int().nonnegative(),
    edgeCount: z.number().int().nonnegative(),
    editableGraph: OperatorWorkflowGraphSchema.nullable(),
    credentialPlaceholder: z.string().trim().min(1),
    authoringUnavailable: z.string().trim().min(1).optional(),
    nodes: z
      .array(
        z
          .object({
            id: z.string().trim().min(1),
            type: z.string().trim().min(1),
            label: z.string().nullable(),
          })
          .strict(),
      )
      .max(50),
  })
  .strict();
export type OperatorWorkflowInspectionResult = z.infer<
  typeof OperatorWorkflowInspectionResultSchema
>;

const OperatorWorkflowEntityIdSchema = z.string().trim().min(1).max(191);

export const OPERATOR_WORKFLOW_EDIT_OPERATIONS = [
  'set_workflow_metadata',
  'set_success_criteria',
  'patch_node',
  'add_node',
  'replace_node',
  'remove_node',
  'add_edge',
  'replace_edge',
  'remove_edge',
] as const;

const OPERATOR_WORKFLOW_EDIT_FIELDS = {
  set_workflow_metadata: ['operation', 'name', 'description'],
  set_success_criteria: ['operation', 'successCriteria'],
  patch_node: [
    'operation',
    'nodeId',
    'label',
    'position',
    'setParameters',
    'removeParameterIds',
    'setInputOverrides',
    'removeInputOverrideIds',
  ],
  add_node: ['operation', 'node'],
  replace_node: ['operation', 'nodeId', 'node'],
  remove_node: ['operation', 'nodeId'],
  add_edge: ['operation', 'edge'],
  replace_edge: ['operation', 'edgeId', 'edge'],
  remove_edge: ['operation', 'edgeId'],
} as const satisfies Record<(typeof OPERATOR_WORKFLOW_EDIT_OPERATIONS)[number], readonly string[]>;

export const OperatorWorkflowEditOperationSchema = z
  .object({
    operation: z.enum(OPERATOR_WORKFLOW_EDIT_OPERATIONS),
    name: z.string().trim().min(1).max(191).optional(),
    description: z.string().max(8_000).nullable().optional(),
    successCriteria: WorkflowSuccessCriteriaSchema.optional(),
    nodeId: OperatorWorkflowEntityIdSchema.optional(),
    label: z.string().trim().min(1).max(191).optional(),
    position: z.object({ x: z.number(), y: z.number() }).strict().optional(),
    setParameters: z.record(z.string().trim().min(1).max(191), z.unknown()).optional(),
    removeParameterIds: z.array(OperatorWorkflowEntityIdSchema).max(100).optional(),
    setInputOverrides: z.record(z.string().trim().min(1).max(191), z.unknown()).optional(),
    removeInputOverrideIds: z.array(OperatorWorkflowEntityIdSchema).max(100).optional(),
    node: WorkflowNodeSchema.optional(),
    edgeId: OperatorWorkflowEntityIdSchema.optional(),
    edge: WorkflowEdgeSchema.optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const requireField = (field: keyof typeof value): void => {
      if (value[field] === undefined) {
        context.addIssue({
          code: 'custom',
          message: `${value.operation} requires ${field}`,
          path: [field],
        });
      }
    };

    switch (value.operation) {
      case 'set_workflow_metadata':
        if (value.name === undefined && value.description === undefined) {
          context.addIssue({
            code: 'custom',
            message: 'set_workflow_metadata requires name or description',
          });
        }
        break;
      case 'set_success_criteria':
        requireField('successCriteria');
        break;
      case 'patch_node':
        requireField('nodeId');
        if (
          value.label === undefined &&
          value.position === undefined &&
          value.setParameters === undefined &&
          value.removeParameterIds === undefined &&
          value.setInputOverrides === undefined &&
          value.removeInputOverrideIds === undefined
        ) {
          context.addIssue({
            code: 'custom',
            message: 'patch_node requires at least one node change',
          });
        }
        for (const [setValues, removedIds, path] of [
          [value.setParameters, value.removeParameterIds, 'removeParameterIds'],
          [value.setInputOverrides, value.removeInputOverrideIds, 'removeInputOverrideIds'],
        ] as const) {
          if (!setValues || !removedIds) continue;
          const duplicate = removedIds.find((id) => Object.hasOwn(setValues, id));
          if (duplicate) {
            context.addIssue({
              code: 'custom',
              message: `${duplicate} cannot be set and removed in the same node patch`,
              path: [path],
            });
          }
        }
        break;
      case 'add_node':
        requireField('node');
        break;
      case 'replace_node':
        requireField('nodeId');
        requireField('node');
        if (value.node && value.nodeId && value.node.id !== value.nodeId) {
          context.addIssue({
            code: 'custom',
            message: 'replacement node id must match nodeId',
            path: ['node', 'id'],
          });
        }
        break;
      case 'remove_node':
        requireField('nodeId');
        break;
      case 'add_edge':
        requireField('edge');
        break;
      case 'replace_edge':
        requireField('edgeId');
        requireField('edge');
        if (value.edge && value.edgeId && value.edge.id !== value.edgeId) {
          context.addIssue({
            code: 'custom',
            message: 'replacement edge id must match edgeId',
            path: ['edge', 'id'],
          });
        }
        break;
      case 'remove_edge':
        requireField('edgeId');
        break;
      default: {
        const unsupported: never = value.operation;
        throw new Error(`Unsupported workflow edit operation: ${String(unsupported)}`);
      }
    }

    const allowedFields = new Set<string>(OPERATOR_WORKFLOW_EDIT_FIELDS[value.operation]);
    for (const field of Object.keys(value)) {
      if (!allowedFields.has(field)) {
        context.addIssue({
          code: 'custom',
          message: `${field} is not valid for ${value.operation}`,
          path: [field],
        });
      }
    }
  });
export type OperatorWorkflowEditOperation = z.infer<typeof OperatorWorkflowEditOperationSchema>;

export const OperatorProposeWorkflowEditsInputSchema = z
  .object({
    workflowId: WorkflowIdSchema,
    baseVersionId: z.string().uuid(),
    sourceRunId: RunIdSchema.optional(),
    summary: z.string().trim().min(1).max(2_000).optional(),
    operations: z
      .array(OperatorWorkflowEditOperationSchema)
      .min(1)
      .max(MAX_OPERATOR_WORKFLOW_EDIT_OPERATIONS),
  })
  .strict()
  .superRefine((value, context) => {
    const serialized = JSON.stringify(value);
    if (new TextEncoder().encode(serialized).byteLength > MAX_OPERATOR_WORKFLOW_EDIT_BYTES) {
      context.addIssue({
        code: 'custom',
        message: `Workflow edits exceed ${MAX_OPERATOR_WORKFLOW_EDIT_BYTES} bytes`,
        path: ['operations'],
      });
    }
  });

export const OperatorGetWorkflowDraftInputSchema = z
  .object({ draftId: z.string().uuid() })
  .strict();

export const OperatorReviseWorkflowDraftInputSchema = z
  .object({
    draftId: z.string().uuid(),
    summary: z.string().trim().min(1).max(2_000).optional(),
    operations: z
      .array(OperatorWorkflowEditOperationSchema)
      .min(1)
      .max(MAX_OPERATOR_WORKFLOW_EDIT_OPERATIONS),
  })
  .strict()
  .superRefine((value, context) => {
    const serialized = JSON.stringify(value);
    if (new TextEncoder().encode(serialized).byteLength > MAX_OPERATOR_WORKFLOW_EDIT_BYTES) {
      context.addIssue({
        code: 'custom',
        message: `Workflow draft revision exceeds ${MAX_OPERATOR_WORKFLOW_EDIT_BYTES} bytes`,
        path: ['operations'],
      });
    }
  });

export const OperatorProposeWorkflowDraftInputSchema = z
  .object({
    workflowId: WorkflowIdSchema.optional(),
    baseVersionId: z.string().uuid().optional(),
    sourceRunId: RunIdSchema.optional(),
    summary: z.string().trim().min(1).max(2_000).optional(),
    graph: OperatorWorkflowGraphSchema,
  })
  .strict()
  .superRefine((value, context) => {
    if (Boolean(value.workflowId) !== Boolean(value.baseVersionId)) {
      context.addIssue({
        code: 'custom',
        message: 'workflowId and baseVersionId must either both be provided or both be omitted',
        path: value.workflowId ? ['baseVersionId'] : ['workflowId'],
      });
    }
    if (value.sourceRunId && (!value.workflowId || !value.baseVersionId)) {
      context.addIssue({
        code: 'custom',
        message: 'sourceRunId is only valid for an update draft',
        path: ['sourceRunId'],
      });
    }
  });

export const OperatorApplyWorkflowDraftInputSchema = z
  .object({ draftId: z.string().uuid() })
  .strict();

export const OperatorWorkflowDraftValidationSchema = z
  .object({
    valid: z.boolean(),
    errors: z.array(z.string().max(2_000)).max(50),
  })
  .strict();

export const OperatorWorkflowGraphDiffSchema = z
  .object({
    metadataChanged: z.array(z.enum(['name', 'description'])),
    successCriteriaChanged: z.boolean().default(false),
    addedNodeIds: z.array(z.string()),
    removedNodeIds: z.array(z.string()),
    changedNodeIds: z.array(z.string()),
    addedEdgeIds: z.array(z.string()),
    removedEdgeIds: z.array(z.string()),
    changedEdgeIds: z.array(z.string()),
  })
  .strict();

export const OperatorWorkflowDraftResultSchema = z
  .object({
    kind: z.literal('workflow-draft'),
    draftId: z.string().uuid(),
    parentDraftId: z.string().uuid().optional(),
    mode: z.enum(['create', 'update']),
    workflowId: WorkflowIdSchema.nullable(),
    baseVersionId: z.string().uuid().nullable(),
    sourceRunId: RunIdSchema.optional(),
    name: z.string(),
    digest: z.string().min(1),
    validation: OperatorWorkflowDraftValidationSchema,
    diff: OperatorWorkflowGraphDiffSchema,
    templateSnapshot: z
      .object({
        templateId: WorkflowIdSchema,
        templateName: z.string().trim().min(1).max(255),
        graph: OperatorWorkflowGraphSchema,
      })
      .strict()
      .optional(),
  })
  .strict();
export type OperatorWorkflowDraftResult = z.infer<typeof OperatorWorkflowDraftResultSchema>;

export const OperatorWorkflowApplyResultSchema = z
  .object({
    kind: z.literal('workflow-applied'),
    draftId: z.string().uuid(),
    workflowId: WorkflowIdSchema,
    versionId: z.string().uuid(),
    version: z.number().int().positive(),
    created: z.boolean(),
    staged: z.boolean().default(false),
    name: z.string(),
    sourceRunId: RunIdSchema.optional(),
  })
  .strict();
export type OperatorWorkflowApplyResult = z.infer<typeof OperatorWorkflowApplyResultSchema>;

export const OperatorPromoteWorkflowVersionInputSchema = z
  .object({
    workflowId: WorkflowIdSchema,
    versionId: z.string().uuid(),
    baseVersionId: z.string().uuid(),
    candidateRunId: RunIdSchema,
  })
  .strict();

export const OperatorWorkflowPromotionResultSchema = z
  .object({
    kind: z.literal('workflow-version-promoted'),
    workflowId: WorkflowIdSchema,
    versionId: z.string().uuid(),
    version: z.number().int().positive(),
    name: z.string(),
    candidateRunId: RunIdSchema,
    alreadyCurrent: z.boolean(),
  })
  .strict();
export type OperatorWorkflowPromotionResult = z.infer<typeof OperatorWorkflowPromotionResultSchema>;

export const OperatorWorkflowDraftDetailSchema = OperatorWorkflowDraftResultSchema.extend({
  proposalActionId: z.string().uuid(),
  sessionId: z.string().uuid(),
  proposedGraph: OperatorWorkflowGraphSchema,
  baseGraph: OperatorWorkflowGraphSchema.nullable(),
});
export type OperatorWorkflowDraftDetail = Omit<
  z.infer<typeof OperatorWorkflowDraftDetailSchema>,
  'proposedGraph' | 'baseGraph'
> & {
  proposedGraph: WorkflowGraph;
  baseGraph: WorkflowGraph | null;
};

export const OperatorListRunsInputSchema = z
  .object({
    workflowId: WorkflowIdSchema.optional(),
    status: ExecutionStatusSchema.optional(),
    limit: z.number().int().min(1).max(100).default(25),
  })
  .strict();

export const OperatorGetRunInputSchema = z
  .object({
    runId: RunIdSchema,
    includeAgentIo: z.boolean().optional(),
  })
  .strict();

export const OperatorRunAgentOperationSchema = z
  .object({
    agentRunId: z.string().min(1),
    nodeRef: z.string().min(1),
    toolCallId: z.string().min(1),
    toolName: z.string().min(1),
    capability: AgentCapabilityTraceSchema.optional(),
    status: z.enum(['running', 'completed', 'failed']),
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime().optional(),
    durationMs: z.number().int().nonnegative().optional(),
    inputSummary: z.unknown().optional(),
    outputSummary: z.unknown().optional(),
    errorSummary: z.unknown().optional(),
    input: z.unknown().optional(),
    output: z.unknown().optional(),
    error: z.unknown().optional(),
  })
  .strict();
export type OperatorRunAgentOperation = z.infer<typeof OperatorRunAgentOperationSchema>;

export const OperatorRunAgentSummarySchema = z
  .object({
    agentRunId: z.string().min(1),
    nodeRef: z.string().min(1),
    status: z.enum(['running', 'completed', 'failed']),
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime().optional(),
  })
  .strict();

export const OperatorRunAgentActivityEvidenceSchema = z
  .object({
    availability: z.enum(['available', 'unavailable']),
    capturedOperationCount: z.number().int().nonnegative(),
    truncated: z.boolean(),
    agentRuns: z.array(OperatorRunAgentSummarySchema),
    operations: z.array(OperatorRunAgentOperationSchema),
    error: z.string().optional(),
  })
  .strict();
export type OperatorRunAgentActivityEvidence = z.infer<
  typeof OperatorRunAgentActivityEvidenceSchema
>;

export const OperatorRunFindingSummarySchema = z
  .object({
    id: FindingIdSchema,
    timestamp: z.string().optional(),
    severity: z.string().optional(),
    name: z.string().optional(),
    asset_key: z.string().optional(),
    workflow_name: z.string().optional(),
    workflow_id: z.string().optional(),
    run_id: z.string().optional(),
    component_id: z.string().optional(),
    node_ref: z.string().optional(),
  })
  .passthrough();
export type OperatorRunFindingSummary = z.infer<typeof OperatorRunFindingSummarySchema>;

const OperatorRunTraceEvidenceSchema = z
  .object({
    availability: z.enum(['available', 'unavailable']),
    totalEvents: z.number().int().nonnegative().optional(),
    failedEventCount: z.number().int().nonnegative().optional(),
  })
  .passthrough();

const OperatorRunFindingEvidenceSchema = z
  .object({
    availability: FindingDataAvailabilitySchema,
    total: z.number().int().nonnegative().nullable(),
    severityCounts: z
      .array(
        z
          .object({
            severity: FindingObservationSeveritySchema,
            count: z.number().int().nonnegative(),
          })
          .strict(),
      )
      .optional(),
    items: z.array(z.unknown()),
  })
  .passthrough();

const OperatorRunArtifactEvidenceSchema = z
  .object({
    availability: z.enum(['available', 'unavailable']),
    total: z.number().int().nonnegative().nullable(),
    items: z.array(ArtifactMetadataSchema),
  })
  .passthrough();

export const OperatorRunInspectionResultSchema = z
  .object({
    run: z
      .object({
        id: RunIdSchema,
        workflowId: WorkflowIdSchema,
        workflowVersionId: z.string().uuid().nullable().optional(),
        workflowName: z.string().optional(),
        status: ExecutionStatusSchema.optional(),
      })
      .passthrough(),
    status: z.object({ status: ExecutionStatusSchema }).passthrough(),
    terminal: z.boolean(),
    result: z.unknown().optional(),
    agentActivity: OperatorRunAgentActivityEvidenceSchema.optional(),
    links: z
      .object({
        workflow: z.string().startsWith('/workflows/'),
        run: z.string().startsWith('/workflows/'),
        mcpLibrary: z.literal('/mcp-library').optional(),
      })
      .strict()
      .optional(),
    diagnostics: z
      .object({
        trace: OperatorRunTraceEvidenceSchema,
        findings: OperatorRunFindingEvidenceSchema,
        artifacts: OperatorRunArtifactEvidenceSchema.optional(),
      })
      .strict()
      .optional(),
    invocation: z.unknown().optional(),
  })
  .passthrough();
export type OperatorRunInspectionResult = z.infer<typeof OperatorRunInspectionResultSchema>;

export const OPERATOR_RUN_INPUT_CHANGE_OPERATIONS = ['set', 'unset'] as const;
export const OperatorRunInputSetSchema = z
  .object({
    inputId: z.string().trim().min(1).max(191),
    value: z
      .unknown()
      .refine((value) => value !== undefined, { message: 'Runtime input set value is required' }),
  })
  .strict();

export const OperatorRunInputChangesSchema = z
  .object({
    set: z.array(OperatorRunInputSetSchema).max(20),
    unset: z.array(z.string().trim().min(1).max(191)).max(20),
  })
  .strict()
  .superRefine((inputChanges, context) => {
    const total = inputChanges.set.length + inputChanges.unset.length;
    if (total < 1 || total > 20) {
      context.addIssue({
        code: 'custom',
        path: [],
        message: 'Runtime input changes must contain between 1 and 20 operations',
      });
    }

    const seen = new Set<string>();
    for (const [index, change] of inputChanges.set.entries()) {
      if (seen.has(change.inputId)) {
        context.addIssue({
          code: 'custom',
          path: ['set', index, 'inputId'],
          message: `Duplicate runtime input change for "${change.inputId}"`,
        });
      }
      seen.add(change.inputId);
    }
    for (const [index, inputId] of inputChanges.unset.entries()) {
      if (seen.has(inputId)) {
        context.addIssue({
          code: 'custom',
          path: ['unset', index],
          message: `Duplicate runtime input change for "${inputId}"`,
        });
      }
      seen.add(inputId);
    }
  });
export type OperatorRunInputChanges = z.infer<typeof OperatorRunInputChangesSchema>;

export const OperatorProposeRunInputChangesInputSchema = z
  .object({
    sourceRunId: RunIdSchema,
    inputChanges: OperatorRunInputChangesSchema,
  })
  .strict();

export const OperatorRunInputChangeDiffSchema = z
  .object({
    operation: z.enum(OPERATOR_RUN_INPUT_CHANGE_OPERATIONS),
    inputId: z.string().trim().min(1).max(191),
    label: z.string().trim().min(1).max(191),
    type: z.enum(['file', 'text', 'number', 'boolean', 'json', 'array']),
    before: z.unknown().optional(),
    after: z.unknown().optional(),
  })
  .strict();
export type OperatorRunInputChangeDiff = Omit<
  z.infer<typeof OperatorRunInputChangeDiffSchema>,
  'before' | 'after'
> & {
  before?: JsonValue;
  after?: JsonValue;
};

export const OperatorRunInputProposalResultSchema = z
  .object({
    kind: z.literal('run-input-proposal'),
    sourceRunId: RunIdSchema,
    workflowId: WorkflowIdSchema,
    versionId: z.string().uuid(),
    sourceScopePreserved: z.literal(true),
    changes: z.array(OperatorRunInputChangeDiffSchema).min(1).max(20),
    inputChanges: OperatorRunInputChangesSchema,
  })
  .strict();
export type OperatorRunInputProposalResult = z.infer<typeof OperatorRunInputProposalResultSchema>;

export const OperatorCompareRunsInputSchema = z
  .object({
    sourceRunId: RunIdSchema,
    candidateRunId: RunIdSchema,
  })
  .strict()
  .refine((value) => value.sourceRunId !== value.candidateRunId, {
    message: 'sourceRunId and candidateRunId must identify different runs',
    path: ['candidateRunId'],
  });

export const OPERATOR_RUN_COMPARISON_ASSESSMENTS = [
  'improved',
  'regressed',
  'unchanged',
  'inconclusive',
] as const;
export const OperatorRunComparisonAssessmentSchema = z.enum(OPERATOR_RUN_COMPARISON_ASSESSMENTS);
export type OperatorRunComparisonAssessment = z.infer<typeof OperatorRunComparisonAssessmentSchema>;

export const OperatorRunComparisonEvidenceSchema = z
  .object({
    runId: RunIdSchema,
    workflowId: WorkflowIdSchema,
    workflowVersionId: z.string().uuid().nullable(),
    status: ExecutionStatusSchema,
    durationMs: z.number().nonnegative(),
    trace: z
      .object({
        availability: z.enum(['available', 'unavailable']),
        failedEventCount: z.number().int().nonnegative().nullable(),
      })
      .strict(),
    findings: z
      .object({
        availability: FindingDataAvailabilitySchema,
        total: z.number().int().nonnegative().nullable(),
      })
      .strict(),
  })
  .strict();
export type OperatorRunComparisonEvidence = z.infer<typeof OperatorRunComparisonEvidenceSchema>;

export const OPERATOR_SUCCESS_CRITERION_OUTCOMES = ['passed', 'failed', 'inconclusive'] as const;
export const OperatorSuccessCriterionOutcomeSchema = z.enum(OPERATOR_SUCCESS_CRITERION_OUTCOMES);
export type OperatorSuccessCriterionOutcome = z.infer<typeof OperatorSuccessCriterionOutcomeSchema>;

export const OperatorSuccessCriterionEvaluationSchema = z
  .object({
    outcome: OperatorSuccessCriterionOutcomeSchema,
    message: z.string().trim().min(1).max(500),
    actual: z.string().max(700).optional(),
  })
  .strict();
export type OperatorSuccessCriterionEvaluation = z.infer<
  typeof OperatorSuccessCriterionEvaluationSchema
>;

export const OperatorSuccessCriterionComparisonSchema = z
  .object({
    criterion: WorkflowSuccessCriterionSchema,
    source: OperatorSuccessCriterionEvaluationSchema,
    candidate: OperatorSuccessCriterionEvaluationSchema,
    assessment: OperatorRunComparisonAssessmentSchema,
  })
  .strict();
export type OperatorSuccessCriterionComparison = z.infer<
  typeof OperatorSuccessCriterionComparisonSchema
>;

export const OperatorRunSuccessCriteriaComparisonSchema = z
  .object({
    benchmarkVersionId: z.string().uuid(),
    criteria: z.array(OperatorSuccessCriterionComparisonSchema).max(20),
  })
  .strict();
export type OperatorRunSuccessCriteriaComparison = z.infer<
  typeof OperatorRunSuccessCriteriaComparisonSchema
>;

export const OperatorRunComparisonResultSchema = z
  .object({
    kind: z.literal('run-comparison'),
    assessment: OperatorRunComparisonAssessmentSchema,
    comparable: z.boolean(),
    source: OperatorRunComparisonEvidenceSchema,
    candidate: OperatorRunComparisonEvidenceSchema,
    changes: z
      .object({
        statusChanged: z.boolean(),
        failedEventCountDelta: z.number().int().nullable(),
        findingTotalDelta: z.number().int().nullable(),
        durationDeltaMs: z.number(),
      })
      .strict(),
    successCriteria: OperatorRunSuccessCriteriaComparisonSchema.nullable().optional(),
    caveats: z.array(z.string().trim().min(1).max(500)).max(10),
  })
  .strict();
export type OperatorRunComparisonResult = z.infer<typeof OperatorRunComparisonResultSchema>;

export const OperatorRunWorkflowInputSchema = z
  .object({
    workflowId: WorkflowIdSchema,
    versionId: z.string().uuid(),
    inputs: z.record(z.string(), z.unknown()).default({}),
    scopeId: z.string().uuid().optional(),
    sourceRunId: RunIdSchema.optional(),
    inputChanges: OperatorRunInputChangesSchema.optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (!value.sourceRunId) {
      if (value.inputChanges) {
        context.addIssue({
          code: 'custom',
          message: 'inputChanges requires sourceRunId',
          path: ['inputChanges'],
        });
      }
      return;
    }
    if (Object.keys(value.inputs).length > 0) {
      context.addIssue({
        code: 'custom',
        message: 'inputs must be empty when sourceRunId reuses or changes source run inputs',
        path: ['inputs'],
      });
    }
    if (value.scopeId) {
      context.addIssue({
        code: 'custom',
        message: 'scopeId must be omitted when sourceRunId reuses the source run scope',
        path: ['scopeId'],
      });
    }
  });

export const OperatorCancelRunInputSchema = z.object({ runId: RunIdSchema }).strict();

export const OperatorRetryRunInputSchema = z.object({ runId: RunIdSchema }).strict();

export const OperatorListFindingsInputSchema = z
  .object({
    search: z.string().trim().min(1).max(200).optional(),
    severity: FindingObservationSeveritySchema.optional(),
    workflowId: z.string().trim().min(1).max(200).optional(),
    runId: z.string().trim().min(1).max(200).optional(),
    triageStatus: FindingTriageStatusSchema.optional(),
    limit: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const OperatorGetFindingInputSchema = z.object({ findingId: FindingIdSchema }).strict();

export const OperatorUpdateFindingTriageInputSchema = z
  .object({
    findingId: FindingIdSchema,
    ...UpdateFindingTriageSchema.shape,
  })
  .strict()
  .refine(
    (data) =>
      data.status !== undefined ||
      data.assigneeUserId !== undefined ||
      data.severityOverride !== undefined ||
      data.notes !== undefined,
    {
      message:
        'At least one of status, assigneeUserId, severityOverride, or notes must be provided',
    },
  );

export const OPERATOR_PLAN_COMMAND_NAMES = [
  'list_workflows',
  'get_workflow',
  'list_components',
  'get_component',
  'propose_workflow_from_template',
  'propose_workflow_draft',
  'propose_workflow_edits',
  'apply_workflow_draft',
  'promote_workflow_version',
  'list_runs',
  'get_run',
  'compare_runs',
  'propose_run_input_changes',
  'run_workflow',
  'cancel_run',
  'retry_run',
  'list_findings',
  'get_finding',
  'update_finding_triage',
] as const;
export const OperatorPlanCommandNameSchema = z.enum(OPERATOR_PLAN_COMMAND_NAMES);
export type OperatorPlanCommandName = z.infer<typeof OperatorPlanCommandNameSchema>;

const OperatorPlanStepIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_-]{0,63}$/);

function isValidJsonPointer(value: string): boolean {
  if (!value.startsWith('/')) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== '~') continue;
    if (value[index + 1] !== '0' && value[index + 1] !== '1') return false;
    index += 1;
  }
  return true;
}

export const OperatorPlanStepBindingSchema = z
  .object({
    sourceStepId: OperatorPlanStepIdSchema,
    sourcePointer: z.string().min(1).max(512).refine(isValidJsonPointer, {
      message: 'sourcePointer must be a valid non-root RFC 6901 JSON Pointer',
    }),
    targetPointer: z.string().regex(/^\/[A-Za-z][A-Za-z0-9_]*$/, {
      message: 'targetPointer must select one top-level command argument',
    }),
  })
  .strict();
export type OperatorPlanStepBinding = z.infer<typeof OperatorPlanStepBindingSchema>;

const OPERATOR_PLAN_COMMAND_SCHEMAS = {
  list_workflows: OperatorListWorkflowsInputSchema,
  get_workflow: OperatorGetWorkflowInputSchema,
  list_components: OperatorListComponentsInputSchema,
  get_component: OperatorGetComponentInputSchema,
  propose_workflow_from_template: OperatorProposeWorkflowFromTemplateInputSchema,
  propose_workflow_draft: OperatorProposeWorkflowDraftInputSchema,
  propose_workflow_edits: OperatorProposeWorkflowEditsInputSchema,
  apply_workflow_draft: OperatorApplyWorkflowDraftInputSchema,
  promote_workflow_version: OperatorPromoteWorkflowVersionInputSchema,
  list_runs: OperatorListRunsInputSchema,
  get_run: OperatorGetRunInputSchema,
  compare_runs: OperatorCompareRunsInputSchema,
  propose_run_input_changes: OperatorProposeRunInputChangesInputSchema,
  run_workflow: OperatorRunWorkflowInputSchema,
  cancel_run: OperatorCancelRunInputSchema,
  retry_run: OperatorRetryRunInputSchema,
  list_findings: OperatorListFindingsInputSchema,
  get_finding: OperatorGetFindingInputSchema,
  update_finding_triage: OperatorUpdateFindingTriageInputSchema,
} as const satisfies Record<OperatorPlanCommandName, z.ZodType>;

const OperatorPlanStepBaseSchema = z
  .object({
    id: OperatorPlanStepIdSchema,
    label: z.string().trim().min(1).max(191),
    commandName: OperatorPlanCommandNameSchema,
    arguments: z.record(z.string(), z.unknown()),
    bindings: z.array(OperatorPlanStepBindingSchema).max(8).optional(),
  })
  .strict();

const OPERATOR_PLAN_STRING_BINDING_PLACEHOLDER = '00000000-0000-4000-8000-000000000000';

function targetArgumentName(targetPointer: string): string {
  return targetPointer.slice(1);
}

function validateOperatorPlanStep(
  value: z.infer<typeof OperatorPlanStepBaseSchema>,
  context: z.RefinementCtx,
): void {
  const argumentsForValidation = { ...value.arguments };
  const seenTargets = new Set<string>();
  for (const [index, binding] of (value.bindings ?? []).entries()) {
    const target = targetArgumentName(binding.targetPointer);
    if (seenTargets.has(target)) {
      context.addIssue({
        code: 'custom',
        path: ['bindings', index, 'targetPointer'],
        message: `Duplicate binding target "${binding.targetPointer}"`,
      });
      continue;
    }
    seenTargets.add(target);
    if (Object.prototype.hasOwnProperty.call(value.arguments, target)) {
      context.addIssue({
        code: 'custom',
        path: ['bindings', index, 'targetPointer'],
        message: `Bound argument "${target}" cannot also have a literal value`,
      });
      continue;
    }
    argumentsForValidation[target] = OPERATOR_PLAN_STRING_BINDING_PLACEHOLDER;
  }

  const parsed = OPERATOR_PLAN_COMMAND_SCHEMAS[value.commandName].safeParse(argumentsForValidation);
  if (parsed.success) return;
  for (const issue of parsed.error.issues.slice(0, 5)) {
    context.addIssue({
      code: 'custom',
      path: ['arguments', ...issue.path],
      message: issue.message,
    });
  }
}

export const OperatorPlanStepSchema =
  OperatorPlanStepBaseSchema.superRefine(validateOperatorPlanStep);
export type OperatorPlanStep = z.infer<typeof OperatorPlanStepSchema>;

function validateOperatorPlanSequence(
  steps: readonly z.infer<typeof OperatorPlanStepBaseSchema>[],
  context: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  for (const [index, step] of steps.entries()) {
    if (seen.has(step.id)) {
      context.addIssue({
        code: 'custom',
        path: ['steps', index, 'id'],
        message: `Duplicate plan step id "${step.id}"`,
      });
    }
    for (const [bindingIndex, binding] of (step.bindings ?? []).entries()) {
      if (!seen.has(binding.sourceStepId)) {
        context.addIssue({
          code: 'custom',
          path: ['steps', index, 'bindings', bindingIndex, 'sourceStepId'],
          message: `Binding source "${binding.sourceStepId}" must be an earlier plan step`,
        });
      }
    }
    seen.add(step.id);
  }
}

export const OperatorProposePlanInputSchema = z
  .object({
    title: z.string().trim().min(1).max(191),
    summary: z.string().trim().min(1).max(2_000).optional(),
    steps: z.array(OperatorPlanStepSchema).min(3).max(8),
  })
  .strict()
  .superRefine((value, context) => {
    validateOperatorPlanSequence(value.steps, context);
    if (new TextEncoder().encode(JSON.stringify(value)).byteLength > 64 * 1024) {
      context.addIssue({
        code: 'custom',
        path: ['steps'],
        message: 'Operator plan exceeds 65536 bytes',
      });
    }
  });

export const OperatorPlanResultStepSchema = OperatorPlanStepBaseSchema.extend({
  effect: OperatorCommandEffectSchema,
}).superRefine(validateOperatorPlanStep);
export type OperatorPlanResultStep = z.infer<typeof OperatorPlanResultStepSchema>;

export const OperatorPlanProposalResultSchema = z
  .object({
    kind: z.literal('operator-plan'),
    planId: z.string().uuid(),
    title: z.string().trim().min(1).max(191),
    summary: z.string().trim().min(1).max(2_000).optional(),
    steps: z.array(OperatorPlanResultStepSchema).min(3).max(8),
  })
  .strict()
  .superRefine((value, context) => validateOperatorPlanSequence(value.steps, context));
export type OperatorPlanProposalResult = z.infer<typeof OperatorPlanProposalResultSchema>;

function resolveJsonPointer(value: unknown, pointer: string): unknown {
  let current = value;
  for (const encodedToken of pointer.slice(1).split('/')) {
    const token = encodedToken.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(current)) {
      if (!/^(0|[1-9][0-9]*)$/.test(token)) return undefined;
      const index = Number(token);
      if (!Number.isSafeInteger(index) || index >= current.length) return undefined;
      current = current[index];
      continue;
    }
    if (typeof current !== 'object' || current === null) return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, token)) return undefined;
    current = (current as Record<string, unknown>)[token];
  }
  return current;
}

export function resolveOperatorPlanStepArguments(
  step: OperatorPlanStep,
  resultsByStepId: ReadonlyMap<string, unknown>,
): Record<string, unknown> {
  // Old plan histories scheduled their exact stored arguments. Preserve that payload
  // when no binding exists so replay cannot gain schema defaults after this feature.
  if (!step.bindings || step.bindings.length === 0) return { ...step.arguments };

  const resolvedArguments = { ...step.arguments };
  for (const binding of step.bindings) {
    if (!resultsByStepId.has(binding.sourceStepId)) {
      throw new Error(
        `Plan step "${step.id}" cannot resolve result from "${binding.sourceStepId}"`,
      );
    }
    const value = resolveJsonPointer(
      resultsByStepId.get(binding.sourceStepId),
      binding.sourcePointer,
    );
    if (typeof value !== 'string') {
      throw new Error(
        `Plan step "${step.id}" binding ${binding.sourceStepId}${binding.sourcePointer} did not resolve to a string`,
      );
    }
    resolvedArguments[targetArgumentName(binding.targetPointer)] = value;
  }

  const parsed = OPERATOR_PLAN_COMMAND_SCHEMAS[step.commandName].parse(resolvedArguments);
  return parsed as Record<string, unknown>;
}

const McpCapabilitySnapshotIdSchema = z.string().uuid();
const McpSourceIdSchema = z.string().trim().min(1).max(512);

export const OperatorListMcpServersInputSchema = z
  .object({
    search: z.string().trim().min(1).max(191).optional(),
    limit: z.number().int().min(1).max(100).default(25),
  })
  .strict();

export const OperatorListMcpCapabilitiesInputSchema = z
  .object({ serverId: z.string().uuid() })
  .strict();

export const OperatorInvokeMcpToolInputSchema = z
  .object({
    capabilitySnapshotId: McpCapabilitySnapshotIdSchema,
    sourceId: McpSourceIdSchema,
    name: z.string().trim().min(1).max(128),
    arguments: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

export const OperatorReadMcpResourceInputSchema = z
  .object({
    capabilitySnapshotId: McpCapabilitySnapshotIdSchema,
    sourceId: McpSourceIdSchema,
    uri: z.string().trim().min(1).max(8_192),
    templateUri: z.string().trim().min(1).max(8_192).optional(),
  })
  .strict();

export const OperatorGetMcpPromptInputSchema = z
  .object({
    capabilitySnapshotId: McpCapabilitySnapshotIdSchema,
    sourceId: McpSourceIdSchema,
    name: z.string().trim().min(1).max(8_192),
    arguments: z.record(z.string(), z.string()).default({}),
  })
  .strict();

export const OperatorRequestUserInputSchema = z
  .object({
    question: z.string().trim().min(1).max(500),
    description: z.string().trim().min(1).max(2_000).optional(),
    options: z.array(z.string().trim().min(1).max(120)).min(2).max(6).optional(),
    allowFreeform: z.boolean().default(true),
  })
  .strict()
  .refine((value) => value.allowFreeform || Boolean(value.options?.length), {
    message: 'A user-input request must allow freeform input or provide options',
  });

export const OperatorUserInputResponseSchema = z
  .object({
    response: z.string().trim().min(1).max(20_000),
    selectedOption: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export type OperatorUserInputResponse = z.infer<typeof OperatorUserInputResponseSchema>;

export const OperatorUserInputResultSchema = OperatorUserInputResponseSchema.extend({
  kind: z.literal('operator-user-input'),
}).strict();
export type OperatorUserInputResult = z.infer<typeof OperatorUserInputResultSchema>;

export const OPERATOR_COMMAND_DEFINITIONS = {
  request_user_input: {
    description:
      'Pause this durable Operator turn and ask the user one necessary question. Use this instead of guessing when a required value, target, preference, or choice is missing. Keep the question focused and provide 2-6 concise options when there are clear choices. The same turn resumes with the user response.',
    effect: 'execute',
    inputSchema: OperatorRequestUserInputSchema,
  },
  list_workflows: {
    description:
      "List the user's existing Sentris workflows. Use this to resolve a workflow name before inspecting or running it.",
    effect: 'read',
    inputSchema: OperatorListWorkflowsInputSchema,
  },
  get_workflow: {
    description:
      'Inspect one existing workflow version, including its editable credential-safe graph, graph summary, and exact runtime-input contract. Use this before proposing a change or running it.',
    effect: 'read',
    inputSchema: OperatorGetWorkflowInputSchema,
  },
  list_workflow_templates: {
    description:
      'Search the maintained Template Library before authoring a common workflow. Returns bounded metadata, graph-derived component IDs, and exact runtime-input IDs and types without exposing or regenerating the template graph. Use requiredComponentIds when the request needs an exact executable capability; names and tags alone are not capability proof.',
    effect: 'read',
    inputSchema: OperatorListWorkflowTemplatesInputSchema,
  },
  list_components: {
    description:
      'Search the current Sentris component catalog before authoring a workflow. Returns exact component IDs and compact capabilities.',
    effect: 'read',
    inputSchema: OperatorListComponentsInputSchema,
  },
  get_component: {
    description:
      'Inspect one current component definition, including exact parameters, inputs, outputs, and examples. Use exact IDs and port names in workflow drafts.',
    effect: 'read',
    inputSchema: OperatorGetComponentInputSchema,
  },
  get_workflow_draft: {
    description:
      'Inspect one durable workflow draft from this Operator session, including its exact credential-safe proposed graph and compile-validation errors. Use this before revising an invalid draft.',
    effect: 'read',
    inputSchema: OperatorGetWorkflowDraftInputSchema,
  },
  propose_workflow_from_template: {
    description:
      'Create a compile-checked, unsaved workflow draft from one exact active template. Use only runtime-input IDs returned by list_workflow_templates. This may prefill validated non-secret defaults, but never saves or runs the workflow.',
    effect: 'execute',
    inputSchema: OperatorProposeWorkflowFromTemplateInputSchema,
  },
  propose_workflow_draft: {
    description:
      'Propose and compile-check a complete new workflow graph without saving it. Existing workflows should use propose_workflow_edits so unchanged graph data is not regenerated. A valid proposal can then be applied separately.',
    effect: 'execute',
    inputSchema: OperatorProposeWorkflowDraftInputSchema,
  },
  propose_workflow_edits: {
    description: `Propose and compile-check bounded ID-based changes to an existing immutable workflow version without saving it. Use the exact workflowId, baseVersionId, node IDs, and edge IDs returned by get_workflow. Allowed operation values are: ${OPERATOR_WORKFLOW_EDIT_OPERATIONS.join(', ')}. For node configuration use patch_node with setParameters and/or setInputOverrides; structured values are recursively merged so omitted nested fields remain unchanged. For example, setInputOverrides: { chatModel: { provider: 'gemini', modelId: 'gemini-3.6-flash' } }. The backend materializes the full graph and returns the normal draft diff for review.`,
    effect: 'execute',
    inputSchema: OperatorProposeWorkflowEditsInputSchema,
  },
  revise_workflow_draft: {
    description: `Create a corrected reviewable draft by applying bounded ID-based operations to an earlier durable draft's proposed graph. Use the exact draftId, node IDs, edge IDs, and validation evidence returned by get_workflow_draft. Allowed operation values are: ${OPERATOR_WORKFLOW_EDIT_OPERATIONS.join(', ')}. This never saves or runs the workflow.`,
    effect: 'execute',
    inputSchema: OperatorReviseWorkflowDraftInputSchema,
  },
  apply_workflow_draft: {
    description:
      'Apply one previously validated workflow draft, creating a workflow or one new immutable version. This is consequential in Ask mode and rejects a stale base version.',
    effect: 'consequential',
    inputSchema: OperatorApplyWorkflowDraftInputSchema,
  },
  promote_workflow_version: {
    description:
      'Promote a tested candidate workflow version after reviewing its recorded comparison. The candidate run must be terminal and reference the exact version; baseVersionId must still be the workflow current version so Keep cannot overwrite a newer edit.',
    effect: 'consequential',
    inputSchema: OperatorPromoteWorkflowVersionInputSchema,
  },
  list_runs: {
    description:
      'List recent workflow runs, optionally restricted to a workflow or execution status.',
    effect: 'read',
    inputSchema: OperatorListRunsInputSchema,
  },
  get_run: {
    description:
      'Inspect one workflow run. Returns bounded Agent tool/resource/prompt activity with readable MCP source metadata alongside status. Terminal runs also include a bounded result, failed/recent trace evidence, and run-scoped findings. Set includeAgentIo only when the user explicitly requests the bounded raw Agent operation input/output.',
    effect: 'read',
    inputSchema: OperatorGetRunInputSchema,
  },
  compare_runs: {
    description:
      'Compare one terminal improved run with its terminal source run. The verdict uses matching stored inputs/scope, terminal outcome, and exact trace failure counts. Finding totals and duration are reported only as observations because reruns can vary.',
    effect: 'read',
    inputSchema: OperatorCompareRunsInputSchema,
  },
  propose_run_input_changes: {
    description:
      'Validate a bounded set of ID-based runtime-input changes against the exact immutable version and stored inputs of a terminal source run. Call with { inputChanges: { set: [{ inputId, value }], unset: [] } }. Secret inputs are always preserved and cannot be changed. This only creates a reviewable proposal; it does not launch a run.',
    effect: 'execute',
    inputSchema: OperatorProposeRunInputChangesInputSchema,
  },
  propose_operator_plan: {
    description:
      'Create an immutable, reviewable plan of 3-8 typed Operator commands without executing them. Prefer exact literal arguments. A later step may derive one top-level string argument from an earlier step result with bindings: [{ sourceStepId, sourcePointer, targetPointer }], where both pointers are RFC 6901 paths such as sourcePointer "/0/id" and targetPointer "/workflowId". Do not also set a bound argument literally. MCP snapshot operations are intentionally unavailable because their authority is turn-scoped. The user starts the plan separately with Run plan.',
    effect: 'execute',
    inputSchema: OperatorProposePlanInputSchema,
  },
  run_workflow: {
    description:
      'Run an existing workflow version with runtime inputs keyed by the exact IDs returned from get_workflow. Pass its returned immutable versionId. To run a reviewed input-change proposal, pass its sourceRunId and inputChanges while leaving inputs empty; stored secret inputs and source scope are preserved server-side. Use only when the user explicitly asks to run it.',
    effect: 'execute',
    inputSchema: OperatorRunWorkflowInputSchema,
  },
  cancel_run: {
    description:
      'Cancel an active workflow run. This is consequential and may require user approval.',
    effect: 'consequential',
    inputSchema: OperatorCancelRunInputSchema,
  },
  retry_run: {
    description:
      'Retry a workflow run as a new run using the original workflow version and stored inputs. Use only when the user explicitly asks to retry it.',
    effect: 'execute',
    inputSchema: OperatorRetryRunInputSchema,
  },
  list_findings: {
    description:
      'List security findings with authoritative triage state and data-health metadata. Use this to resolve a finding before inspecting or updating it.',
    effect: 'read',
    inputSchema: OperatorListFindingsInputSchema,
  },
  get_finding: {
    description:
      'Inspect one security finding, including bounded raw evidence and authoritative triage state.',
    effect: 'read',
    inputSchema: OperatorGetFindingInputSchema,
  },
  update_finding_triage: {
    description:
      'Update the status, assignee, severity override, or notes for one finding. Use only when the user explicitly asks for that triage change.',
    effect: 'execute',
    inputSchema: OperatorUpdateFindingTriageInputSchema,
  },
  list_mcp_servers: {
    description:
      "List the user's saved MCP servers and readiness. Use this before selecting a server capability.",
    effect: 'read',
    inputSchema: OperatorListMcpServersInputSchema,
  },
  list_mcp_capabilities: {
    description:
      'Discover one saved MCP server and materialize an immutable capability snapshot for this Operator turn.',
    effect: 'read',
    inputSchema: OperatorListMcpCapabilitiesInputSchema,
  },
  invoke_mcp_tool: {
    description:
      'Invoke one tool from an immutable MCP capability snapshot. MCP annotations are hints, so this is consequential in Ask mode.',
    effect: 'consequential',
    inputSchema: OperatorInvokeMcpToolInputSchema,
  },
  read_mcp_resource: {
    description:
      'Read an exact resource or an expanded resource template from an immutable MCP capability snapshot.',
    effect: 'read',
    inputSchema: OperatorReadMcpResourceInputSchema,
  },
  get_mcp_prompt: {
    description:
      'Get a prompt from an immutable MCP capability snapshot using optional string arguments.',
    effect: 'read',
    inputSchema: OperatorGetMcpPromptInputSchema,
  },
} as const satisfies Record<
  string,
  {
    description: string;
    effect: OperatorCommandEffect;
    inputSchema: z.ZodType;
  }
>;

export const OPERATOR_COMMAND_NAMES = Object.keys(
  OPERATOR_COMMAND_DEFINITIONS,
) as (keyof typeof OPERATOR_COMMAND_DEFINITIONS)[];
export const OperatorCommandNameSchema = z.enum(OPERATOR_COMMAND_NAMES);
export type OperatorCommandName = z.infer<typeof OperatorCommandNameSchema>;

export type OperatorCommandInputMap = {
  request_user_input: z.infer<typeof OperatorRequestUserInputSchema>;
  list_workflows: z.infer<typeof OperatorListWorkflowsInputSchema>;
  get_workflow: z.infer<typeof OperatorGetWorkflowInputSchema>;
  list_workflow_templates: z.infer<typeof OperatorListWorkflowTemplatesInputSchema>;
  list_components: z.infer<typeof OperatorListComponentsInputSchema>;
  get_component: z.infer<typeof OperatorGetComponentInputSchema>;
  get_workflow_draft: z.infer<typeof OperatorGetWorkflowDraftInputSchema>;
  propose_workflow_from_template: z.infer<typeof OperatorProposeWorkflowFromTemplateInputSchema>;
  propose_workflow_draft: z.infer<typeof OperatorProposeWorkflowDraftInputSchema>;
  propose_workflow_edits: z.infer<typeof OperatorProposeWorkflowEditsInputSchema>;
  revise_workflow_draft: z.infer<typeof OperatorReviseWorkflowDraftInputSchema>;
  apply_workflow_draft: z.infer<typeof OperatorApplyWorkflowDraftInputSchema>;
  promote_workflow_version: z.infer<typeof OperatorPromoteWorkflowVersionInputSchema>;
  list_runs: z.infer<typeof OperatorListRunsInputSchema>;
  get_run: z.infer<typeof OperatorGetRunInputSchema>;
  compare_runs: z.infer<typeof OperatorCompareRunsInputSchema>;
  propose_run_input_changes: z.infer<typeof OperatorProposeRunInputChangesInputSchema>;
  propose_operator_plan: z.infer<typeof OperatorProposePlanInputSchema>;
  run_workflow: z.infer<typeof OperatorRunWorkflowInputSchema>;
  cancel_run: z.infer<typeof OperatorCancelRunInputSchema>;
  retry_run: z.infer<typeof OperatorRetryRunInputSchema>;
  list_findings: z.infer<typeof OperatorListFindingsInputSchema>;
  get_finding: z.infer<typeof OperatorGetFindingInputSchema>;
  update_finding_triage: z.infer<typeof OperatorUpdateFindingTriageInputSchema>;
  list_mcp_servers: z.infer<typeof OperatorListMcpServersInputSchema>;
  list_mcp_capabilities: z.infer<typeof OperatorListMcpCapabilitiesInputSchema>;
  invoke_mcp_tool: z.infer<typeof OperatorInvokeMcpToolInputSchema>;
  read_mcp_resource: z.infer<typeof OperatorReadMcpResourceInputSchema>;
  get_mcp_prompt: z.infer<typeof OperatorGetMcpPromptInputSchema>;
};

export const OperatorDirectCommandSchema = z.discriminatedUnion('commandName', [
  z
    .object({
      commandName: z.literal('get_workflow_draft'),
      arguments: OperatorGetWorkflowDraftInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('apply_workflow_draft'),
      arguments: OperatorApplyWorkflowDraftInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('promote_workflow_version'),
      arguments: OperatorPromoteWorkflowVersionInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('get_run'),
      arguments: OperatorGetRunInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('get_finding'),
      arguments: OperatorGetFindingInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('compare_runs'),
      arguments: OperatorCompareRunsInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('run_workflow'),
      arguments: OperatorRunWorkflowInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('cancel_run'),
      arguments: OperatorCancelRunInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('retry_run'),
      arguments: OperatorRetryRunInputSchema,
    })
    .strict(),
  z
    .object({
      commandName: z.literal('update_finding_triage'),
      arguments: OperatorUpdateFindingTriageInputSchema,
    })
    .strict(),
]);
export type OperatorDirectCommand = z.infer<typeof OperatorDirectCommandSchema>;

const OperatorPersistedTurnPayloadV1DirectCommandSchema = z.union([
  OperatorDirectCommandSchema,
  z
    .object({
      commandName: z.literal('promote_workflow_version'),
      arguments: OperatorPromoteWorkflowVersionInputSchema.omit({ baseVersionId: true }),
    })
    .strict(),
]);

export const OperatorJourneySchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('improve_run'),
      sourceRunId: RunIdSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('execute_plan'),
      planActionId: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('run_follow_up'),
      runId: RunIdSchema,
    })
    .strict(),
]);
export type OperatorJourney = z.infer<typeof OperatorJourneySchema>;

export const OperatorRunImprovementReferenceSchema = z
  .object({
    sourceRunId: RunIdSchema,
    sessionId: z.string().uuid(),
    turnId: z.string().uuid(),
    createdAt: z.string().datetime(),
  })
  .strict();
export type OperatorRunImprovementReference = z.infer<typeof OperatorRunImprovementReferenceSchema>;

export const OperatorRunImprovementLookupSchema = z
  .object({ improvement: OperatorRunImprovementReferenceSchema.nullable() })
  .strict();
export type OperatorRunImprovementLookup = z.infer<typeof OperatorRunImprovementLookupSchema>;

export const OPERATOR_PERSISTED_TURN_PAYLOAD_VERSION = 2 as const;
export const OperatorPersistedTurnPayloadSchema = z
  .object({
    version: z.literal(OPERATOR_PERSISTED_TURN_PAYLOAD_VERSION),
    routeContext: OperatorRouteContextSchema.nullable(),
    directCommand: OperatorDirectCommandSchema.nullable(),
    journey: OperatorJourneySchema.nullable().default(null),
  })
  .strict();
export type OperatorPersistedTurnPayload = z.infer<typeof OperatorPersistedTurnPayloadSchema>;

export const OperatorPersistedTurnPayloadV1Schema = z
  .object({
    version: z.literal(1),
    routeContext: OperatorRouteContextSchema.nullable(),
    directCommand: OperatorPersistedTurnPayloadV1DirectCommandSchema.nullable(),
    journey: OperatorJourneySchema.nullable().default(null),
  })
  .strict();
export type OperatorPersistedTurnPayloadV1 = z.infer<typeof OperatorPersistedTurnPayloadV1Schema>;

/**
 * JSONB compatibility shape for Operator turns. Route-only objects and null predate
 * structured direct commands; all newly persisted rows use the versioned payload.
 */
export const OperatorStoredTurnContextSchema = z
  .union([
    OperatorPersistedTurnPayloadSchema,
    OperatorPersistedTurnPayloadV1Schema,
    OperatorRouteContextSchema,
  ])
  .nullable();
export type OperatorStoredTurnContext = z.input<typeof OperatorStoredTurnContextSchema>;

export const OperatorCreateSessionSchema = z
  .object({
    approvalMode: OperatorApprovalModeSchema.default('ask'),
    model: OperatorModelConfigSchema,
  })
  .strict();
export type OperatorCreateSession = z.infer<typeof OperatorCreateSessionSchema>;

export const OperatorUpdateSessionSchema = z
  .object({
    approvalMode: OperatorApprovalModeSchema.optional(),
    model: OperatorModelConfigSchema.optional(),
    title: z.string().trim().min(1).max(191).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export type OperatorUpdateSession = z.infer<typeof OperatorUpdateSessionSchema>;

export const OperatorCreateTurnSchema = z
  .object({
    clientTurnId: z.string().uuid(),
    message: z.string().trim().min(1).max(20_000),
    context: OperatorRouteContextSchema.optional(),
    directCommand: OperatorDirectCommandSchema.optional(),
    journey: OperatorJourneySchema.optional(),
  })
  .strict()
  .refine((value) => !(value.directCommand && value.journey), {
    message: 'directCommand and journey cannot be used together',
    path: ['journey'],
  });
export type OperatorCreateTurn = z.infer<typeof OperatorCreateTurnSchema>;

export const OperatorActionDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    expectedVersion: z.number().int().nonnegative(),
    response: OperatorUserInputResponseSchema.optional(),
  })
  .strict();
export type OperatorActionDecision = z.infer<typeof OperatorActionDecisionSchema>;

export const OperatorRetryTurnSchema = z.object({ clientTurnId: z.string().uuid() }).strict();
export type OperatorRetryTurn = z.infer<typeof OperatorRetryTurnSchema>;

export interface OperatorTaskActionSummary {
  id: string;
  commandName: OperatorCommandName;
  status: OperatorActionStatus;
  version: number;
}

export interface OperatorLatestTurnSummary {
  id: string;
  status: OperatorTurnStatus;
  error: string | null;
  /** Optional while clients can still hold pre-progress cached snapshots. */
  actionCount?: number;
  /** Optional while clients can still hold pre-progress cached snapshots. */
  settledActionCount?: number;
  /** The latest unfinished action, when the turn currently has one. */
  currentAction?: OperatorTaskActionSummary | null;
  createdAt: string;
  completedAt: string | null;
}

export interface OperatorSessionSummary {
  id: string;
  title: string;
  approvalMode: OperatorApprovalMode;
  status: OperatorSessionStatus;
  model: OperatorModelConfig;
  /** Optional while clients can still hold pre-field cached session snapshots. */
  latestTurn?: OperatorLatestTurnSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface OperatorTurnView {
  id: string;
  sessionId: string;
  status: OperatorTurnStatus;
  temporalWorkflowId: string | null;
  temporalRunId: string | null;
  context: OperatorRouteContext | null;
  /** Present for current API responses; optional so pre-field snapshots remain readable. */
  journey?: OperatorJourney | null;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface OperatorMessageView {
  id: string;
  sessionId: string;
  turnId: string;
  sequence: number;
  role: OperatorMessageRole;
  content: string;
  createdAt: string;
}

export interface OperatorActionView {
  id: string;
  sessionId: string;
  turnId: string;
  toolCallId: string;
  commandName: OperatorCommandName;
  effect: OperatorCommandEffect;
  approvalMode: OperatorApprovalMode;
  approvalRequired: boolean;
  status: OperatorActionStatus;
  version: number;
  arguments: Record<string, unknown>;
  result: unknown;
  error: string | null;
  runId: string | null;
  createdAt: string;
  decidedAt: string | null;
  completedAt: string | null;
}

export interface OperatorSessionDetail extends OperatorSessionSummary {
  turns: OperatorTurnView[];
  messages: OperatorMessageView[];
  actions: OperatorActionView[];
}

export const OPERATOR_SESSION_STREAM_VERSION = 1 as const;

const OperatorSessionSummaryStreamSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    approvalMode: OperatorApprovalModeSchema,
    status: OperatorSessionStatusSchema,
    model: OperatorModelConfigSchema,
    latestTurn: z
      .object({
        id: z.string().uuid(),
        status: OperatorTurnStatusSchema,
        error: z.string().nullable(),
        actionCount: z.number().int().nonnegative().optional(),
        settledActionCount: z.number().int().nonnegative().optional(),
        currentAction: z
          .object({
            id: z.string().uuid(),
            commandName: OperatorCommandNameSchema,
            status: OperatorActionStatusSchema,
            version: z.number().int().nonnegative(),
          })
          .strict()
          .nullable()
          .optional(),
        createdAt: z.string(),
        completedAt: z.string().nullable(),
      })
      .strict()
      .nullable()
      .optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

const OperatorTurnStreamSchema = z
  .object({
    id: z.string().uuid(),
    sessionId: z.string().uuid(),
    status: OperatorTurnStatusSchema,
    temporalWorkflowId: z.string().nullable(),
    temporalRunId: z.string().nullable(),
    context: OperatorRouteContextSchema.nullable(),
    journey: OperatorJourneySchema.nullable().optional(),
    error: z.string().nullable(),
    createdAt: z.string(),
    startedAt: z.string().nullable(),
    completedAt: z.string().nullable(),
  })
  .strict();

const OperatorMessageStreamSchema = z
  .object({
    id: z.string().uuid(),
    sessionId: z.string().uuid(),
    turnId: z.string().uuid(),
    sequence: z.number().int().nonnegative(),
    role: OperatorMessageRoleSchema,
    content: z.string(),
    createdAt: z.string(),
  })
  .strict();

const OperatorActionStreamSchema = z
  .object({
    id: z.string().uuid(),
    sessionId: z.string().uuid(),
    turnId: z.string().uuid(),
    toolCallId: z.string(),
    commandName: OperatorCommandNameSchema,
    effect: OperatorCommandEffectSchema,
    approvalMode: OperatorApprovalModeSchema,
    approvalRequired: z.boolean(),
    status: OperatorActionStatusSchema,
    version: z.number().int().nonnegative(),
    arguments: z.record(z.string(), z.unknown()),
    result: z.unknown(),
    error: z.string().nullable(),
    runId: z.string().nullable(),
    createdAt: z.string(),
    decidedAt: z.string().nullable(),
    completedAt: z.string().nullable(),
  })
  .strict();

const OperatorSessionDetailStreamSchema = OperatorSessionSummaryStreamSchema.extend({
  turns: z.array(OperatorTurnStreamSchema),
  messages: z.array(OperatorMessageStreamSchema),
  actions: z.array(OperatorActionStreamSchema),
}).strict();

export const OperatorSessionStreamReadySchema = z
  .object({
    version: z.literal(OPERATOR_SESSION_STREAM_VERSION),
    sessionId: z.string().uuid(),
    mode: z.literal('polling'),
    intervalMs: z.number().int().min(750).max(1_000),
  })
  .strict();
export type OperatorSessionStreamReady = z.infer<typeof OperatorSessionStreamReadySchema>;

export const OperatorSessionStreamSnapshotSchema = z
  .object({
    version: z.literal(OPERATOR_SESSION_STREAM_VERSION),
    session: OperatorSessionDetailStreamSchema,
  })
  .strict();
export type OperatorSessionStreamSnapshot = z.infer<typeof OperatorSessionStreamSnapshotSchema>;

export const OperatorSessionStreamErrorSchema = z
  .object({
    version: z.literal(OPERATOR_SESSION_STREAM_VERSION),
    code: z.literal('session_read_failed'),
    message: z.literal('Operator session update could not be read'),
  })
  .strict();
export type OperatorSessionStreamError = z.infer<typeof OperatorSessionStreamErrorSchema>;

export const OPERATOR_ACTIVITY_STREAM_VERSION = 1 as const;

export const OperatorActivityStreamReadySchema = z
  .object({
    version: z.literal(OPERATOR_ACTIVITY_STREAM_VERSION),
    mode: z.literal('polling'),
    intervalMs: z.number().int().min(750).max(2_000),
  })
  .strict();
export type OperatorActivityStreamReady = z.infer<typeof OperatorActivityStreamReadySchema>;

export const OperatorActivityStreamSnapshotSchema = z
  .object({
    version: z.literal(OPERATOR_ACTIVITY_STREAM_VERSION),
    sessions: z.array(OperatorSessionSummaryStreamSchema),
  })
  .strict();
export type OperatorActivityStreamSnapshot = z.infer<typeof OperatorActivityStreamSnapshotSchema>;

export const OperatorActivityStreamErrorSchema = z
  .object({
    version: z.literal(OPERATOR_ACTIVITY_STREAM_VERSION),
    code: z.literal('activity_read_failed'),
    message: z.literal('Operator activity update could not be read'),
  })
  .strict();
export type OperatorActivityStreamError = z.infer<typeof OperatorActivityStreamErrorSchema>;

export interface OperatorTurnAccepted {
  turnId: string;
  status: OperatorTurnStatus;
}

export interface OperatorModelContext {
  session: OperatorSessionSummary & {
    organizationId: string;
    userId: string;
  };
  turn: OperatorTurnView;
  messages: OperatorMessageView[];
  actions: OperatorActionView[];
}

export interface OperatorPreparedAction {
  action: OperatorActionView;
  disposition: 'execute' | 'wait_for_approval' | 'rejected' | 'already_completed';
}

export interface OperatorCommandExecutionResult {
  action: OperatorActionView;
  result: unknown;
  launchedRunId?: string;
  mcpOperationRequest?: McpOperationInvocationRequest;
}

export interface OperatorRunObservation {
  runId: string;
  workflowId: string;
  status: string;
  terminal: boolean;
  result?: unknown;
}
