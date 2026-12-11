import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api } from '../api';
import { SEASON_PRESETS, validateSeasonName } from '../lib/seasons';
import type { Season, SeasonStatus } from '../types';

type StartMode = 'blank' | 'import';

type Props = {
  open: boolean;
  mode: 'create' | 'edit';
  season: Season | null;
  seasons: Season[];
  forwardAddress?: string | null;
  onClose: () => void;
  onSaved: (saved: Season, options?: { startImport?: boolean }) => void;
};

export function SeasonModal({ open, mode, season, seasons, forwardAddress, onClose, onSaved }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const [name, setName] = useState('');
  const [startMode, setStartMode] = useState<StartMode>('blank');
  const [status, setStatus] = useState<SeasonStatus>('IN_PRODUCTION');
  const [isCurrent, setIsCurrent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availablePresets = SEASON_PRESETS.filter(
    (preset) => !seasons.some((existing) => existing.slug === preset.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
  );

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (mode === 'edit' && season) {
      setName(season.name);
      setStatus(season.status);
      setIsCurrent(season.isCurrent);
      setStartMode('blank');
    } else {
      const nextDefault = availablePresets[0] ?? '';
      setName(nextDefault);
      setStatus('IN_PRODUCTION');
      setIsCurrent(true);
      setStartMode('blank');
    }
    setError(null);
    setBusy(false);
    dialogRef.current?.focus();
    return () => returnFocus.current?.focus();
  }, [open, mode, season?.id]);

  if (!open) return null;

  const trimmedName = name.trim();
  const currentSeason = seasons.find((item) => item.isCurrent && item.id !== season?.id) ?? null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !busy) {
      event.preventDefault();
      onClose();
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const validationError = validateSeasonName(name, seasons, mode === 'edit' ? season?.id : null);
    if (validationError) {
      setError(validationError);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (mode === 'edit' && season) {
        const updated = await api.updateSeason(season.id, {
          name: trimmedName,
          status,
          isCurrent: status === 'ARCHIVED' ? false : isCurrent,
        });
        onSaved(updated);
      } else {
        const created = await api.createSeason({
          name: trimmedName,
          status: 'IN_PRODUCTION',
          isCurrent,
        });
        onSaved(created, { startImport: startMode === 'import' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save season');
    } finally {
      setBusy(false);
    }
  }

  const submitLabel =
    mode === 'edit'
      ? busy
        ? 'Saving…'
        : 'Save season'
      : busy
        ? 'Creating…'
        : trimmedName
          ? `Create ${trimmedName}`
          : 'Create season';

  return (
    <div
      className="import-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="import-modal season-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className="import-head">
          <h2 id={titleId} className="serif">
            {mode === 'edit' ? 'Edit season' : 'New season'}
          </h2>
          <button
            type="button"
            className="import-close"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="season-modal-grid">
            <div className="season-modal-col">
              <div className="season-field">
                <label className="import-kicker" htmlFor="season-name-input">
                  Name
                </label>
                {mode === 'create' ? (
                  <div className="season-presets" role="group" aria-label="Suggested season names">
                    {availablePresets.map((preset) => {
                      const active = trimmedName.toLowerCase() === preset.toLowerCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          className={`season-preset-btn ${active ? 'is-on' : ''}`}
                          aria-pressed={active}
                          onClick={() => {
                            setName(preset);
                            setError(null);
                          }}
                        >
                          {preset}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className={`season-preset-btn ${trimmedName && !availablePresets.some((p) => p.toLowerCase() === trimmedName.toLowerCase()) ? 'is-on' : ''}`}
                      onClick={() => {
                        setName('');
                        setError(null);
                        inputRef.current?.focus();
                      }}
                    >
                      Other
                    </button>
                  </div>
                ) : null}
                <input
                  ref={inputRef}
                  id="season-name-input"
                  type="text"
                  className="season-name-input"
                  value={name}
                  maxLength={40}
                  placeholder="e.g. SS27, AW27, Resort 27"
                  aria-label="Season name"
                  disabled={busy}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>

              {mode === 'create' ? (
                <fieldset className="season-field season-start-group">
                  <legend className="import-kicker">How do you want to start?</legend>
                  <label className={`season-radio-card ${startMode === 'blank' ? 'is-on' : ''}`}>
                    <input
                      type="radio"
                      name="season-start-mode"
                      value="blank"
                      checked={startMode === 'blank'}
                      disabled={busy}
                      onChange={() => setStartMode('blank')}
                    />
                    <span>
                      <strong>Start blank</strong>
                      <small>Styles arrive from emails or you add them.</small>
                    </span>
                  </label>
                  <label className={`season-radio-card ${startMode === 'import' ? 'is-on' : ''}`}>
                    <input
                      type="radio"
                      name="season-start-mode"
                      value="import"
                      checked={startMode === 'import'}
                      disabled={busy}
                      onChange={() => setStartMode('import')}
                    />
                    <span>
                      <strong>Import a range sheet</strong>
                      <small>
                        Add {trimmedName || 'season'} styles from XLSX or CSV. Values from the sheet count as checked.
                      </small>
                    </span>
                  </label>
                </fieldset>
              ) : (
                <fieldset className="season-field season-start-group">
                  <legend className="import-kicker">Status</legend>
                  <label className={`season-radio-card ${status === 'IN_PRODUCTION' ? 'is-on' : ''}`}>
                    <input
                      type="radio"
                      name="season-status"
                      value="IN_PRODUCTION"
                      checked={status === 'IN_PRODUCTION'}
                      disabled={busy}
                      onChange={() => setStatus('IN_PRODUCTION')}
                    />
                    <span>
                      <strong>In production</strong>
                      <small>Active season shown in your Range switcher.</small>
                    </span>
                  </label>
                  <label className={`season-radio-card ${status === 'ARCHIVED' ? 'is-on' : ''}`}>
                    <input
                      type="radio"
                      name="season-status"
                      value="ARCHIVED"
                      checked={status === 'ARCHIVED'}
                      disabled={busy}
                      onChange={() => {
                        setStatus('ARCHIVED');
                        setIsCurrent(false);
                      }}
                    />
                    <span>
                      <strong>Archived</strong>
                      <small>Archived seasons stay readable, and cannot be the current season.</small>
                    </span>
                  </label>
                </fieldset>
              )}
            </div>

            <div className="season-modal-col is-aside">
              <div className="season-summary-list">
                <span className="import-kicker">Carries over</span>
                <ul>
                  <li>
                    <span aria-hidden="true">✓</span>
                    <span>Suppliers and their contacts</span>
                  </li>
                  <li>
                    <span aria-hidden="true">✓</span>
                    <span>Allowed senders and your forwarding address</span>
                  </li>
                  <li>
                    <span aria-hidden="true">✓</span>
                    <span>What Spindle has learned: style names, how each supplier writes dates and prices</span>
                  </li>
                </ul>
              </div>

              <label className={`season-current-toggle ${status === 'ARCHIVED' ? 'is-disabled' : ''}`}>
                <span>
                  <strong>Make {trimmedName || 'this season'} the current season</strong>
                  <small>
                    {status === 'ARCHIVED'
                      ? 'Archived seasons cannot be set as the current season.'
                      : currentSeason
                        ? `New styles from emails go here. ${currentSeason.name} stays open for the styles already in it.`
                        : 'New styles from emails go here.'}
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={status === 'ARCHIVED' ? false : isCurrent}
                  disabled={busy || status === 'ARCHIVED'}
                  onChange={(event) => setIsCurrent(event.target.checked)}
                />
              </label>

              {error ? (
                <div className="error" role="alert">
                  {error}
                </div>
              ) : null}
            </div>
          </div>

          <div className="import-foot">
            <span>
              {forwardAddress
                ? `Same address, ${forwardAddress}. Nothing to change with your suppliers.`
                : 'Every season uses the same workspace forwarding address.'}
            </span>
            <div className="import-actions">
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {submitLabel}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
