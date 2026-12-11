import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import type { RangeImportDraft, RangeImportPreview } from '../lib/range-import';
import type { StyleCard } from '../types';
import { BoardPage } from './Board';

vi.mock('../api', () => ({
  api: {
    listStyles: vi.fn(),
    listEmailAccounts: vi.fn().mockResolvedValue([]),
    listStyleOnBoard: vi.fn(),
    createRangeImportFromPaste: vi.fn(),
    updateRangeImport: vi.fn(),
    previewRangeImport: vi.fn(),
    commitRangeImport: vi.fn(),
  },
}));

const saved: StyleCard = {
  id: 'style-1',
  styleNumber: 'HS-1',
  name: 'Coat',
  listedAt: '2026-12-01T00:00:00.000Z',
  quantity: null,
  costFob: null,
  stage: null,
  status: null,
  brand: { id: 'brand-1', name: 'Studio', slug: 'studio' },
  fields: {},
  needsConfirmationCount: 0,
};

const imported: RangeImportDraft = {
  id: '11111111-1111-4111-8111-111111111111',
  filename: 'Pasted rows',
  format: 'paste',
  mimeType: 'text/plain',
  sizeBytes: 12,
  worksheetName: null,
  rowCount: 1,
  headers: ['Style #'],
  sampleRows: [],
  columns: [
    {
      index: 0,
      header: 'Style #',
      suggestedField: 'styleNumber',
      field: 'styleNumber',
      detected: true,
      required: true,
      committable: true,
      skipped: false,
      held: false,
      samples: [],
      needsConfirmation: false,
      duplicateHeader: false,
    },
  ],
  dates: [],
  dateOrder: null,
  dateChoiceRequired: false,
  warnings: [],
  errors: [],
  canProceed: true,
  status: 'mapping',
  createdAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-02T00:00:00.000Z',
};

const ready: RangeImportPreview = {
  importId: imported.id,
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
  newStyles: [],
  problems: [],
  duplicates: [],
  readyToCommit: true,
  previewToken: 'a'.repeat(64),
};

afterEach(() => {
  cleanup();
});

describe('range sheet entry points', () => {
  it('opens the import from an empty board and from a populated board', async () => {
    const user = userEvent.setup();
    vi.mocked(api.listStyles).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <BoardPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Upload sheet' }));
    expect(screen.getByRole('dialog', { name: 'Import your range sheet' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    vi.mocked(api.listStyles).mockResolvedValue([saved]);
    render(
      <MemoryRouter>
        <BoardPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Import range sheet' }));
    expect(screen.getAllByRole('dialog', { name: 'Import your range sheet' })).toHaveLength(1);
  });

  it('refreshes the board from the style list after a successful commit', async () => {
    const user = userEvent.setup();
    const styles: StyleCard[] = [];
    vi.mocked(api.listStyles).mockImplementation(async () => [...styles]);
    vi.mocked(api.createRangeImportFromPaste).mockResolvedValue(imported);
    vi.mocked(api.updateRangeImport).mockResolvedValue(imported);
    vi.mocked(api.previewRangeImport).mockResolvedValue(ready);
    vi.mocked(api.commitRangeImport).mockImplementation(async () => {
      styles.push(saved);
      return {
        importId: imported.id,
        committedAt: '2026-12-01T00:00:00.000Z',
        brandId: 'brand-1',
        created: [{ styleId: saved.id, styleNumber: saved.styleNumber, rowNumber: 2 }],
        updated: [],
        skippedRows: [],
        unchanged: [],
      };
    });

    render(
      <MemoryRouter>
        <BoardPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Upload sheet' }));
    await user.type(screen.getByLabelText('Paste spreadsheet data'), 'Style #\nHS-1');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Preview' }));
    await user.click(await screen.findByRole('button', { name: 'Import styles' }));
    expect(await screen.findByText('The sheet is on the range.')).toBeTruthy();
    expect(await screen.findByText('Coat')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Your range starts with one supplier email.' })).toBeNull();
    expect(vi.mocked(api.listStyles).mock.calls.length).toBeGreaterThan(1);
    expect(api.listStyleOnBoard).not.toHaveBeenCalled();
  });
});
