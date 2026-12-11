import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../api';
import type { RangeImportDraft, RangeImportPreview } from '../lib/range-import';
import { RangeImportModal } from './RangeImportModal';

vi.mock('../api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code?: string;
    details?: unknown;
    constructor(status: number, message: string, code?: string, details?: unknown) {
      super(message);
      this.status = status;
      this.code = code;
      this.details = details;
    }
  },
  api: {
    createRangeImportFromFile: vi.fn(),
    createRangeImportFromPaste: vi.fn(),
    updateRangeImport: vi.fn(),
    previewRangeImport: vi.fn(),
    decideRangeImportDuplicate: vi.fn(),
    decideRangeImportConflict: vi.fn(),
    commitRangeImport: vi.fn(),
    listStyleOnBoard: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function column(header: string, index: number, field: RangeImportDraft['columns'][number]['field']) {
  return {
    index,
    header,
    suggestedField: field,
    field,
    detected: true,
    required: field === 'styleNumber',
    committable: field != null,
    skipped: false,
    held: false,
    samples: ['Sample'],
    needsConfirmation: false,
    duplicateHeader: false,
  };
}

function draft(overrides: Partial<RangeImportDraft> = {}): RangeImportDraft {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    filename: 'range.csv',
    format: 'csv',
    mimeType: 'text/csv',
    sizeBytes: 40,
    worksheetName: null,
    rowCount: 1,
    headers: ['Style #', 'Description'],
    sampleRows: [{ rowNumber: 2, cells: ['HS-1', 'Coat'] }],
    columns: [column('Style #', 0, 'styleNumber'), column('Description', 1, 'name')],
    dates: [],
    dateOrder: null,
    dateChoiceRequired: false,
    warnings: [],
    errors: [],
    canProceed: true,
    status: 'mapping',
    createdAt: '2026-12-01T00:00:00.000Z',
    expiresAt: '2026-12-02T00:00:00.000Z',
    ...overrides,
  };
}

function preview(overrides: Partial<RangeImportPreview> = {}): RangeImportPreview {
  return {
    importId: draft().id,
    computedAt: '2026-12-01T00:00:00.000Z',
    summary: {
      totalRows: 1,
      validStyles: 1,
      existingStyles: 0,
      existingWithChanges: 0,
      newStyles: 1,
      problemRows: 0,
      duplicateRows: 0,
      duplicateGroups: 0,
      unresolvedDuplicateGroups: 0,
      resolvedDuplicateGroups: 0,
      conflicts: 0,
      resolvedConflicts: 0,
      invalidValues: 0,
      newFactoryNames: [],
    },
    existing: [],
    newStyles: [
      {
        rowNumber: 2,
        styleNumber: 'HS-1',
        brandSource: 'workspace',
        fields: [
          {
            field: 'name',
            header: 'Description',
            columnIndex: 1,
            raw: 'Coat',
            existingValue: null,
            incomingValue: 'Coat',
            confirmationStatus: null,
            classification: 'new',
            selectionRequired: false,
            message: null,
            actions: [],
            resolution: { status: 'not-required', choice: null, chosenValue: 'Coat', replacesConfirmedValue: false },
          },
        ],
      },
    ],
    problems: [],
    duplicates: [],
    readyToCommit: true,
    previewToken: 'a'.repeat(64),
    ...overrides,
  };
}

function renderModal(onCommitted = vi.fn()) {
  const onClose = vi.fn();
  render(<RangeImportModal open onClose={onClose} onCommitted={onCommitted} />);
  return { onClose, onCommitted };
}

async function reachPreview(user: ReturnType<typeof userEvent.setup>, next = preview()) {
  vi.mocked(api.createRangeImportFromPaste).mockResolvedValue(draft());
  vi.mocked(api.updateRangeImport).mockResolvedValue(draft());
  vi.mocked(api.previewRangeImport).mockResolvedValue(next);
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await user.click(screen.getByRole('button', { name: 'Preview' }));
  expect(await screen.findByRole('heading', { name: 'New' })).toBeTruthy();
}

describe('range sheet import', () => {
  it('uploads an xlsx file and a csv file through the draft api', async () => {
    const user = userEvent.setup();
    vi.mocked(api.createRangeImportFromFile).mockResolvedValue(draft({ filename: 'range.xlsx', format: 'xlsx' }));
    renderModal();
    expect(screen.getByText(/20 MB/)).toBeTruthy();
    expect(screen.getByText(/5,000 style rows/)).toBeTruthy();
    const input = screen.getByLabelText('Range sheet file');
    await user.upload(input, new File(['sheet'], 'range.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    expect(api.createRangeImportFromFile).toHaveBeenCalledWith(expect.objectContaining({ name: 'range.xlsx' }));
    expect(await screen.findByText(/range.xlsx/)).toBeTruthy();

    cleanup();
    vi.mocked(api.createRangeImportFromFile).mockResolvedValue(draft());
    renderModal();
    await user.upload(
      screen.getByLabelText('Range sheet file'),
      new File(['Style #,Description'], 'range.csv', { type: 'text/csv' }),
    );
    expect(api.createRangeImportFromFile).toHaveBeenCalledWith(expect.objectContaining({ name: 'range.csv' }));
  });

  it('rejects an unsupported, oversized, empty, or unreadable file before leaving choose', async () => {
    const user = userEvent.setup();
    renderModal();
    const zone = screen.getByText('Drop your range sheet here').closest('label');
    if (!zone) throw new Error('Missing drop zone');
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['nope'], 'notes.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByText(/Save it as XLSX or CSV/)).toBeTruthy();
    expect(api.createRangeImportFromFile).not.toHaveBeenCalled();

    const huge = new File(['x'], 'range.csv', { type: 'text/csv' });
    Object.defineProperty(huge, 'size', { value: 21 * 1024 * 1024 });
    fireEvent.drop(zone, { dataTransfer: { files: [huge] } });
    expect(await screen.findByText('This file is larger than 20 MB.')).toBeTruthy();

    vi.mocked(api.createRangeImportFromFile).mockRejectedValue(
      new ApiError(422, 'This spreadsheet is empty.', 'RANGE_SHEET_EMPTY'),
    );
    await user.upload(screen.getByLabelText('Range sheet file'), new File([''], 'empty.csv', { type: 'text/csv' }));
    expect(await screen.findByText('This spreadsheet is empty.')).toBeTruthy();

    vi.mocked(api.createRangeImportFromFile).mockRejectedValue(
      new ApiError(
        422,
        "Spindle couldn't read locked.xlsx. Save it as XLSX or CSV and try again. If the file has a password, remove it first.",
        'RANGE_SHEET_UNSUPPORTED',
      ),
    );
    await user.upload(screen.getByLabelText('Range sheet file'), new File(['locked'], 'locked.xlsx'));
    expect(await screen.findByText(/password/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('creates a draft from pasted rows and shows the suggested mapping', async () => {
    const user = userEvent.setup();
    vi.mocked(api.createRangeImportFromPaste).mockResolvedValue(draft());
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'Style #\tDescription\nHS-1\tCoat');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(api.createRangeImportFromPaste).toHaveBeenCalledWith('Style #\tDescription\nHS-1\tCoat');
    expect(await screen.findByText(/Suggested Style number/)).toBeTruthy();
    expect(screen.getByLabelText('Map Style #')).toHaveProperty('value', 'styleNumber');
  });

  it('saves a manual mapping and a day-first date choice', async () => {
    const user = userEvent.setup();
    const mapped = draft({
      columns: [column('Style #', 0, 'styleNumber'), { ...column('Ship', 1, null), suggestedField: 'deliveryDate', samples: ['07/02/27'] }],
      dateChoiceRequired: true,
      dates: [
        {
          columnIndex: 1,
          header: 'Ship',
          ambiguous: true,
          suggestedOrder: 'day-first',
          samples: [{ rowNumber: 2, raw: '07/02/27', ambiguous: true, dayFirst: '2027-02-07', monthFirst: '2027-07-02' }],
        },
      ],
      canProceed: false,
    });
    vi.mocked(api.createRangeImportFromPaste).mockResolvedValue(mapped);
    vi.mocked(api.updateRangeImport).mockResolvedValue({ ...mapped, dateOrder: 'day-first', canProceed: true });
    vi.mocked(api.previewRangeImport).mockResolvedValue(preview());
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'Style #,Ship');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/07\/02\/27: day first 2027-02-07/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Preview' })).toHaveProperty('disabled', true);
    await user.selectOptions(screen.getByLabelText('Map Ship'), 'deliveryDate');
    await user.click(screen.getByRole('radio', { name: 'Day first' }));
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(api.updateRangeImport).toHaveBeenCalledWith(mapped.id, {
      columns: [
        { index: 0, field: 'styleNumber' },
        { index: 1, field: 'deliveryDate' },
      ],
      dateOrder: 'day-first',
    });
    expect(await screen.findByText('HS-1 · Coat · row 2')).toBeTruthy();
  });

  it('keeps drop and notes unmapped', async () => {
    const user = userEvent.setup();
    vi.mocked(api.createRangeImportFromPaste).mockResolvedValue(
      draft({
        columns: [
          column('Style #', 0, 'styleNumber'),
          { ...column('Notes', 1, null), skipped: true, suggestedField: null },
          { ...column('Drop', 2, null), held: true, suggestedField: 'drop' },
        ],
      }),
    );
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'Style #,Notes,Drop');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Notes stay off the style.')).toBeTruthy();
    expect(screen.getByText('Drop is recognised and is not stored on a style.')).toBeTruthy();
    expect(screen.getByLabelText('Map Notes')).toHaveProperty('value', '');
    expect(screen.queryByRole('option', { name: 'Drop' })).toBeNull();
  });

  it('lets the user pick a duplicate row or skip the group, then blocks commit until the preview is ready', async () => {
    const user = userEvent.setup();
    const blocked = preview({
      readyToCommit: false,
      summary: { ...preview().summary, newStyles: 0, unresolvedDuplicateGroups: 1, duplicateGroups: 1 },
      newStyles: [],
      duplicates: [
        {
          id: 'HS1',
          styleNumber: 'HS-1',
          normalizedStyleNumber: 'HS1',
          identical: false,
          requiresChoice: true,
          proposedAction: null,
          match: { type: 'new' },
          rows: [
            { rowNumber: 2, values: [{ field: 'name', header: 'Description', value: 'Coat' }] },
            { rowNumber: 3, values: [{ field: 'name', header: 'Description', value: 'Jacket' }] },
          ],
          differences: [],
          actions: [
            { type: 'use-row', rowNumber: 2 },
            { type: 'use-row', rowNumber: 3 },
            { type: 'skip-all' },
          ],
          resolution: { status: 'unresolved', source: null, action: null, selectedRowNumber: null, skippedRowNumbers: [] },
        },
      ],
    });
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    await reachPreview(user, blocked);
    expect(screen.getByRole('button', { name: 'Import styles' })).toHaveProperty('disabled', true);
    expect(screen.getByText(/1 duplicate group needs a choice/)).toBeTruthy();

    const ready = preview({
      duplicates: [
        {
          ...blocked.duplicates[0]!,
          resolution: {
            status: 'resolved',
            source: 'user',
            action: { type: 'use-row', rowNumber: 3 },
            selectedRowNumber: 3,
            skippedRowNumbers: [2],
          },
        },
      ],
    });
    vi.mocked(api.decideRangeImportDuplicate).mockResolvedValueOnce(ready);
    await user.click(screen.getByRole('button', { name: 'Use row 3' }));
    expect(api.decideRangeImportDuplicate).toHaveBeenCalledWith(draft().id, {
      groupId: 'HS1',
      action: { type: 'use-row', rowNumber: 3 },
    });
    expect(await screen.findByText(/Row 2 · will be skipped/)).toBeTruthy();

    vi.mocked(api.decideRangeImportDuplicate).mockResolvedValueOnce(
      preview({
        readyToCommit: true,
        newStyles: [],
        duplicates: [
          {
            ...blocked.duplicates[0]!,
            resolution: {
              status: 'resolved',
              source: 'user',
              action: { type: 'skip-all' },
              selectedRowNumber: null,
              skippedRowNumbers: [2, 3],
            },
          },
        ],
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Skip all' }));
    expect(api.decideRangeImportDuplicate).toHaveBeenLastCalledWith(draft().id, {
      groupId: 'HS1',
      action: { type: 'skip-all' },
    });
    expect(await screen.findByText(/Row 3 · will be skipped/)).toBeTruthy();
  });

  it('saves each field conflict on its own and says when a checked value would be replaced', async () => {
    const user = userEvent.setup();
    const conflict = preview({
      readyToCommit: false,
      summary: { ...preview().summary, newStyles: 0, existingStyles: 1, existingWithChanges: 1, conflicts: 2 },
      newStyles: [],
      existing: [
        {
          rowNumber: 2,
          styleNumber: 'HS-1',
          existingStyleId: 'style-1',
          existingStyleNumber: 'HS-1',
          relationships: 'preserved',
          conflicts: 2,
          fields: [
            {
              field: 'color',
              header: 'Colour',
              columnIndex: 2,
              raw: 'Navy',
              existingValue: 'Red',
              incomingValue: 'Navy',
              confirmationStatus: 'CONFIRMED',
              classification: 'conflict',
              selectionRequired: true,
              message: null,
              actions: ['keep-existing', 'use-spreadsheet'],
              resolution: { status: 'unresolved', choice: null, chosenValue: null, replacesConfirmedValue: true },
            },
            {
              field: 'quantity',
              header: 'Units',
              columnIndex: 3,
              raw: '10',
              existingValue: 4,
              incomingValue: 10,
              confirmationStatus: 'CONFIRMED',
              classification: 'conflict',
              selectionRequired: true,
              message: null,
              actions: ['keep-existing', 'use-spreadsheet'],
              resolution: { status: 'unresolved', choice: null, chosenValue: null, replacesConfirmedValue: true },
            },
          ],
        },
      ],
    });
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    await reachPreview(user, conflict);
    expect(screen.getAllByText('Use spreadsheet replaces a checked value.')).toHaveLength(2);
    expect(screen.getByText('Color: Red → Navy')).toBeTruthy();
    vi.mocked(api.decideRangeImportConflict).mockResolvedValue(conflict);
    await user.click(screen.getAllByRole('button', { name: 'Keep existing' })[0]!);
    await user.click(screen.getAllByRole('button', { name: 'Use spreadsheet' })[1]!);
    expect(api.decideRangeImportConflict).toHaveBeenNthCalledWith(1, draft().id, {
      styleId: 'style-1',
      field: 'color',
      rowNumber: 2,
      choice: 'keep-existing',
    });
    expect(api.decideRangeImportConflict).toHaveBeenNthCalledWith(2, draft().id, {
      styleId: 'style-1',
      field: 'quantity',
      rowNumber: 2,
      choice: 'use-spreadsheet',
    });
  });

  it('shows the commit result and retries the same import after a network failure', async () => {
    const user = userEvent.setup();
    const onCommitted = vi.fn();
    renderModal(onCommitted);
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    await reachPreview(user);
    vi.mocked(api.commitRangeImport).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await user.click(screen.getByRole('button', { name: 'Import styles' }));
    expect(await screen.findByText('The import could not reach Spindle. Try again.')).toBeTruthy();
    expect(screen.queryByText('The sheet is on the range.')).toBeNull();
    vi.mocked(api.commitRangeImport).mockResolvedValue({
      importId: draft().id,
      committedAt: '2026-12-01T00:00:00.000Z',
      brandId: 'brand-1',
      created: [{ styleId: 'created-1', styleNumber: 'HS-1', rowNumber: 2 }],
      updated: [{ styleId: 'style-9', styleNumber: 'HS-9', rowNumber: 4, fields: ['quantity'] }],
      skippedRows: [{ rowNumber: 5, styleNumber: 'HS-5', reason: 'duplicate-skipped' }],
      unchanged: [],
    });
    await user.click(screen.getByRole('button', { name: 'Try the import again' }));
    expect(api.commitRangeImport).toHaveBeenNthCalledWith(1, draft().id, 'a'.repeat(64));
    expect(api.commitRangeImport).toHaveBeenLastCalledWith(draft().id, 'a'.repeat(64));
    expect(await screen.findByText('The sheet is on the range.')).toBeTruthy();
    expect(screen.getByText('HS-1 · row 2')).toBeTruthy();
    expect(screen.getByText('HS-9: Quantity')).toBeTruthy();
    expect(screen.getByText('Row 5 · HS-5 · skipped as a duplicate')).toBeTruthy();
    expect(onCommitted).toHaveBeenCalledTimes(1);
    expect(api.listStyleOnBoard).not.toHaveBeenCalled();
  });

  it('replaces the preview token after a decision and sends that token on commit', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    const reviewed = preview({
      previewToken: 'b'.repeat(64),
      existing: [
        {
          rowNumber: 9,
          styleNumber: 'HS-GHOST',
          existingStyleId: 'ghost',
          existingStyleNumber: 'HS-GHOST',
          relationships: 'preserved',
          conflicts: 0,
          fields: [],
        },
      ],
    });
    vi.mocked(api.decideRangeImportDuplicate).mockResolvedValue(reviewed);
    await reachPreview(user, preview({
      duplicates: [
        {
          id: 'HS1',
          styleNumber: 'HS-1',
          normalizedStyleNumber: 'HS1',
          identical: false,
          requiresChoice: true,
          proposedAction: null,
          match: { type: 'new' },
          rows: [
            { rowNumber: 2, values: [{ field: 'name', header: 'Description', value: 'Coat' }] },
            { rowNumber: 3, values: [{ field: 'name', header: 'Description', value: 'Jacket' }] },
          ],
          differences: [],
          actions: [{ type: 'skip-all' }],
          resolution: {
            status: 'unresolved',
            source: null,
            action: null,
            selectedRowNumber: null,
            skippedRowNumbers: [],
          },
        },
      ],
      readyToCommit: false,
      summary: {
        ...preview().summary,
        unresolvedDuplicateGroups: 1,
        duplicateGroups: 1,
        duplicateRows: 2,
      },
    }));
    await user.click(screen.getByRole('button', { name: 'Skip all' }));
    vi.mocked(api.commitRangeImport).mockResolvedValue({
      importId: draft().id,
      committedAt: '2026-12-01T00:00:00.000Z',
      brandId: 'brand-1',
      created: [],
      updated: [],
      skippedRows: [],
      unchanged: [{ styleId: 'style-real', styleNumber: 'HS-REAL', rowNumber: 4 }],
    });
    await user.click(screen.getByRole('button', { name: 'Import styles' }));
    expect(api.commitRangeImport).toHaveBeenCalledWith(draft().id, 'b'.repeat(64));
    expect(await screen.findByText('HS-REAL · row 4')).toBeTruthy();
    expect(screen.queryByText(/HS-GHOST/)).toBeNull();
  });

  it('reloads a stale commit preview and waits for another explicit import', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    await reachPreview(user, preview({
      existing: [
        {
          rowNumber: 2,
          styleNumber: 'HS-GHOST',
          existingStyleId: 'ghost',
          existingStyleNumber: 'HS-GHOST',
          relationships: 'preserved',
          conflicts: 0,
          fields: [],
        },
      ],
    }));
    vi.mocked(api.commitRangeImport).mockRejectedValue(
      new ApiError(409, 'The styles changed after you reviewed this preview. Review the sheet again before importing.', 'RANGE_IMPORT_STALE'),
    );
    vi.mocked(api.previewRangeImport).mockResolvedValue(preview({ previewToken: 'c'.repeat(64) }));
    await user.click(screen.getByRole('button', { name: 'Import styles' }));
    expect(await screen.findByText(/Review the sheet again before importing/)).toBeTruthy();
    expect(screen.queryByText('The sheet is on the range.')).toBeNull();
    expect(api.commitRangeImport).toHaveBeenCalledTimes(1);
    expect(api.previewRangeImport).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Import styles' })).toBeTruthy();
    expect(screen.queryByText(/HS-GHOST/)).toBeNull();
  });

  it('sends an expired draft back to the start and reloads a stale preview', async () => {
    const user = userEvent.setup();
    vi.mocked(api.createRangeImportFromPaste).mockRejectedValue(
      new ApiError(410, 'This import draft has expired. Upload the sheet again.', 'RANGE_IMPORT_EXPIRED'),
    );
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/expired/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();

    cleanup();
    const stalePreview = preview();
    vi.mocked(api.createRangeImportFromPaste).mockResolvedValue(draft());
    vi.mocked(api.updateRangeImport).mockResolvedValue(draft());
    vi.mocked(api.previewRangeImport).mockResolvedValue(stalePreview);
    vi.mocked(api.decideRangeImportDuplicate).mockRejectedValue(
      new ApiError(409, 'Saved choices no longer match this sheet. Preview the import again.', 'RANGE_IMPORT_STALE'),
    );
    renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    const withDuplicate = preview({
      duplicates: [
        {
          id: 'HS1',
          styleNumber: 'HS-1',
          normalizedStyleNumber: 'HS1',
          identical: true,
          requiresChoice: false,
          proposedAction: { type: 'use-row', rowNumber: 2 },
          match: { type: 'new' },
          rows: [{ rowNumber: 2, values: [{ field: 'name', header: 'Description', value: 'Coat' }] }],
          differences: [],
          actions: [{ type: 'skip-all' }],
          resolution: {
            status: 'resolved',
            source: 'proposed',
            action: { type: 'use-row', rowNumber: 2 },
            selectedRowNumber: 2,
            skippedRowNumbers: [],
          },
        },
      ],
    });
    await reachPreview(user, withDuplicate);
    expect(screen.getByText(/Suggested row 2/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Skip all' }));
    expect(await screen.findByText(/no longer match this sheet/)).toBeTruthy();
    expect(api.previewRangeImport).toHaveBeenCalledTimes(2);
  });

  it('asks before abandoning an unfinished import and ignores close while the upload is running', async () => {
    const user = userEvent.setup();
    let release: (value: RangeImportDraft) => void = () => undefined;
    vi.mocked(api.createRangeImportFromPaste).mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const { onClose } = renderModal();
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'rows');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('button', { name: 'Close' })).toHaveProperty('disabled', true);
    release(draft());
    expect(await screen.findByRole('button', { name: 'Preview' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave this import?' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Keep importing' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Leave import' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses the phone layout when the viewport is narrow', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('720'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    renderModal();
    expect(screen.getByRole('dialog').className).toContain('is-phone');
  });
});
