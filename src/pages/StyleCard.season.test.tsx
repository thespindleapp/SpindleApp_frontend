import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import type { Season, StyleCard } from '../types';
import { StyleCardPage } from './StyleCard';

vi.mock('../api', () => ({
  api: {
    getStyle: vi.fn(),
    listEmails: vi.fn(),
    listSeasons: vi.fn(),
    assignStyleSeason: vi.fn(),
    listStyleOnBoard: vi.fn(),
    getAttachmentBlob: vi.fn(async () => new Blob([new Uint8Array([1])], { type: 'image/png' })),
    listEmailAccounts: vi.fn().mockResolvedValue([]),
  },
}));

beforeEach(() => {
  Object.assign(URL, {
    createObjectURL: vi.fn(() => 'blob:style-thumb'),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const aw26: Season = {
  id: 'season-aw26',
  workspaceId: 'ws-1',
  name: 'AW26',
  slug: 'aw26',
  status: 'IN_PRODUCTION',
  isCurrent: true,
  styleCount: 4,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const ss27: Season = {
  id: 'season-ss27',
  workspaceId: 'ws-1',
  name: 'SS27',
  slug: 'ss27',
  status: 'IN_PRODUCTION',
  isCurrent: false,
  styleCount: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function makeStyle(overrides: Partial<StyleCard> = {}): StyleCard {
  return {
    id: 'style-1',
    styleNumber: 'AW-101',
    name: 'Wool Trench',
    listedAt: '2026-10-02T00:00:00.000Z',
    quantity: 400,
    costFob: 25,
    stage: 'PP',
    status: null,
    seasonId: null,
    seasonRecord: null,
    brand: { id: 'b1', name: 'Studio', slug: 'studio' },
    needsConfirmationCount: 0,
    fieldRevisions: [],
    fields: {},
    ...overrides,
  };
}

function renderCard() {
  return render(
    <MemoryRouter initialEntries={['/styles/style-1']}>
      <Routes>
        <Route path="/styles/:styleId" element={<StyleCardPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('StyleCard season assignment and display', () => {
  it('shows unassigned state for styles without a season and assigns one via Move to season', async () => {
    const user = userEvent.setup();
    const initial = makeStyle();
    const moved = makeStyle({
      seasonId: 'season-aw26',
      seasonRecord: {
        id: 'season-aw26',
        name: 'AW26',
        slug: 'aw26',
        status: 'IN_PRODUCTION',
        isCurrent: true,
      },
    });

    vi.mocked(api.getStyle).mockResolvedValue(initial);
    vi.mocked(api.listEmails).mockResolvedValue([]);
    vi.mocked(api.listSeasons).mockResolvedValue({ items: [aw26, ss27], unassignedCount: 1 });
    vi.mocked(api.assignStyleSeason).mockResolvedValue(moved);

    renderCard();

    expect(await screen.findByText('No season')).toBeTruthy();
    expect(screen.getByText('Not assigned to a season yet')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Move' }));
    const menu = await screen.findByRole('menu', { name: 'Move to season' });
    await user.click(within(menu).getByRole('menuitemradio', { name: /AW26/i }));

    await waitFor(() => {
      expect(api.assignStyleSeason).toHaveBeenCalledWith('style-1', 'season-aw26');
    });
    expect(await screen.findByText('Current season')).toBeTruthy();
    expect(screen.getByText('AW26 range')).toBeTruthy();
  });

  it('allows moving to another season or removing a style from its season', async () => {
    const user = userEvent.setup();
    const assigned = makeStyle({
      seasonId: 'season-aw26',
      seasonRecord: {
        id: 'season-aw26',
        name: 'AW26',
        slug: 'aw26',
        status: 'IN_PRODUCTION',
        isCurrent: true,
      },
    });
    const cleared = makeStyle({ seasonId: null, seasonRecord: null });

    vi.mocked(api.getStyle).mockResolvedValue(assigned);
    vi.mocked(api.listEmails).mockResolvedValue([]);
    vi.mocked(api.listSeasons).mockResolvedValue({ items: [aw26, ss27], unassignedCount: 0 });
    vi.mocked(api.assignStyleSeason).mockResolvedValue(cleared);

    renderCard();

    await screen.findByText('Current season');
    await user.click(screen.getByRole('button', { name: 'Move' }));
    const menu = await screen.findByRole('menu', { name: 'Move to season' });

    await user.click(within(menu).getByRole('menuitem', { name: 'Remove from season' }));
    await waitFor(() => {
      expect(api.assignStyleSeason).toHaveBeenCalledWith('style-1', null);
    });
    expect(await screen.findByText('No season')).toBeTruthy();
  });

  it('handles loading, empty, and error states in the Move to season popover', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getStyle).mockResolvedValue(makeStyle());
    vi.mocked(api.listEmails).mockResolvedValue([]);
    vi.mocked(api.listSeasons)
      .mockRejectedValueOnce(new Error('Failed to load seasons'))
      .mockResolvedValueOnce({ items: [], unassignedCount: 0 });

    renderCard();

    await screen.findByText('No season');
    await user.click(screen.getByRole('button', { name: 'Move' }));

    const menu = await screen.findByRole('menu', { name: 'Move to season' });
    expect(within(menu).getByText('Failed to load seasons')).toBeTruthy();

    await user.click(within(menu).getByRole('button', { name: 'Retry' }));
    expect(await within(menu).findByText(/No seasons yet\./i)).toBeTruthy();
    expect(within(menu).getByRole('link', { name: 'Create a season on the Range board' })).toBeTruthy();
  });
});
