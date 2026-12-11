import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { api } from '../api';
import { fieldLabel } from '../lib/format';
import {
  RANGE_IMPORT_FIELDS,
  RANGE_IMPORT_MAX_ROWS,
  acceptedRangeSheet,
  changingRows,
  displayImportValue,
  mappingIssue,
  mappingPayload,
  rangeImportFieldLabel,
  readImportFailure,
  readinessMessage,
  type RangeImportColumn,
  type RangeImportCommitResult,
  type RangeImportDateOrder,
  type RangeImportDraft,
  type RangeImportField,
  type RangeImportPreview,
} from '../lib/range-import';

const STEPS = ['Choose', 'Match columns', 'Preview', 'Done'] as const;
type Step = (typeof STEPS)[number];
const PHONE_QUERY = '(max-width: 720px)';

type Props = {
  open: boolean;
  onClose: () => void;
  onCommitted: () => void;
};

export function RangeImportModal({ open, onClose, onCommitted }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [step, setStep] = useState<Step>('Choose');
  const [draft, setDraft] = useState<RangeImportDraft | null>(null);
  const [columns, setColumns] = useState<RangeImportColumn[]>([]);
  const [dateOrder, setDateOrder] = useState<RangeImportDateOrder | null>(null);
  const [preview, setPreview] = useState<RangeImportPreview | null>(null);
  const [result, setResult] = useState<RangeImportCommitResult | null>(null);
  const [paste, setPaste] = useState('');
  const [filename, setFilename] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abandon, setAbandon] = useState(false);
  const [phone, setPhone] = useState(false);
  const [retryCommit, setRetryCommit] = useState(false);

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = dialogRef.current;
    node?.focus();
    return () => returnFocus.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(PHONE_QUERY);
    const apply = () => setPhone(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [open]);

  function reset() {
    setStep('Choose');
    setDraft(null);
    setColumns([]);
    setDateOrder(null);
    setPreview(null);
    setResult(null);
    setPaste('');
    setFilename(null);
    setBusy(null);
    setError(null);
    setAbandon(false);
    setRetryCommit(false);
  }

  function requestClose() {
    if (busy) return;
    if (draft && step !== 'Done') {
      setAbandon(true);
      return;
    }
    reset();
    onClose();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (abandon) {
        setAbandon(false);
        return;
      }
      requestClose();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const items = focusable(dialogRef.current);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function fail(err: unknown) {
    const failure = readImportFailure(err);
    if (failure.status === 410) {
      setError(failure.message || 'This import draft has expired. Upload the sheet again.');
      setDraft(null);
      setPreview(null);
      setStep('Choose');
      return;
    }
    setError(failure.message);
    return failure;
  }

  async function acceptFile(file: File) {
    const local = acceptedRangeSheet(file);
    if (local) {
      setError(local);
      setFilename(file.name);
      return;
    }
    setBusy('Reading the sheet…');
    setError(null);
    setFilename(file.name);
    try {
      const next = await api.createRangeImportFromFile(file);
      rememberDraft(next);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  async function acceptPaste() {
    const text = paste.trim();
    if (!text) {
      setError('Paste the rows from your range sheet.');
      return;
    }
    setBusy('Reading the sheet…');
    setError(null);
    setFilename('Pasted rows');
    try {
      const next = await api.createRangeImportFromPaste(text);
      rememberDraft(next);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  function rememberDraft(next: RangeImportDraft) {
    setDraft(next);
    setColumns(next.columns);
    setDateOrder(next.dateOrder);
    setPreview(null);
    setResult(null);
    setStep('Match columns');
    setError(next.errors[0]?.message ?? null);
  }

  function setColumnField(index: number, field: string | null) {
    setColumns((current) =>
      current.map((column) =>
        column.index === index ? { ...column, field: field as RangeImportField | null } : column,
      ),
    );
    setError(null);
  }

  async function saveMapping() {
    if (!draft) return;
    const issue = mappingIssue(columns, draft.dateChoiceRequired, dateOrder);
    if (issue) {
      setError(issue);
      return;
    }
    setBusy('Saving the mapping…');
    setError(null);
    try {
      const saved = await api.updateRangeImport(draft.id, mappingPayload(columns, dateOrder));
      setDraft(saved);
      setColumns(saved.columns);
      setDateOrder(saved.dateOrder);
      if (!saved.canProceed) {
        setError(saved.errors[0]?.message ?? 'Choose a column mapping.');
        return;
      }
      setBusy('Checking the sheet…');
      const next = await api.previewRangeImport(saved.id);
      setPreview(next);
      setStep('Preview');
    } catch (err) {
      const failure = fail(err);
      if (failure?.status === 409 && draft) {
        try {
          setPreview(await api.previewRangeImport(draft.id));
          setStep('Preview');
        } catch {
          // The stale message stays on the mapping step.
        }
      }
    } finally {
      setBusy(null);
    }
  }

  async function chooseDuplicate(
    groupId: string,
    action: { type: 'use-row'; rowNumber: number } | { type: 'skip-all' },
  ) {
    if (!draft || busy) return;
    setBusy('Saving your choice…');
    setError(null);
    try {
      setPreview(await api.decideRangeImportDuplicate(draft.id, { groupId, action }));
    } catch (err) {
      await recover(err);
    } finally {
      setBusy(null);
    }
  }

  async function chooseConflict(
    input: { styleId: string; field: string; rowNumber: number; choice: 'keep-existing' | 'use-spreadsheet' },
  ) {
    if (!draft || busy) return;
    setBusy('Saving your choice…');
    setError(null);
    try {
      setPreview(await api.decideRangeImportConflict(draft.id, input));
    } catch (err) {
      await recover(err);
    } finally {
      setBusy(null);
    }
  }

  async function recover(err: unknown) {
    const failure = fail(err);
    if ((failure?.status === 409 || failure?.status === 422) && draft) {
      try {
        setPreview(await api.previewRangeImport(draft.id));
      } catch {
        // Keep the error from the decision.
      }
    }
  }

  async function commit() {
    if (!draft || !preview?.readyToCommit || !preview.previewToken || busy) return;
    const reviewedToken = preview.previewToken;
    setBusy('Importing…');
    setError(null);
    try {
      const saved = await api.commitRangeImport(draft.id, reviewedToken);
      setRetryCommit(false);
      setResult(saved);
      setStep('Done');
      onCommitted();
    } catch (err) {
      const failure = fail(err);
      const stale = failure?.status === 409 && failure.code === 'RANGE_IMPORT_STALE';
      setRetryCommit(!stale && (failure?.network === true || failure?.status === 0));
      if (stale) {
        setError('The sheet or the styles changed after you reviewed this preview. Review the sheet again before importing.');
      }
      if ((failure?.status === 409 || failure?.status === 422) && draft) {
        try {
          setPreview(await api.previewRangeImport(draft.id));
        } catch {
          // The review message stays visible.
        }
      }
    } finally {
      setBusy(null);
    }
  }

  if (!open) return null;

  const issue = draft ? mappingIssue(columns, draft.dateChoiceRequired, dateOrder) : null;
  const taken = new Set(columns.map((column) => column.field).filter((field): field is RangeImportField => field != null));

  return (
    <div className="import-backdrop" onMouseDown={() => requestClose()}>
      <div
        ref={dialogRef}
        className={`import-modal ${phone ? 'is-phone' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <header className="import-head">
          <h2 id={titleId} className="serif">
            Import your range sheet
          </h2>
          <div className="import-head-side">
            <ol className="import-steps">
              {STEPS.map((name, index) => {
                const current = STEPS.indexOf(step);
                const state = index < current ? 'done' : index === current ? 'current' : 'upcoming';
                return (
                  <li key={name} data-state={state} aria-current={name === step ? 'step' : undefined}>
                    <span className="import-step-dot" aria-hidden="true" />
                    {name}
                  </li>
                );
              })}
            </ol>
            <button className="import-close" type="button" aria-label="Close" onClick={requestClose} disabled={busy != null}>
              ×
            </button>
          </div>
        </header>
        <div className="import-body">
        {busy ? <p className="import-status">{busy}</p> : null}
        {error ? <p className="error">{error}</p> : null}

        {step === 'Choose' ? (
          <ChooseStep
            filename={filename}
            paste={paste}
            busy={busy != null}
            onPaste={setPaste}
            onFile={(file) => void acceptFile(file)}
            onSubmitPaste={() => void acceptPaste()}
          />
        ) : null}

        {step === 'Match columns' && draft ? (
          <section className="import-step" aria-label="Match columns">
            <div className="import-fileline">
              <p>
                <span className="import-badge">{draft.format === 'csv' ? 'CSV' : draft.format === 'paste' ? 'PASTE' : 'XLSX'}</span>
                {draft.filename}
                <span className="muted">
                  · {draft.rowCount} {draft.rowCount === 1 ? 'row' : 'rows'}
                  {draft.worksheetName ? ` · sheet “${draft.worksheetName}”` : ''}
                </span>
              </p>
              <button className="import-textlink" type="button" disabled={busy != null} onClick={() => setStep('Choose')}>
                Choose another file
              </button>
            </div>
            <p className="import-lead">
              Spindle guessed what each column holds. Change any that are wrong. Only style number is needed.
            </p>
            <div className="import-columns">
              <div className="import-colhead">
                <span>Your column</span>
                <span>First rows</span>
                <span>Spindle field</span>
                <span />
              </div>
              {columns.map((column) => {
                const label = column.header || `Column ${column.index + 1}`;
                const guessed = column.field != null && column.field === column.suggestedField;
                const changed = column.field != null && column.suggestedField != null && column.field !== column.suggestedField;
                return (
                  <div className="import-colrow" key={column.index}>
                    <strong>{label}</strong>
                    <div>
                      <p>{column.samples.slice(0, 3).join(' · ') || '—'}</p>
                      {column.suggestedField ? (
                        <p className="sr-only">Suggested {rangeImportFieldLabel(column.suggestedField)}</p>
                      ) : null}
                      {column.skipped ? <p className="muted">Notes stay off the style.</p> : null}
                      {column.held ? (
                        <p className="muted">
                          {rangeImportFieldLabel(column.suggestedField ?? 'drop')} is recognised and is not stored on a style.
                        </p>
                      ) : null}
                      {column.duplicateHeader ? <p className="muted">This header appears more than once.</p> : null}
                    </div>
                    <label>
                      <span className="sr-only">Map {label}</span>
                      <select
                        aria-label={`Map ${label}`}
                        value={column.field ?? ''}
                        disabled={busy != null}
                        onChange={(event) => setColumnField(column.index, event.target.value || null)}
                      >
                        <option value="">Don&apos;t import</option>
                        {RANGE_IMPORT_FIELDS.map((field) => (
                          <option key={field} value={field} disabled={taken.has(field) && column.field !== field}>
                            {rangeImportFieldLabel(field)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className={changed ? 'import-tag is-changed' : 'import-tag'}>
                      {changed ? 'Changed by you' : guessed ? 'Guessed' : ''}
                    </span>
                  </div>
                );
              })}
            </div>
            {draft.dateChoiceRequired ? (
              <fieldset className="import-dates">
                <legend>These dates can be read two ways</legend>
                {draft.dates
                  .filter((column) => column.ambiguous)
                  .flatMap((column) => column.samples.filter((sample) => sample.ambiguous))
                  .slice(0, 3)
                  .map((sample) => (
                    <p key={`${sample.rowNumber}-${sample.raw}`}>
                      {sample.raw}: day first {sample.dayFirst ?? '—'}, month first {sample.monthFirst ?? '—'}
                    </p>
                  ))}
                <label>
                  <input
                    type="radio"
                    name="date-order"
                    value="day-first"
                    checked={dateOrder === 'day-first'}
                    onChange={() => setDateOrder('day-first')}
                  />
                  Day first
                </label>
                <label>
                  <input
                    type="radio"
                    name="date-order"
                    value="month-first"
                    checked={dateOrder === 'month-first'}
                    onChange={() => setDateOrder('month-first')}
                  />
                  Month first
                </label>
              </fieldset>
            ) : null}
          </section>
        ) : null}

        {step === 'Preview' && preview ? (
          <PreviewStep
            preview={preview}
            busy={busy != null}
            onDuplicate={(groupId, action) => void chooseDuplicate(groupId, action)}
            onConflict={(input) => void chooseConflict(input)}
          />
        ) : null}

        {step === 'Done' && result ? <DoneStep result={result} /> : null}
        </div>
        <footer className="import-foot">
          <p>
            {step === 'Choose' ? `XLSX or CSV · up to 20 MB and ${RANGE_IMPORT_MAX_ROWS.toLocaleString('en-GB')} style rows` : null}
            {step === 'Match columns' && draft
              ? `${columns.filter((column) => column.field).length} of ${columns.length} columns will be imported`
              : null}
            {step === 'Preview' ? 'Skipped rows are listed in the result, so you can fix and import them later.' : null}
            {step === 'Done' ? 'You can import again at any time. Styles are matched by number, so nothing is doubled.' : null}
          </p>
          <div className="import-actions">
            {step === 'Choose' ? (
              <button className="btn btn-secondary" type="button" disabled={busy != null} onClick={requestClose}>
                Cancel
              </button>
            ) : null}
            {step === 'Match columns' ? (
              <>
                <button className="btn btn-secondary" type="button" disabled={busy != null} onClick={() => setStep('Choose')}>
                  Back
                </button>
                <button className="btn btn-primary" type="button" disabled={busy != null || issue != null} onClick={() => void saveMapping()}>
                  Preview
                </button>
              </>
            ) : null}
            {step === 'Preview' && preview ? (
              <>
                <button className="btn btn-secondary" type="button" disabled={busy != null} onClick={() => setStep('Match columns')}>
                  Back
                </button>
                <button className="btn btn-primary" type="button" disabled={busy != null || !preview.readyToCommit} onClick={() => void commit()}>
                  {retryCommit ? 'Try the import again' : 'Import styles'}
                </button>
              </>
            ) : null}
            {step === 'Done' ? (
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  reset();
                  onClose();
                }}
              >
                Back to the board
              </button>
            ) : null}
          </div>
        </footer>

        {abandon ? (
          <div className="import-abandon" role="alertdialog" aria-labelledby="import-abandon-title">
            <h3 id="import-abandon-title">Leave this import?</h3>
            <p>Nothing has been written to the board. You can choose the sheet again later.</p>
            <div className="import-actions">
              <button className="btn btn-secondary" type="button" onClick={() => setAbandon(false)}>
                Keep importing
              </button>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  reset();
                  onClose();
                }}
              >
                Leave import
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ChooseStep({
  filename,
  paste,
  busy,
  onPaste,
  onFile,
  onSubmitPaste,
}: {
  filename: string | null;
  paste: string;
  busy: boolean;
  onPaste: (value: string) => void;
  onFile: (file: File) => void;
  onSubmitPaste: () => void;
}) {
  const inputId = useId();
  return (
    <section className="import-step" aria-label="Choose a sheet">
      <div className="import-choose">
        <label
          className="import-drop"
          htmlFor={inputId}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) onFile(file);
          }}
        >
          <span className="import-badges">
            <span className="import-badge is-xlsx">XLSX</span>
            <span className="import-badge">CSV</span>
          </span>
          <strong>Drop your range sheet here</strong>
          <span className="btn btn-primary">Choose a file</span>
          <span className="muted">One sheet per import. The first row should be column names.</span>
          <input
            id={inputId}
            aria-label="Range sheet file"
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onFile(file);
              event.target.value = '';
            }}
          />
        </label>
        <div className="import-paste">
          <span className="import-kicker">Or paste from Excel</span>
          <label>
            <span className="sr-only">Paste spreadsheet data</span>
            <textarea
              value={paste}
              disabled={busy}
              placeholder={'Select the rows in Excel, copy, and paste here.\nStyle #  Description  Factory  Colour  Units …'}
              onChange={(event) => onPaste(event.target.value)}
              rows={8}
            />
          </label>
          <button className="btn btn-secondary" type="button" disabled={busy || paste.trim().length === 0} onClick={onSubmitPaste}>
            Continue
          </button>
        </div>
      </div>
      {filename ? <p className="muted">Selected file: {filename}</p> : null}
      <div className="import-note">
        <p>
          Spindle matches each row to a style by its style number. Styles that already exist, for example from emails, are updated. The rest are added.
        </p>
        <p className="muted">This is for your range sheet only. To bring in past supplier emails, forward them to your Spindle address.</p>
      </div>
    </section>
  );
}

function PreviewStep({
  preview,
  busy,
  onDuplicate,
  onConflict,
}: {
  preview: RangeImportPreview;
  busy: boolean;
  onDuplicate: (groupId: string, action: { type: 'use-row'; rowNumber: number } | { type: 'skip-all' }) => void;
  onConflict: (input: { styleId: string; field: string; rowNumber: number; choice: 'keep-existing' | 'use-spreadsheet' }) => void;
}) {
  const changes = changingRows(preview);
  const blocked = readinessMessage(preview);
  return (
    <section className="import-step" aria-label="Preview">
      <div className="import-summary">
        <p className="serif">{preview.summary.validStyles} styles.</p>
        <p>
          {preview.summary.existingWithChanges} already exist and will be updated. {preview.summary.newStyles} are new.
          {preview.summary.newFactoryNames.length > 0
            ? ` ${preview.summary.newFactoryNames.length} new ${preview.summary.newFactoryNames.length === 1 ? 'factory' : 'factories'}.`
            : ''}
          {preview.summary.problemRows > 0
            ? ` ${preview.summary.problemRows} ${preview.summary.problemRows === 1 ? 'row has' : 'rows have'} problems.`
            : ''}
        </p>
      </div>
      <p className={preview.readyToCommit ? 'import-ready' : 'import-blocked'}>
        {preview.readyToCommit ? 'Ready to import.' : blocked}
      </p>
      {preview.summary.newFactoryNames.length > 0 ? (
        <div className="import-fact">
          <span>New names from the Factory column</span>
          <strong>{preview.summary.newFactoryNames.join(', ')}</strong>
        </div>
      ) : null}
      {preview.duplicates.length > 0 ? (
        <div>
          <h3>Duplicate rows</h3>
          {preview.duplicates.map((group) => (
            <article key={group.id} className="import-card">
              <header>
                <strong>{group.styleNumber}</strong>
                <span>
                  {group.identical ? 'Identical rows' : 'These rows disagree'}
                  {group.match.type === 'ambiguous' ? ' · matches more than one style, so they can only be skipped' : ''}
                  {group.match.type === 'existing' ? ` · ${group.match.styleNumber}` : ''}
                </span>
              </header>
              {group.resolution.source === 'proposed' && group.resolution.selectedRowNumber ? (
                <p>Suggested row {group.resolution.selectedRowNumber}. Identical rows use the earliest one unless you skip them.</p>
              ) : null}
              <ul>
                {group.rows.map((row) => {
                  const skipped = group.resolution.skippedRowNumbers.includes(row.rowNumber);
                  const selected = group.resolution.selectedRowNumber === row.rowNumber;
                  return (
                    <li key={row.rowNumber}>
                      Row {row.rowNumber}
                      {selected ? ' · selected' : ''}
                      {skipped ? ' · will be skipped' : ''}
                      {row.values.map((value) => ` · ${value.header} ${displayImportValue(value.value)}`).join('')}
                    </li>
                  );
                })}
              </ul>
              <div className="import-actions">
                {group.actions.map((action) =>
                  action.type === 'skip-all' ? (
                    <button
                      key="skip-all"
                      className="btn btn-secondary"
                      type="button"
                      disabled={busy}
                      aria-pressed={group.resolution.action?.type === 'skip-all'}
                      onClick={() => onDuplicate(group.id, { type: 'skip-all' })}
                    >
                      Skip all
                    </button>
                  ) : (
                    <button
                      key={action.rowNumber}
                      className="btn btn-secondary"
                      type="button"
                      disabled={busy}
                      aria-pressed={
                        group.resolution.source === 'user' && group.resolution.selectedRowNumber === action.rowNumber
                      }
                      onClick={() => onDuplicate(group.id, { type: 'use-row', rowNumber: action.rowNumber })}
                    >
                      Use row {action.rowNumber}
                    </button>
                  ),
                )}
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <div>
        <h3>Will change</h3>
        {changes.length === 0 ? <p className="muted">No existing styles will change.</p> : null}
        {changes.map((row) => (
          <article key={`${row.existingStyleId}-${row.rowNumber}`} className="import-card">
            <header>
              <strong>{row.existingStyleNumber}</strong>
              <span>Row {row.rowNumber}</span>
            </header>
            <ul>
              {row.fields
                .filter((field) => field.classification === 'update' || field.classification === 'conflict')
                .map((field) => (
                  <li key={field.field}>
                    <span>
                      {fieldLabel(field.field)}: {displayImportValue(field.existingValue)} → {displayImportValue(field.incomingValue)}
                    </span>
                    {field.classification === 'conflict' ? (
                      <div className="import-actions">
                        {field.resolution.replacesConfirmedValue ? (
                          <p>Use spreadsheet replaces a checked value.</p>
                        ) : null}
                        {field.actions.includes('keep-existing') ? (
                          <button
                            className="btn btn-secondary"
                            type="button"
                            disabled={busy}
                            aria-pressed={field.resolution.choice === 'keep-existing'}
                            onClick={() =>
                              onConflict({
                                styleId: row.existingStyleId,
                                field: field.field,
                                rowNumber: row.rowNumber,
                                choice: 'keep-existing',
                              })
                            }
                          >
                            Keep existing
                          </button>
                        ) : null}
                        {field.actions.includes('use-spreadsheet') ? (
                          <button
                            className="btn btn-secondary"
                            type="button"
                            disabled={busy}
                            aria-pressed={field.resolution.choice === 'use-spreadsheet'}
                            onClick={() =>
                              onConflict({
                                styleId: row.existingStyleId,
                                field: field.field,
                                rowNumber: row.rowNumber,
                                choice: 'use-spreadsheet',
                              })
                            }
                          >
                            Use spreadsheet
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                ))}
            </ul>
          </article>
        ))}
      </div>

      <div>
        <h3>New</h3>
        {preview.newStyles.length === 0 ? <p className="muted">No new styles.</p> : null}
        <ul>
          {preview.newStyles.map((row) => {
            const name = row.fields.find((field) => field.field === 'name')?.incomingValue;
            return (
              <li key={row.rowNumber}>
                {row.styleNumber}
                {name ? ` · ${displayImportValue(name)}` : ''} · row {row.rowNumber}
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <h3>Problems</h3>
        {preview.problems.length === 0 ? <p className="muted">No problem rows.</p> : null}
        {preview.problems.map((row) => (
          <article key={row.rowNumber} className="import-card">
            <header>
              <strong>{row.styleNumber ?? 'No style number'}</strong>
              <span>Row {row.rowNumber}</span>
            </header>
            <ul>
              {row.messages.map((message) => (
                <li key={`${message.code}-${message.message}`}>{message.message}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>

    </section>
  );
}

function DoneStep({ result }: { result: RangeImportCommitResult }) {
  return (
    <section className="import-step" aria-label="Import complete">
      <span className="import-check" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <p className="serif import-done-title">
        {result.created.length} {result.created.length === 1 ? 'style' : 'styles'} added, {result.updated.length} updated.
      </p>
      <p className="import-ready">{result.replayed ? 'This import was already saved.' : 'The sheet is on the range.'}</p>
      <p>Values from your sheet count as checked. Where your sheet and an email disagreed, Spindle used the one you picked.</p>
      <h3>New styles</h3>
      {result.created.length === 0 ? <p className="muted">No new styles.</p> : null}
      <ul>
        {result.created.map((row) => (
          <li key={row.styleId}>
            {row.styleNumber} · row {row.rowNumber}
          </li>
        ))}
      </ul>
      <h3>Updated</h3>
      {result.updated.length === 0 ? <p className="muted">No existing styles changed.</p> : null}
      <ul>
        {result.updated.map((row) => (
          <li key={row.styleId}>
            {row.styleNumber}: {row.fields.map((field) => fieldLabel(field)).join(', ') || 'No fields changed'}
          </li>
        ))}
      </ul>
      <h3>Skipped</h3>
      {result.skippedRows.length === 0 ? <p className="muted">No rows skipped.</p> : null}
      <ul>
        {result.skippedRows.map((row) => (
          <li key={row.rowNumber}>
            Row {row.rowNumber}
            {row.styleNumber ? ` · ${row.styleNumber}` : ''} · skipped as a duplicate
          </li>
        ))}
      </ul>
      <h3>Already the same</h3>
      {result.unchanged.length === 0 ? <p className="muted">No matched styles were left as they were.</p> : null}
      <ul>
        {result.unchanged.map((row) => (
          <li key={row.styleId}>
            {row.styleNumber} · row {row.rowNumber}
          </li>
        ))}
      </ul>
    </section>
  );
}

function focusable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea')].filter(
    (element) => !element.hasAttribute('disabled') && element.tabIndex !== -1,
  );
}
