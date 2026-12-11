import { fieldLabel } from './format';

/** Matches the backend range-sheet limits. */
export const RANGE_IMPORT_MAX_BYTES = 20 * 1024 * 1024;
export const RANGE_IMPORT_MAX_ROWS = 5000;

export const RANGE_IMPORT_FIELDS = [
  'styleNumber',
  'name',
  'factoryName',
  'color',
  'fabric',
  'quantity',
  'costFob',
  'deliveryDate',
  'season',
  'stage',
] as const;

export type RangeImportField = (typeof RANGE_IMPORT_FIELDS)[number];
export type RangeImportDateOrder = 'day-first' | 'month-first';

export interface RangeImportNotice {
  code: string;
  message: string;
  columnIndex?: number;
  rowNumber?: number;
}

export interface RangeImportColumn {
  index: number;
  header: string;
  suggestedField: string | null;
  field: RangeImportField | null;
  detected: boolean;
  required: boolean;
  committable: boolean;
  skipped: boolean;
  held: boolean;
  samples: string[];
  needsConfirmation: boolean;
  duplicateHeader: boolean;
}

export interface RangeImportDateSample {
  rowNumber: number;
  raw: string;
  ambiguous: boolean;
  dayFirst: string | null;
  monthFirst: string | null;
}

export interface RangeImportDateColumn {
  columnIndex: number;
  header: string;
  ambiguous: boolean;
  suggestedOrder: RangeImportDateOrder;
  samples: RangeImportDateSample[];
}

export interface RangeImportDraft {
  id: string;
  filename: string;
  format: 'xlsx' | 'csv' | 'paste';
  mimeType: string;
  sizeBytes: number;
  worksheetName: string | null;
  rowCount: number;
  headers: string[];
  sampleRows: { rowNumber: number; cells: string[] }[];
  columns: RangeImportColumn[];
  dates: RangeImportDateColumn[];
  dateOrder: RangeImportDateOrder | null;
  dateChoiceRequired: boolean;
  warnings: RangeImportNotice[];
  errors: RangeImportNotice[];
  canProceed: boolean;
  status: 'mapping' | 'committed';
  createdAt: string;
  expiresAt: string;
}

export interface RangeImportFieldPreview {
  field: RangeImportField;
  header: string;
  columnIndex: number;
  raw: string;
  existingValue: string | number | null;
  incomingValue: string | number | null;
  confirmationStatus: string | null;
  classification: 'blank' | 'unchanged' | 'update' | 'conflict' | 'invalid' | 'new';
  selectionRequired: boolean;
  message: string | null;
  actions: Array<'keep-existing' | 'use-spreadsheet'>;
  resolution: {
    status: 'not-required' | 'unresolved' | 'resolved';
    choice: 'keep-existing' | 'use-spreadsheet' | null;
    chosenValue: string | number | null;
    replacesConfirmedValue: boolean;
  };
}

export interface RangeImportExistingRow {
  rowNumber: number;
  styleNumber: string;
  existingStyleId: string;
  existingStyleNumber: string;
  relationships: 'preserved';
  fields: RangeImportFieldPreview[];
  conflicts: number;
}

export interface RangeImportNewRow {
  rowNumber: number;
  styleNumber: string;
  brandSource: 'workspace';
  fields: RangeImportFieldPreview[];
}

export interface RangeImportProblemRow {
  rowNumber: number;
  styleNumber: string | null;
  existingStyleId: string | null;
  existingStyleNumber: string | null;
  matches: { styleId: string; styleNumber: string }[];
  messages: { code: string; message: string; field?: string; columnIndex?: number }[];
  fields: RangeImportFieldPreview[];
  actions: ['fix-sheet'];
}

export interface RangeImportDuplicateGroup {
  id: string;
  styleNumber: string;
  normalizedStyleNumber: string;
  identical: boolean;
  requiresChoice: boolean;
  proposedAction: { type: 'use-row'; rowNumber: number } | null;
  match:
    | { type: 'existing'; styleId: string; styleNumber: string }
    | { type: 'new' }
    | { type: 'ambiguous'; styles: { styleId: string; styleNumber: string }[] };
  rows: {
    rowNumber: number;
    values: { field: RangeImportField; header: string; value: string | number | null }[];
  }[];
  differences: {
    field: RangeImportField;
    header: string;
    values: { rowNumber: number; value: string | number | null }[];
  }[];
  actions: Array<{ type: 'use-row'; rowNumber: number } | { type: 'skip-all' }>;
  resolution: {
    status: 'resolved' | 'unresolved';
    source: 'user' | 'proposed' | null;
    action: { type: 'use-row'; rowNumber: number } | { type: 'skip-all' } | null;
    selectedRowNumber: number | null;
    skippedRowNumbers: number[];
  };
}

export interface RangeImportPreview {
  importId: string;
  computedAt: string;
  summary: {
    totalRows: number;
    validStyles: number;
    existingStyles: number;
    existingWithChanges: number;
    newStyles: number;
    problemRows: number;
    duplicateRows: number;
    duplicateGroups: number;
    unresolvedDuplicateGroups: number;
    resolvedDuplicateGroups: number;
    conflicts: number;
    resolvedConflicts: number;
    invalidValues: number;
    newFactoryNames: string[];
  };
  existing: RangeImportExistingRow[];
  newStyles: RangeImportNewRow[];
  problems: RangeImportProblemRow[];
  duplicates: RangeImportDuplicateGroup[];
  readyToCommit: boolean;
  previewToken: string;
}

export interface RangeImportCommitResult {
  importId: string;
  committedAt: string;
  brandId: string;
  created: { styleId: string; styleNumber: string; rowNumber: number }[];
  updated: { styleId: string; styleNumber: string; rowNumber: number; fields: string[] }[];
  skippedRows: { rowNumber: number; styleNumber: string | null; reason: 'duplicate-skipped' }[];
  unchanged: { styleId: string; styleNumber: string; rowNumber: number }[];
  replayed?: boolean;
}

export interface RangeImportMapping {
  columns: { index: number; field: string | null }[];
  dateOrder?: RangeImportDateOrder;
}

export function rangeImportFieldLabel(field: string): string {
  if (field === 'drop') return 'Drop';
  if (field === 'mill') return 'Mill';
  return fieldLabel(field);
}

export function acceptedRangeSheet(file: File): string | null {
  const name = file.name.toLowerCase();
  const spreadsheet = name.endsWith('.xlsx') || name.endsWith('.csv');
  if (!spreadsheet) {
    return `Spindle couldn't read ${file.name}. Save it as XLSX or CSV and try again. If the file has a password, remove it first.`;
  }
  if (file.size > RANGE_IMPORT_MAX_BYTES) {
    return 'This file is larger than 20 MB.';
  }
  return null;
}

export function mappingIssue(
  columns: { field: string | null }[],
  dateChoiceRequired: boolean,
  dateOrder: RangeImportDateOrder | null,
): string | null {
  const styleCount = columns.filter((column) => column.field === 'styleNumber').length;
  if (styleCount === 0) return 'Map one column to the style number before continuing.';
  if (styleCount > 1) return 'Style number is mapped to more than one column. Choose one.';
  const seen = new Set<string>();
  for (const column of columns) {
    if (!column.field || column.field === 'styleNumber') continue;
    if (seen.has(column.field)) {
      return `${rangeImportFieldLabel(column.field)} is mapped to more than one column. Choose one.`;
    }
    seen.add(column.field);
  }
  if (dateChoiceRequired && !dateOrder) {
    return 'These dates can be read day first or month first. Choose one before continuing.';
  }
  return null;
}

export function mappingPayload(
  columns: { index: number; field: string | null }[],
  dateOrder: RangeImportDateOrder | null,
): RangeImportMapping {
  return {
    columns: columns.map((column) => ({ index: column.index, field: column.field })),
    ...(dateOrder ? { dateOrder } : {}),
  };
}

export function changingRows(preview: RangeImportPreview): RangeImportExistingRow[] {
  return preview.existing.filter((row) =>
    row.fields.some((field) => field.classification === 'update' || field.classification === 'conflict'),
  );
}

export function displayImportValue(value: string | number | null | undefined): string {
  if (value == null || value === '') return 'Blank';
  return String(value);
}

export function readinessMessage(preview: RangeImportPreview): string | null {
  if (preview.readyToCommit) return null;
  const parts: string[] = [];
  if (preview.summary.unresolvedDuplicateGroups > 0) {
    parts.push(
      `${preview.summary.unresolvedDuplicateGroups} duplicate ${preview.summary.unresolvedDuplicateGroups === 1 ? 'group needs' : 'groups need'} a choice`,
    );
  }
  if (preview.summary.conflicts > 0) {
    parts.push(
      `${preview.summary.conflicts} checked ${preview.summary.conflicts === 1 ? 'value needs' : 'values need'} a choice`,
    );
  }
  if (preview.summary.problemRows > 0) {
    parts.push(
      `${preview.summary.problemRows} ${preview.summary.problemRows === 1 ? 'row cannot' : 'rows cannot'} be imported`,
    );
  }
  if (parts.length === 0) return 'Resolve the remaining rows before importing this sheet.';
  return `${parts.join('. ')}.`;
}

export interface ImportFailure {
  status: number;
  code?: string;
  message: string;
  details?: unknown;
  network: boolean;
}

export function readImportFailure(err: unknown): ImportFailure {
  if (err instanceof TypeError) {
    return { status: 0, message: 'The import could not reach Spindle. Try again.', network: true };
  }
  if (err && typeof err === 'object' && 'status' in err && typeof err.status === 'number') {
    const message = 'message' in err && typeof err.message === 'string' ? err.message : 'Request failed';
    const code = 'code' in err && typeof err.code === 'string' ? err.code : undefined;
    const details = 'details' in err ? err.details : undefined;
    return { status: err.status, code, message, details, network: false };
  }
  if (err instanceof Error) {
    return { status: 0, message: err.message, network: false };
  }
  return { status: 0, message: 'The import could not be saved. Try again.', network: false };
}
