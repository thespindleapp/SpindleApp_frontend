import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import {
  correctionPayload,
  fieldLabel,
  formatFactValue,
  formatFieldValue,
  isActionableConfirmationStatus,
  revisionLabel,
  showResolvedProposalEvidence,
  showStatusTag,
  statusLabel,
} from '../lib/format';
import type { FieldRevision, StyleFieldView } from '../types';

function evidenceText(evidence: unknown) {
  if (!evidence || typeof evidence !== 'object') return null;
  const text = (evidence as { text?: unknown }).text;
  return typeof text === 'string' ? text : null;
}

export function FieldBlock({
  field,
  revisions,
  onChanged,
  compact = false,
  currency = null,
}: {
  field: StyleFieldView;
  revisions: FieldRevision[];
  onChanged: () => void;
  compact?: boolean;
  currency?: StyleFieldView | null;
}) {
  const [correcting, setCorrecting] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkedValue, setCheckedValue] = useState<unknown>(undefined);
  const [checked, setChecked] = useState(false);

  const evidence = evidenceText(field.evidence);
  const showValue = (value: unknown) => formatFactValue(field.field, value, field.field === 'costFob' ? currency : undefined);
  const canAct = !checked && Boolean(field.confirmationId) && isActionableConfirmationStatus(field.confirmationStatus);
  const checkedLabel = showValue(checked ? checkedValue : (field.confirmedValue ?? field.displayValue));
  const needsReview = field.confirmationStatus === 'NEEDS_REVIEW';
  const showEvidence = showResolvedProposalEvidence(field);

  function alreadySettled(err: unknown) {
    return err instanceof Error && /already been resolved/i.test(err.message);
  }

  async function run(action: () => Promise<unknown>, shown?: unknown, markChecked = true) {
    if (!field.confirmationId) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      setCorrecting(false);
      if (markChecked) {
        setChecked(true);
        setCheckedValue(shown ?? field.proposedValue ?? field.confirmedValue ?? field.displayValue);
      }
      onChanged();
    } catch (err) {
      if (alreadySettled(err)) {
        setCorrecting(false);
        onChanged();
        return;
      }
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  function startEdit() {
    setCorrecting(!correcting);
    setDraft(
      showValue(field.confirmationStatus === 'NEEDS_REVIEW' ? field.confirmedValue : field.proposedValue),
    );
  }

  const editControls = correcting ? (
    <div className={compact ? 'correct-input-box' : 'actions'}>
      <input
        className={compact ? undefined : 'inline-input'}
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-label={`Edit ${field.field}`}
        placeholder="Enter value..."
      />
      <button
        className={compact ? 'btn btn-primary btn-sm' : 'btn btn-accent'}
        type="button"
        disabled={busy || !draft.trim()}
        onClick={() => void run(() => api.confirm(field.confirmationId!, correctionPayload(field.field, draft)))}
      >
        Save edit
      </button>
    </div>
  ) : null;

  if (compact) {
    return (
      <div className="confirm-row">
        <div className="what">
          <b>{fieldLabel(field.field)}</b> —{' '}
          {checked || field.confirmationStatus === 'CONFIRMED' ? (
            <span className="to" role="status">
              Checked {checkedLabel}
            </span>
          ) : needsReview ? (
            <>
              {showValue(field.confirmedValue)} checked →{' '}
              <span className="to">{showValue(field.proposedValue)} from email</span>
            </>
          ) : (
            <span className="to">From email {showValue(field.proposedValue ?? field.displayValue)}</span>
          )}
          {showEvidence && (evidence || field.emailId) ? (
            <div className="evidence">
              {evidence ? `"${evidence}"` : ''}
              {field.emailId ? (
                <span>
                  {' · '}
                  <Link to={`/emails/${field.emailId}`}>{field.sourceSubject ?? 'Source email'}</Link>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {canAct ? <div className="confirm-actions">
          {needsReview ? (
            <>
              <button
                className="btn btn-keep"
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.keep(field.confirmationId!), field.confirmedValue)}
              >
                Looks right {showValue(field.confirmedValue)}
              </button>
              <button
                className="btn btn-accept"
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.confirm(field.confirmationId!, field.proposedValue), field.proposedValue)}
              >
                Looks right {showValue(field.proposedValue)}
              </button>
            </>
          ) : (
            <button
              className="btn btn-primary"
              type="button"
              disabled={busy}
              onClick={() => void run(() => api.confirm(field.confirmationId!))}
            >
              Looks right
            </button>
          )}

          <button className="btn btn-secondary" type="button" disabled={busy} onClick={startEdit}>
            Edit
          </button>

          {!needsReview ? (
            <button
              className="btn btn-ghost"
              type="button"
              disabled={busy}
              onClick={() => void run(() => api.reject(field.confirmationId!), undefined, false)}
            >
              Not right
            </button>
          ) : null}
        </div> : null}

        {canAct ? editControls : null}
        {error ? <div className="error">{error}</div> : null}
      </div>
    );
  }

  return (
    <div className="sc-row">
      <div className="l">{fieldLabel(field.field)}</div>
      <div>
        {checked || field.confirmationStatus === 'CONFIRMED' ? (
          <div role="status">
            Checked <strong>{checkedLabel}</strong>
          </div>
        ) : needsReview ? (
          <>
            <div>
              Checked: <strong>{showValue(field.confirmedValue)}</strong>
            </div>
            <div>
              New from email: <em>{showValue(field.proposedValue)}</em>
            </div>
          </>
        ) : field.confirmationStatus === 'REJECTED' ? (
          <div>Dismissed: {showValue(field.proposedValue)}</div>
        ) : (
          <div>
            From email: <em>{showValue(field.proposedValue ?? field.displayValue)}</em>
          </div>
        )}

        {!checked && showStatusTag(field.confirmationStatus) ? (
          <span
            className={`chip ${
              field.confirmationStatus === 'NEEDS_REVIEW'
                ? 'chip-review'
                : field.confirmationStatus === 'REJECTED'
                  ? 'chip-rejected'
                  : 'chip-proposed'
            }`}
          >
            {statusLabel(field.confirmationStatus)}
          </span>
        ) : null}

        {canAct ? (
          <div className="actions">
            {needsReview ? (
              <>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => api.keep(field.confirmationId!), field.confirmedValue)}
                >
                  Looks right {showValue(field.confirmedValue)}
                </button>
                <button
                  className="btn btn-accent"
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => api.confirm(field.confirmationId!, field.proposedValue), field.proposedValue)}
                >
                  Looks right {showValue(field.proposedValue)}
                </button>
              </>
            ) : (
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.confirm(field.confirmationId!))}
              >
                Looks right
              </button>
            )}
            <button
              className="btn btn-secondary"
              type="button"
              disabled={busy}
              onClick={() => {
                setCorrecting(true);
                setDraft(
                  formatFieldValue(
                    field.confirmationStatus === 'NEEDS_REVIEW' ? field.confirmedValue : field.proposedValue,
                  ),
                );
              }}
            >
              Edit
            </button>
            {!needsReview ? (
              <button
                className="btn btn-ghost"
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.reject(field.confirmationId!), undefined, false)}
              >
                Not right
              </button>
            ) : null}
          </div>
        ) : null}

        {editControls}
        {error ? <div className="error">{error}</div> : null}

        {showEvidence && (evidence || field.emailId) ? (
          <div className="evidence">
            {evidence ? <div>“{evidence}”</div> : null}
            {field.emailId ? (
              <div>
                Source{' '}
                {field.sourceSubject ? (
                  <Link to={`/emails/${field.emailId}`}>{field.sourceSubject}</Link>
                ) : (
                  <Link to={`/emails/${field.emailId}`}>open email</Link>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {revisions.length > 0 ? (
          <div className="evidence">
            {revisions.map((revision) => (
              <div key={revision.id}>
                {showValue(revision.newValue)} · {revisionLabel(revision)} ·{' '}
                {new Date(revision.createdAt).toLocaleDateString()}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
