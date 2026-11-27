import type { ConfirmationRow, StyleCard } from '../types';
import { isCheckedStatus } from './format';

export const STAGE_COLUMNS = [
  'TECH_PACK',
  'COSTING',
  'LAB_DIP',
  'STRIKE_OFF',
  'FIT_SAMPLE',
  'PP',
  'TOP',
  'BULK',
  'SHIP',
] as const;

export const STAGE_LABELS: Record<(typeof STAGE_COLUMNS)[number], string> = {
  TECH_PACK: 'Tech Pack',
  COSTING: 'Costing',
  LAB_DIP: 'Lab Dip',
  STRIKE_OFF: 'Strike-off',
  FIT_SAMPLE: 'Fit Sample',
  PP: 'PP Sample',
  TOP: 'Top-of-Production',
  BULK: 'Bulk',
  SHIP: 'Ship',
};

export const LEGACY_STAGES = ['PROTO', 'SMS', 'INLINE'] as const;
export type LegacyStage = (typeof LEGACY_STAGES)[number];

export const LEGACY_STAGE_LABELS: Record<LegacyStage, string> = {
  PROTO: 'Proto',
  SMS: 'SMS',
  INLINE: 'Inline',
};

export type StageDotState = 'done' | 'current' | 'upcoming';

/**
 * Dots follow the one stored stage. Earlier stages are drawn complete, the stored stage is current,
 * and later stages are upcoming. A proposal does not move the marker.
 */
export function stageDots(current: (typeof STAGE_COLUMNS)[number] | 'UNCONFIRMED'): StageDotState[] {
  const index = current === 'UNCONFIRMED' ? -1 : STAGE_COLUMNS.indexOf(current);
  return STAGE_COLUMNS.map((_, position) => {
    if (index < 0 || position > index) return 'upcoming';
    if (position === index) return 'current';
    return 'done';
  });
}

/** Proto, red seal, and SMS are fit. BRS is pre-production. They sit on the nine stages. */
export function nineStageValue(value: unknown): (typeof STAGE_COLUMNS)[number] | null {
  if (typeof value !== 'string') return null;
  const token = value.trim().toUpperCase();
  if (token === 'BRS') return 'PP';
  if (token === 'PROTO' || token === 'RSS' || token === 'SMS') return 'FIT_SAMPLE';
  if ((STAGE_COLUMNS as readonly string[]).includes(token)) {
    return token as (typeof STAGE_COLUMNS)[number];
  }
  return null;
}

function isSampleLabel(value: unknown): boolean {
  return typeof value === 'string' && ['PROTO', 'SMS', 'RSS', 'BRS'].includes(value.trim().toUpperCase());
}

/** Column placement uses a confirmed stage. A sample label is placed on the nine even before it is checked. */
export function boardColumnForStyle(style: Pick<StyleCard, 'fields'>): (typeof STAGE_COLUMNS)[number] | 'UNCONFIRMED' {
  const field = style.fields.stage;
  const checked = field && (field.confirmationStatus === 'CONFIRMED' || field.confirmationStatus === 'NEEDS_REVIEW');
  const trusted = checked ? (field.confirmedValue ?? field.displayValue) : null;
  const placed = nineStageValue(trusted);
  if (placed) return placed;
  const proposed = field?.proposedValue ?? field?.displayValue;
  if (isSampleLabel(proposed)) return nineStageValue(proposed) ?? 'UNCONFIRMED';
  return 'UNCONFIRMED';
}

/** An older stored stage that is not one of the nine. It is not placed on the timeline. */
export function legacyStageValue(style: Pick<StyleCard, 'fields'>): LegacyStage | null {
  const field = style.fields.stage;
  if (!field) return null;
  const checked = field.confirmationStatus === 'CONFIRMED' || field.confirmationStatus === 'NEEDS_REVIEW';
  const raw = checked ? (field.confirmedValue ?? field.displayValue) : (field.proposedValue ?? field.displayValue);
  if (nineStageValue(raw) && typeof raw === 'string' && (LEGACY_STAGES as readonly string[]).includes(raw)) {
    return null;
  }
  if (typeof raw === 'string' && (LEGACY_STAGES as readonly string[]).includes(raw)) {
    return raw as LegacyStage;
  }
  return null;
}

/** Waiting or blocked only from a checked status. A proposal does not colour the current stage. */
export function currentStageTone(style: Pick<StyleCard, 'fields'>): 'blocked' | 'waiting' | null {
  const field = style.fields.status;
  if (!field || !isCheckedStatus(field.confirmationStatus)) return null;
  const value = String(field.confirmedValue ?? field.displayValue ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  if (value === 'blocked') return 'blocked';
  if (value === 'waiting' || value === 'waiting_on_supplier') return 'waiting';
  return null;
}

/** Style number proposed on an unresolved confirmation. Null when the email did not yield one. */
export function candidateStyleNumber(row: Pick<ConfirmationRow, 'proposedValue'>): string | null {
  const value = row.proposedValue;
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (value && typeof value === 'object') {
    const styleNumber = (value as { styleNumber?: unknown }).styleNumber;
    if (typeof styleNumber === 'string' && styleNumber.trim()) {
      return styleNumber.trim();
    }
  }
  return null;
}

/** Identity rows the board can show before a style number is known. */
export function unresolvedIdentityRows(rows: ConfirmationRow[]): ConfirmationRow[] {
  return rows.filter((row) => (row.field === 'styleNumber' || row.field === 'styleAssignment') && !row.styleId);
}

/**
 * One candidate card per email. A linked style is not listed again.
 * Rows without a detected style number stay out of the board table.
 */
export function unresolvedCandidateCards(rows: ConfirmationRow[]): ConfirmationRow[] {
  const byEmail = new Map<string, ConfirmationRow>();
  for (const row of rows) {
    if (row.styleId || !candidateStyleNumber(row)) {
      continue;
    }
    if (row.field !== 'styleNumber' && row.field !== 'styleAssignment') {
      continue;
    }
    const key = row.emailId ?? row.id;
    const current = byEmail.get(key);
    if (!current || (row.field === 'styleNumber' && current.field !== 'styleNumber')) {
      byEmail.set(key, row);
    }
  }
  return [...byEmail.values()];
}

export function styleCreatedFromEmail(style: { metadata?: unknown }): boolean {
  const metadata = style.metadata;
  return Boolean(
    metadata &&
      typeof metadata === 'object' &&
      !Array.isArray(metadata) &&
      (metadata as { createdFromEmail?: unknown }).createdFromEmail === true,
  );
}

function listedTime(style: { listedAt?: string | null }): number {
  const time = style.listedAt ? Date.parse(style.listedAt) : Number.NaN;
  return Number.isFinite(time) ? time : 0;
}

/** Styles created from an email lead the board. The newest listing comes first. */
export function newStyleFirst(
  left: { metadata?: unknown; listedAt?: string | null },
  right: { metadata?: unknown; listedAt?: string | null },
): number {
  const leftNew = styleCreatedFromEmail(left);
  const rightNew = styleCreatedFromEmail(right);
  if (leftNew !== rightNew) return leftNew ? -1 : 1;
  if (leftNew && rightNew) return listedTime(right) - listedTime(left);
  return 0;
}
