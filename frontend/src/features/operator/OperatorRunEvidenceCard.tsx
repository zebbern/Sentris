import {
  FindingTriageStatusSchema,
  OperatorRunFindingSummarySchema,
  OperatorRunInspectionResultSchema,
  OperatorUpdateFindingTriageInputSchema,
  type ArtifactMetadata,
  type OperatorActionView,
} from '@sentris/shared';
import {
  Archive,
  Bot,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SeverityBadge } from '@/features/findings/SeverityBadge';
import { useDownloadArtifact, useRunArtifacts } from '@/hooks/queries/useArtifactQueries';
import { useFindingDetailQuery, useOrgMembersQuery } from '@/hooks/queries/useFindingsQueries';
import { getSeverityBackgroundClass } from '@/lib/severityStyles';
import type { FindingDetailResponse } from '@/services/api';

import type { OperatorRunCommandHandler } from './OperatorRunActivity';
import {
  OperatorFindingTriageEditor,
  OperatorFindingTriageFeedback,
} from './OperatorFindingTriageEditor';

interface OperatorRunEvidenceCardProps {
  runId: string;
  result: unknown;
  actions: OperatorActionView[];
  disabled: boolean;
  onCommand: OperatorRunCommandHandler;
}

const RUN_SEVERITY_LEVELS = [
  { key: 'critical', label: 'Critical' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
  { key: 'info', label: 'Info' },
] as const;
type RunSeverityFilter = (typeof RUN_SEVERITY_LEVELS)[number]['key'] | 'none';

export function OperatorRunEvidenceCard({
  runId,
  result,
  actions,
  disabled,
  onCommand,
}: OperatorRunEvidenceCardProps) {
  const [selectedSeverity, setSelectedSeverity] = useState<RunSeverityFilter | null>(null);
  const [showAllFindings, setShowAllFindings] = useState(false);
  const [expandedFindingId, setExpandedFindingId] = useState<string | null>(null);
  const inspection = OperatorRunInspectionResultSchema.safeParse(result);
  const recordedArtifacts =
    inspection.success && inspection.data.diagnostics?.artifacts?.availability === 'available'
      ? inspection.data.diagnostics.artifacts.items
      : undefined;
  const artifactsQuery = useRunArtifacts(recordedArtifacts === undefined ? runId : undefined);
  const downloadArtifact = useDownloadArtifact();
  const expandedFindingQuery = useFindingDetailQuery(expandedFindingId);

  if (!inspection.success || !inspection.data.terminal || !inspection.data.diagnostics) return null;

  const { trace, findings, artifacts: artifactEvidence } = inspection.data.diagnostics;
  const findingItems = findings.items.flatMap((item) => {
    const parsed = OperatorRunFindingSummarySchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
  const filteredFindingItems = selectedSeverity
    ? findingItems.filter(
        (finding) => (finding.severity?.toLowerCase() ?? 'none') === selectedSeverity,
      )
    : findingItems;
  const visibleFindingItems = showAllFindings
    ? filteredFindingItems
    : filteredFindingItems.slice(0, 3);
  const selectedSeverityLabel = selectedSeverity
    ? (RUN_SEVERITY_LEVELS.find(({ key }) => key === selectedSeverity)?.label ?? 'Unrated')
    : null;
  const selectedFindingTotal = selectedSeverity
    ? (findings.severityCounts?.find(({ severity }) => severity === selectedSeverity)?.count ??
      filteredFindingItems.length)
    : findings.total;
  const findingsParams = new URLSearchParams({ runId });
  if (selectedSeverity) findingsParams.set('severity', selectedSeverity);
  const findingsHref = `/findings?${findingsParams.toString()}`;
  const artifacts = recordedArtifacts ?? artifactsQuery.data ?? [];
  const artifactMetric =
    artifactEvidence?.availability === 'available'
      ? artifactEvidence.total
      : artifactsQuery.isLoading
        ? 'Loading'
        : artifactsQuery.isError
          ? 'Unavailable'
          : artifacts.length;

  return (
    <section
      aria-label="Recorded run results"
      className="space-y-3 rounded-md border border-border/70 bg-background/60 p-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
          <ShieldAlert className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Recorded run results
        </div>
        <Badge variant="outline" className="ml-auto h-5 px-1.5 text-[10px]">
          {inspection.data.status.status}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-3">
        <EvidenceMetric
          label="Trace failures"
          value={trace.availability === 'available' ? (trace.failedEventCount ?? 0) : 'Unavailable'}
        />
        <EvidenceMetric
          label="Findings"
          value={findings.total === null ? 'Unavailable' : findings.total}
        />
        <EvidenceMetric label="Artifacts" value={artifactMetric ?? 'Unavailable'} />
      </div>

      {findings.total !== null && findings.total > 0 && findings.severityCounts ? (
        <SeverityBreakdown
          counts={findings.severityCounts}
          selectedSeverity={selectedSeverity}
          onSelect={(severity) => {
            setSelectedSeverity((current) => (current === severity ? null : severity));
            setShowAllFindings(false);
            setExpandedFindingId(null);
          }}
        />
      ) : null}

      {findings.total !== null && findings.total > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className="text-[11px] font-medium text-foreground">Findings</p>
              <span className="text-[10px] text-muted-foreground">
                Showing {visibleFindingItems.length} of {selectedFindingTotal}
                {selectedSeverityLabel ? ` ${selectedSeverityLabel}` : ''}
              </span>
            </div>
            <Button
              asChild
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 gap-1 px-1.5 text-[10px]"
            >
              <Link to={findingsHref}>
                View all
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            </Button>
          </div>
          {visibleFindingItems.length > 0 ? (
            visibleFindingItems.map((finding) => {
              const isExpanded = expandedFindingId === finding.id;
              return (
                <FindingResultRow
                  key={finding.id}
                  finding={finding}
                  isExpanded={isExpanded}
                  detail={isExpanded ? expandedFindingQuery.data : undefined}
                  isLoading={isExpanded && expandedFindingQuery.isLoading}
                  error={isExpanded ? expandedFindingQuery.error : null}
                  triageAction={findLatestFindingTriageAction(actions, finding.id)}
                  disabled={disabled}
                  onToggle={() =>
                    setExpandedFindingId((current) => (current === finding.id ? null : finding.id))
                  }
                  onCommand={onCommand}
                />
              );
            })
          ) : (
            <p className="text-[11px] text-muted-foreground">
              {selectedSeverityLabel
                ? `No ${selectedSeverityLabel} findings are included in this bounded preview.`
                : 'Finding details were omitted from this bounded result.'}{' '}
              Open the run-scoped findings view to review them.
            </p>
          )}
          {filteredFindingItems.length > 3 ? (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-1.5 text-[10px]"
                onClick={() => {
                  setShowAllFindings((current) => !current);
                  setExpandedFindingId(null);
                }}
              >
                {showAllFindings
                  ? 'Show fewer findings'
                  : `Show ${filteredFindingItems.length - 3} more findings`}
              </Button>
            </div>
          ) : null}
        </div>
      ) : findings.availability === 'available' && findings.total === 0 ? (
        <p className="text-[11px] text-muted-foreground">No findings were recorded for this run.</p>
      ) : null}

      {artifacts.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-foreground">Artifacts</p>
          {artifacts.slice(0, 3).map((artifact) => (
            <ArtifactResultRow
              key={artifact.id}
              artifact={artifact}
              disabled={disabled}
              downloading={
                downloadArtifact.isPending &&
                downloadArtifact.variables?.artifact.id === artifact.id
              }
              onDownload={() => downloadArtifact.mutate({ artifact, runId })}
            />
          ))}
        </div>
      ) : artifactEvidence?.availability === 'available' && artifactEvidence.total === 0 ? (
        <p className="text-[11px] text-muted-foreground">No artifacts were saved for this run.</p>
      ) : null}
    </section>
  );
}

function FindingResultRow({
  finding,
  isExpanded,
  detail,
  isLoading,
  error,
  triageAction,
  disabled,
  onToggle,
  onCommand,
}: {
  finding: { id: string; name?: string; severity?: string };
  isExpanded: boolean;
  detail: FindingDetailResponse | undefined;
  isLoading: boolean;
  error: Error | null;
  triageAction: OperatorActionView | null;
  disabled: boolean;
  onToggle: () => void;
  onCommand: OperatorRunCommandHandler;
}) {
  const label = finding.name ?? finding.id;

  return (
    <div className="overflow-hidden rounded border border-border/60 bg-card/40">
      <div className="flex min-w-0 items-center gap-1 px-1 py-1">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-0.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={isExpanded}
          aria-label={`${isExpanded ? 'Hide' : 'Show'} details for ${label}`}
          onClick={onToggle}
        >
          <ChevronRight
            className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${isExpanded ? 'rotate-90' : ''}`}
            aria-hidden="true"
          />
          <SeverityBadge severity={finding.severity} />
          <span className="min-w-0 flex-1 truncate text-[11px] font-medium" title={label}>
            {label}
          </span>
        </button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-6 shrink-0 gap-1 px-1.5 text-[10px]"
          disabled={disabled}
          aria-label={`Ask Operator about ${label}`}
          onClick={() =>
            onCommand({
              message: `Inspect finding ${finding.id}`,
              directCommand: {
                commandName: 'get_finding',
                arguments: { findingId: finding.id },
              },
            })
          }
        >
          <Bot className="h-3 w-3" aria-hidden="true" />
          Ask Operator
        </Button>
      </div>

      {isExpanded ? (
        <div className="border-t border-border/60 bg-background/45 px-2.5 py-2">
          {isLoading ? (
            <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              Loading finding details…
            </p>
          ) : error ? (
            <p role="alert" className="text-[10px] text-destructive">
              Finding details could not be loaded.{' '}
              <Link
                to={`/findings?findingId=${encodeURIComponent(finding.id)}`}
                className="font-medium underline underline-offset-2"
              >
                Open the full finding
              </Link>{' '}
              to retry.
            </p>
          ) : detail ? (
            <FindingInlineDetails
              finding={detail}
              triageAction={triageAction}
              disabled={disabled}
              onCommand={onCommand}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function FindingInlineDetails({
  finding,
  triageAction,
  disabled,
  onCommand,
}: {
  finding: FindingDetailResponse;
  triageAction: OperatorActionView | null;
  disabled: boolean;
  onCommand: OperatorRunCommandHandler;
}) {
  const statusResult = FindingTriageStatusSchema.safeParse(finding.triage?.status ?? 'new');
  const status = statusResult.success ? statusResult.data : 'new';
  const description = readFindingText(finding.raw, ['description']);
  const remediation = readFindingText(finding.raw, ['remediation', 'recommendation', 'solution']);
  const evidence = formatFindingEvidence(finding.raw.evidence);
  const membersQuery = useOrgMembersQuery();
  const assigneeUserId = finding.triage?.assigneeUserId ?? null;
  const assigneeName = assigneeUserId
    ? (membersQuery.data?.members.find((member) => member.userId === assigneeUserId)?.displayName ??
      assigneeUserId)
    : 'Unassigned';
  const notes = finding.triage?.notes ?? null;
  const [isEditingTriage, setIsEditingTriage] = useState(false);
  const [triageActionIdBeforeSubmission, setTriageActionIdBeforeSubmission] = useState<
    string | null
  >(null);
  const [hasSubmittedTriage, setHasSubmittedTriage] = useState(false);
  const submittedTriageAction =
    hasSubmittedTriage && triageAction?.id !== triageActionIdBeforeSubmission ? triageAction : null;
  const triageSubmissionLocked =
    hasSubmittedTriage &&
    (submittedTriageAction === null ||
      (submittedTriageAction.status !== 'failed' && submittedTriageAction.status !== 'rejected'));

  useEffect(() => {
    if (
      isEditingTriage &&
      submittedTriageAction &&
      findingMatchesTriageAction(finding, submittedTriageAction)
    ) {
      setIsEditingTriage(false);
    }
  }, [finding, isEditingTriage, submittedTriageAction]);

  return (
    <div className="space-y-2">
      <dl className="grid gap-1.5 text-[10px] sm:grid-cols-3">
        {[
          ['Asset', finding.asset_key ?? 'Unknown'],
          ['Status', status.split('_').join(' ')],
          ['Assignee', assigneeName],
          ['Source', finding.workflow_name ?? finding.component_id ?? 'Unknown'],
        ].map(([label, value]) => (
          <div
            key={label}
            className="min-w-0 rounded border border-border/50 bg-card/40 px-2 py-1.5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="truncate font-medium capitalize text-foreground" title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {description ? <FindingDetailText label="Description" value={description} /> : null}
      {evidence ? <FindingDetailText label="Evidence" value={evidence} mono /> : null}
      {remediation ? <FindingDetailText label="Remediation" value={remediation} /> : null}
      {notes ? <FindingDetailText label="Notes" value={notes} /> : null}

      {triageAction ? <OperatorFindingTriageFeedback action={triageAction} /> : null}

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <Button asChild type="button" size="sm" variant="outline" className="h-6 gap-1 text-[10px]">
          <Link to={`/findings?findingId=${encodeURIComponent(finding.id)}`}>
            Open finding
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </Button>
        {!isEditingTriage ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 text-[10px]"
            disabled={disabled}
            onClick={() => {
              setTriageActionIdBeforeSubmission(null);
              setHasSubmittedTriage(false);
              setIsEditingTriage(true);
            }}
          >
            Edit triage
          </Button>
        ) : null}
      </div>
      {isEditingTriage ? (
        <OperatorFindingTriageEditor
          finding={finding}
          action={triageAction}
          disabled={disabled}
          submissionLocked={triageSubmissionLocked}
          onCancel={() => setIsEditingTriage(false)}
          onCommand={async (request) => {
            setTriageActionIdBeforeSubmission(triageAction?.id ?? null);
            setHasSubmittedTriage(true);
            try {
              const created = await onCommand(request);
              if (created !== false) return undefined;
            } catch {
              // The page reports the turn-creation error; preserve this local draft for retry.
            }
            setTriageActionIdBeforeSubmission(null);
            setHasSubmittedTriage(false);
            return undefined;
          }}
        />
      ) : null}
    </div>
  );
}

function findLatestFindingTriageAction(
  actions: OperatorActionView[],
  findingId: string,
): OperatorActionView | null {
  let latest: OperatorActionView | null = null;
  for (const action of actions) {
    if (action.commandName !== 'update_finding_triage') continue;
    const input = OperatorUpdateFindingTriageInputSchema.safeParse(action.arguments);
    if (input.success && input.data.findingId === findingId) latest = action;
  }
  return latest;
}

function findingMatchesTriageAction(
  finding: FindingDetailResponse,
  action: OperatorActionView | null,
): boolean {
  if (!action || action.status !== 'succeeded') return false;
  const input = OperatorUpdateFindingTriageInputSchema.safeParse(action.arguments);
  if (!input.success || input.data.findingId !== finding.id) return false;

  const currentStatus = FindingTriageStatusSchema.safeParse(finding.triage?.status ?? 'new');
  if (
    input.data.status !== undefined &&
    input.data.status !== (currentStatus.success ? currentStatus.data : 'new')
  ) {
    return false;
  }
  if (
    input.data.assigneeUserId !== undefined &&
    input.data.assigneeUserId !== (finding.triage?.assigneeUserId ?? null)
  ) {
    return false;
  }
  if (input.data.notes !== undefined && input.data.notes !== (finding.triage?.notes ?? null)) {
    return false;
  }
  return (
    input.data.severityOverride === undefined ||
    input.data.severityOverride === (finding.triage?.severityOverride ?? null)
  );
}

function FindingDetailText({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="space-y-0.5 text-[10px]">
      <span className="font-medium text-muted-foreground">{label}</span>
      <p
        className={`max-h-28 overflow-auto whitespace-pre-wrap break-words text-foreground ${mono ? 'font-mono' : ''}`}
      >
        {value}
      </p>
    </div>
  );
}

function readFindingText(raw: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
}

function formatFindingEvidence(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const rendered = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  if (!rendered) return null;
  return rendered.length > 800 ? `${rendered.slice(0, 800)}…` : rendered;
}

function SeverityBreakdown({
  counts,
  selectedSeverity,
  onSelect,
}: {
  counts: { severity: string; count: number }[];
  selectedSeverity: RunSeverityFilter | null;
  onSelect: (severity: RunSeverityFilter) => void;
}) {
  const countsBySeverity = new Map(counts.map(({ severity, count }) => [severity, count]));
  const unratedCount = countsBySeverity.get('none') ?? 0;

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Finding severity breakdown">
      {RUN_SEVERITY_LEVELS.map(({ key, label }) => {
        const count = countsBySeverity.get(key) ?? 0;
        return (
          <SeverityCount
            key={key}
            severity={key}
            label={label}
            count={count}
            selected={selectedSeverity === key}
            onSelect={() => onSelect(key)}
          />
        );
      })}
      {unratedCount > 0 ? (
        <SeverityCount
          severity="none"
          label="Unrated"
          count={unratedCount}
          selected={selectedSeverity === 'none'}
          onSelect={() => onSelect('none')}
        />
      ) : null}
    </div>
  );
}

function SeverityCount({
  severity,
  label,
  count,
  selected,
  onSelect,
}: {
  severity: string;
  label: string;
  count: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`inline-flex h-6 items-center gap-1.5 rounded border px-2 text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 ${
        selected
          ? 'border-primary/60 bg-primary/10 text-foreground'
          : 'border-border/60 bg-card/40 hover:bg-muted/60'
      }`}
      aria-label={`${selected ? 'Clear' : 'Filter by'} ${label}: ${count} ${count === 1 ? 'finding' : 'findings'}`}
      aria-pressed={selected}
      disabled={count === 0}
      onClick={onSelect}
    >
      <span
        className={`h-2 w-2 rounded-full ${getSeverityBackgroundClass(severity)}`}
        aria-hidden="true"
      />
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-semibold text-foreground">{count}</span>
    </button>
  );
}

function EvidenceMetric({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded border border-border/60 bg-card/40 px-2 py-1.5">
      <span className="block text-[10px] text-muted-foreground">{label}</span>
      <span className="mt-0.5 block font-mono text-xs font-semibold text-foreground">{value}</span>
    </div>
  );
}

function ArtifactResultRow({
  artifact,
  disabled,
  downloading,
  onDownload,
}: {
  artifact: ArtifactMetadata;
  disabled: boolean;
  downloading: boolean;
  onDownload: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded border border-border/60 bg-card/40 px-2 py-1.5">
      {artifact.mimeType.startsWith('text/') || artifact.mimeType.includes('json') ? (
        <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      ) : (
        <Archive className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-medium" title={artifact.name}>
          {artifact.name}
        </span>
        <span className="block truncate text-[10px] text-muted-foreground">
          {artifact.componentRef} · {artifact.mimeType}
        </span>
      </span>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-6 gap-1 px-1.5 text-[10px]"
        disabled={disabled || downloading}
        onClick={onDownload}
        aria-label={`Download ${artifact.name}`}
      >
        {downloading ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="h-3 w-3" aria-hidden="true" />
        )}
        Download
      </Button>
    </div>
  );
}
