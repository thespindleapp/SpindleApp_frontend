import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import type { Season, StyleCard } from '../types';
import { BoardPage } from './Board';

vi.mock('../api', () => ({
  api: {
    listStyles: vi.fn(),
    listSeasons: vi.fn(),
    createSeason: vi.fn(),
    updateSeason: vi.fn(),
    listEmailAccounts: vi.fn().mockResolvedValue([]),
  },
}));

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
  styleCount: 1,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const ss26: Season = {
  id: 'season-ss26',
  workspaceId: 'ws-1',
  name: 'SS26',
  slug: 'ss26',
  status: 'ARCHIVED',
  isCurrent: false,
  styleCount: 1,
  createdAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
};

function style(overrides: Partial<StyleCard> = {}): StyleCard {
  return {
    id: 'style-1',
    styleNumber: 'AW-101',
    name: 'Wool Trench',
    listedAt: '2026-10-02T00:00:00.000Z',
    quantity: 400,
    costFob: 25,
    stage: 'PP',
    status: null,
    seasonId: 'season-aw26',
    seasonRecord: {
      id: 'season-aw26',
      name: 'AW26',
      slug: 'aw26',
      status: 'IN_PRODUCTION',
      isCurrent: true,
    },
    brand: { id: 'b1', name: 'Studio', slug: 'studio' },
    fields: {},
    needsConfirmationCount: 0,
    ...overrides,
  };
}

describe('Range Board season management', () => {
  it('switches seasons, filters unassigned styles, clears the season filter pill, and renders Season in the table', async () => {
    const user = userEvent.setup();
    const awStyle = style();
    const ssStyle = style({
      id: 'style-2',
      styleNumber: 'SS-202',
      name: 'Linen Shirt',
      seasonId: 'season-ss26',
      seasonRecord: {
        id: 'season-ss26',
        name: 'SS26',
        slug: 'ss26',
        status: 'ARCHIVED',
        isCurrent: false,
      },
    });
    const unassignedStyle = style({
      id: 'style-3',
      styleNumber: 'UN-303',
      name: 'Carryall Tote',
      seasonId: null,
      seasonRecord: null,
    });

    vi.mocked(api.listStyles).mockResolvedValue([awStyle, ssStyle, unassignedStyle]);
    vi.mocked(api.listSeasons).mockResolvedValue({
      items: [aw26, ss26],
      unassignedCount: 1,
    });

    render(
      <MemoryRouter>
        <BoardPage />
      </MemoryRouter>,
    );

    // Defaults to current season AW26 because AW26 already has styles.
    expect(await screen.findByText('Wool Trench')).toBeTruthy();
    expect(screen.queryByText('Linen Shirt')).toBeNull();
    expect(document.querySelector('.range-showing')?.textContent).toContain('Showing 1 of 1 styles');

    // Open season switcher and pick "No season"
    await user.click(screen.getByRole('button', { name: 'AW26' }));
    const menu = screen.getByRole('menu', { name: 'Seasons' });
    expect(within(menu).getByText('AW26')).toBeTruthy();
    expect(within(menu).getByText('SS26')).toBeTruthy();

    await user.click(within(menu).getByRole('menuitemradio', { name: /No season/i }));
    expect(screen.getByText('Carryall Tote')).toBeTruthy();
    expect(screen.queryByText('Wool Trench')).toBeNull();

    // Clear season filter pill to show all seasons
    await user.click(screen.getByRole('button', { name: 'Clear season filter' }));
    expect(screen.getByText('Wool Trench')).toBeTruthy();
    expect(screen.getByText('Linen Shirt')).toBeTruthy();
    expect(screen.getByText('Carryall Tote')).toBeTruthy();

    // Switch to Table view, turn on Season column in Fields, and inspect the table cells
    await user.click(screen.getByRole('button', { name: 'Table' }));
    await user.click(screen.getByRole('button', { name: /Fields/i }));
    await user.click(screen.getByRole('checkbox', { name: /Season/i }));
    expect(screen.getAllByText('SS26').length).toBeGreaterThanOrEqual(1);
    const toteRow = screen.getByText('Carryall Tote').closest('.range-table-row');
    expect(toteRow?.textContent).toContain('—');
  });

  it('creates and edits a season directly from the Range board', async () => {
    const user = userEvent.setup();
    const created: Season = {
      id: 'season-ss27',
      workspaceId: 'ws-1',
      name: 'SS27',
      slug: 'ss27',
      status: 'IN_PRODUCTION',
      isCurrent: true,
      styleCount: 0,
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };
    const renamed: Season = {
      ...created,
      name: 'Spring / Summer 27',
      slug: 'spring-summer-27',
    };
    let boardSeasons: Season[] = [aw26];
    vi.mocked(api.listStyles).mockResolvedValue([style()]);
    vi.mocked(api.listSeasons).mockImplementation(async () => ({
      items: boardSeasons,
      unassignedCount: 0,
    }));
    vi.mocked(api.createSeason).mockImplementationOnce(async () => {
      boardSeasons = [created, { ...aw26, isCurrent: false }];
      return created;
    });
    vi.mocked(api.updateSeason).mockImplementationOnce(async () => {
      boardSeasons = [renamed, { ...aw26, isCurrent: false }];
      return renamed;
    });

    render(
      <MemoryRouter>
        <BoardPage />
      </MemoryRouter>,
    );

    await screen.findByText('Wool Trench');

    // Create SS27 via + Season
    await user.click(screen.getByRole('button', { name: '+ Season' }));
    await user.click(screen.getByRole('button', { name: 'Create SS27' }));

    await waitFor(() => {
      expect(api.createSeason).toHaveBeenCalledWith({
        name: 'SS27',
        status: 'IN_PRODUCTION',
        isCurrent: true,
      });
    });

    // Chip selects SS27 immediately
    const switcher = await screen.findByRole('button', { name: 'SS27' });
    await user.click(switcher);

    // Edit SS27 from menu
    await user.click(screen.getByRole('button', { name: 'Edit SS27' }));
    const input = screen.getByLabelText('Season name');
    await user.clear(input);
    await user.type(input, 'Spring / Summer 27');
    await user.click(screen.getByRole('button', { name: 'Save season' }));

    await waitFor(() => {
      expect(api.updateSeason).toHaveBeenCalledWith('season-ss27', {
        name: 'Spring / Summer 27',
        status: 'IN_PRODUCTION',
        isCurrent: true,
      });
    });
    expect(await screen.findByRole('button', { name: 'Spring / Summer 27' })).toBeTruthy();
  });

  it('handles empty and API error states with retry in the season menu', async () => {
    const user = userEvent.setup();
    vi.mocked(api.listStyles).mockResolvedValue([]);
    vi.mocked(api.listSeasons)
      .mockRejectedValueOnce(new Error('Could not reach seasons API'))
      .mockResolvedValueOnce({ items: [], unassignedCount: 0 });

    render(
      <MemoryRouter>
        <BoardPage />
      </MemoryRouter>,
    );

    const chip = await screen.findByRole('button', { name: 'SS27' });
    await user.click(chip);

    const menu = screen.getByRole('menu', { name: 'Seasons' });
    expect(within(menu).getByText('Could not reach seasons API')).toBeTruthy();

    await user.click(within(menu).getByRole('button', { name: 'Retry' }));
    expect(
      await within(menu).findByText('No seasons yet. Create one to organise styles by season.'),
    ).toBeTruthy();
  });
});
