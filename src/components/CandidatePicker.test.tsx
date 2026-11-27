import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import type { ConfirmationRow } from '../types';
import { CandidatePicker } from './CandidatePicker';

vi.mock('../api', () => ({
  api: { confirm: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function row(overrides: Partial<ConfirmationRow> = {}): ConfirmationRow {
  return {
    id: 'conf-1',
    field: 'styleNumber',
    styleId: null,
    emailId: 'email-1',
    status: 'PENDING',
    proposedValue: '3401069',
    confirmedValue: null,
    alternatives: ['3401069', '7456622'],
    evidence: null,
    source: 'PARSER',
    reason: 'Style number detected, but no style card could be created.',
    isCurrent: true,
    confirmedById: null,
    resolvedAt: null,
    email: { id: 'email-1', subject: 'Style 3401069' },
    style: null,
    ...overrides,
  };
}

describe('CandidatePicker', () => {
  it('lists each style number once and does not ask for a click', () => {
    render(
      <MemoryRouter>
        <CandidatePicker row={row()} onResolved={() => undefined} />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: 'Use this style' })).toBeNull();
    expect(screen.getAllByText('3401069')).toHaveLength(1);
    expect(screen.getByText('7456622')).toBeTruthy();
    expect(api.confirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('combobox', { name: 'Brand' })).toBeNull();
  });
});
