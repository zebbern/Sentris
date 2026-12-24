import {
  FindingTriageStatusSchema,
  OperatorUpdateFindingTriageInputSchema,
  type OperatorActionView,
  type OperatorCommandInputMap,
} from '@sentris/shared';
import { Loader2, Save } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AssigneePicker } from '@/features/findings/AssigneePicker';
import { TRIAGE_STATUS_META, VALID_TRANSITIONS } from '@/features/findings/types';
import type { FindingDetailResponse } from '@/services/api';

import type { OperatorRunCommandHandler } from './OperatorRunActivity';

interface OperatorFindingTriageEditorProps {
  finding: FindingDetailResponse;
  action: OperatorActionView | null;
  disabled: boolean;
  submissionLocked: boolean;
  onCancel: () => void;
  onCommand: OperatorRunCommandHandler;
}

export function OperatorFindingTriageEditor({
  finding,
  action,
  disabled,
  submissionLocked,
  onCancel,
  onCommand,
}: OperatorFindingTriageEditorProps) {
  const currentStatusResult = FindingTriageStatusSchema.safeParse(finding.triage?.status ?? 'new');
  const currentStatus = currentStatusResult.success ? currentStatusResult.data : 'new';
  const currentAssignee = finding.triage?.assigneeUserId ?? null;
  const currentNotes = finding.triage?.notes ?? '';
  const [status, setStatus] = useState(currentStatus);
  const [assigneeUserId, setAssigneeUserId] = useState(currentAssignee);
  const [notes, setNotes] = useState(currentNotes);
  const statusChoices = [currentStatus, ...VALID_TRANSITIONS[currentStatus]];
  const hasChanges =
    status !== currentStatus || assigneeUserId !== currentAssignee || notes !== currentNotes;
  const editingDisabled =
    disabled || submissionLocked || (action ? isUnfinishedAction(action.status) : false);
  const saveDisabled = editingDisabled || !hasChanges;

  const save = () => {
    if (!hasChanges) return;

    const argumentsToSave: OperatorCommandInputMap['update_finding_triage'] = {
      findingId: finding.id,
    };
    if (status !== currentStatus) argumentsToSave.status = status;
    if (assigneeUserId !== currentAssignee) argumentsToSave.assigneeUserId = assigneeUserId;
    if (notes !== currentNotes) argumentsToSave.notes = notes || null;

    onCommand({
      message: `Update triage for finding ${finding.id}`,
      directCommand: {
        commandName: 'update_finding_triage',
        arguments: argumentsToSave,
      },
    });
  };

  return (
    <div className="space-y-2 rounded border border-border/50 bg-card/30 p-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor={`finding-triage-status-${finding.id}`}
            className="text-[10px] font-medium text-muted-foreground"
          >
            Status
          </label>
          <Select
            value={status}
            onValueChange={(value) => setStatus(value as typeof status)}
            disabled={editingDisabled}
          >
            <SelectTrigger
              id={`finding-triage-status-${finding.id}`}
              aria-label="Status"
              className="h-8 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusChoices.map((choice) => (
                <SelectItem key={choice} value={choice}>
                  {TRIAGE_STATUS_META[choice].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <span className="text-[10px] font-medium text-muted-foreground">Assignee</span>
          <AssigneePicker
            value={assigneeUserId}
            onChange={setAssigneeUserId}
            disabled={editingDisabled}
            className="h-8 text-xs"
          />
        </div>
      </div>
      <div className="space-y-1">
        <label
          htmlFor={`finding-triage-notes-${finding.id}`}
          className="text-[10px] font-medium text-muted-foreground"
        >
          Notes
        </label>
        <Textarea
          id={`finding-triage-notes-${finding.id}`}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          disabled={editingDisabled}
          rows={3}
          className="min-h-[60px] text-xs"
        />
      </div>
      <div className="flex justify-end gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 text-[10px]"
          disabled={disabled}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-7 gap-1 text-[10px]"
          disabled={saveDisabled}
          onClick={save}
        >
          {action && isUnfinishedAction(action.status) ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Save className="h-3 w-3" />
          )}
          Save changes
        </Button>
      </div>
    </div>
  );
}

function isUnfinishedAction(status: OperatorActionView['status']): boolean {
  return (
    status === 'proposed' ||
    status === 'pending_approval' ||
    status === 'approved' ||
    status === 'executing'
  );
}

export function OperatorFindingTriageFeedback({ action }: { action: OperatorActionView }) {
  const input = OperatorUpdateFindingTriageInputSchema.safeParse(action.arguments);
  if (!input.success) return null;

  if (isUnfinishedAction(action.status)) {
    return <p className="text-[10px] text-muted-foreground">Updating triage…</p>;
  }
  if (action.status === 'succeeded') {
    return <p className="text-[10px] text-muted-foreground">Triage updated.</p>;
  }
  if (action.status === 'failed') {
    return (
      <p role="alert" className="text-[10px] text-destructive">
        Triage update failed: {action.error ?? 'Unknown error'}
      </p>
    );
  }
  if (action.status === 'rejected') {
    return <p className="text-[10px] text-muted-foreground">Triage update was not approved.</p>;
  }
  return null;
}
