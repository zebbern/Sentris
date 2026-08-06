import {
  OperatorRunFindingSummarySchema,
  OperatorRunInspectionResultSchema,
  type ArtifactMetadata,
} from '@sentris/shared';
import {
  Archive,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SeverityBadge } from '@/features/findings/SeverityBadge';
import { useDownloadArtifact, useRunArtifacts } from '@/hooks/queries/useArtifactQueries';
import { getSeverityBackgroundClass } from '@/lib/severityStyles';

import type { OperatorRunCommandRequest } from './OperatorRunActivity';

interface OperatorRunEvidenceCardProps {
  runId: string;
  result: unknown;
  disabled: boolean;
  onCommand: (request: OperatorRunCommandRequest) => void;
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
  disabled,
  onCommand,
}: OperatorRunEvidenceCardProps) {
  const [selectedSeverity, setSelectedSeverity] = useState<RunSeverityFilter | null>(null);
  const [showAllFindings, setShowAllFindings] = useState(false);
  const inspection = OperatorRunInspectionResultSchema.safeParse(result);
  const recordedArtifacts =
    inspection.success && inspection.data.diagnostics?.artifacts?.availability === 'available'
      ? inspection.data.diagnostics.artifacts.items
      : undefined;
  const artifactsQuery = useRunArtifacts(recordedArtifacts === undefined ? runId : undefined);
  const downloadArtifact = useDownloadArtifact();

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
            visibleFindingItems.map((finding) => (
              <div
                key={finding.id}
                className="flex flex-wrap items-center gap-2 rounded border border-border/60 bg-card/40 px-2 py-1.5"
              >
                <SeverityBadge severity={finding.severity} />
                <Link
                  to={`/findings?findingId=${encodeURIComponent(finding.id)}`}
                  className="min-w-0 flex-1 truncate text-[11px] font-medium hover:text-primary"
                  title={finding.name ?? finding.id}
                >
                  {finding.name ?? finding.id}
                </Link>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 gap-1 px-1.5 text-[10px]"
                  disabled={disabled}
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
                  <Search className="h-3 w-3" aria-hidden="true" />
                  Inspect
                </Button>
              </div>
            ))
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
                onClick={() => setShowAllFindings((current) => !current)}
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
