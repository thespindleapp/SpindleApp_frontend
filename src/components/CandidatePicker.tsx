import { Link } from 'react-router-dom';
import type { ConfirmationRow } from '../types';

function candidates(row: ConfirmationRow) {
  const values: unknown[] = [];
  if (row.proposedValue != null) values.push(row.proposedValue);
  if (Array.isArray(row.alternatives)) {
    for (const alternative of row.alternatives) {
      if (!values.some((existing) => label(existing) === label(alternative))) {
        values.push(alternative);
      }
    }
  }
  return values;
}

function label(value: unknown) {
  if (value && typeof value === 'object') {
    const record = value as { styleNumber?: unknown; styleName?: unknown; styleId?: unknown };
    return String(record.styleNumber ?? record.styleName ?? record.styleId ?? JSON.stringify(value));
  }
  return String(value ?? 'Unknown');
}

export const BRAND_REQUIRED_MESSAGE = 'Brand is required before this style can be saved.';

export function CandidatePicker({
  row,
  showReason = true,
}: {
  row: ConfirmationRow;
  onResolved?: () => void;
  showReason?: boolean;
}) {
  return (
    <div style={{ marginTop: 12 }}>
      {showReason ? <div className="muted">{row.reason ?? row.field}</div> : null}
      {row.email ? (
        <div>
          Email: <Link to={`/emails/${row.email.id}`}>{row.email.subject}</Link>
        </div>
      ) : null}
      {candidates(row).map((value, index) => (
        <div className="candidate" key={`${row.id}-${index}`}>
          <span>{label(value)}</span>
        </div>
      ))}
    </div>
  );
}
