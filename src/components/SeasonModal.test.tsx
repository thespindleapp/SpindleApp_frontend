import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import type { Season } from '../types';
import { SeasonModal } from './SeasonModal';

vi.mock('../api', () => ({
  api: {
    createSeason: vi.fn(),
    updateSeason: vi.fn(),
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
  styleCount: 8,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

describe('SeasonModal', () => {
  it('creates a season using preset chips and forwards startImport preference', async () => {
    const user = userEvent.setup();
    const created: Season = {
      ...aw26,
      id: 'season-resort27',
      name: 'Resort 27',
      slug: 'resort-27',
      styleCount: 0,
    };
    vi.mocked(api.createSeason).mockResolvedValueOnce(created);
    const onSaved = vi.fn();

    render(
      <SeasonModal
        open
        mode="create"
        season={null}
        seasons={[aw26]}
        forwardAddress="studio@in.spindle.app"
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    expect(screen.getByRole('heading', { name: 'New season' })).toBeTruthy();
    expect(screen.getByText(/Same address, studio@in\.spindle\.app/i)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Resort 27' }));
    await user.click(screen.getByRole('radio', { name: /Import a range sheet/i }));
    await user.click(screen.getByRole('button', { name: 'Create Resort 27' }));

    await waitFor(() => {
      expect(api.createSeason).toHaveBeenCalledWith({
        name: 'Resort 27',
        status: 'IN_PRODUCTION',
        isCurrent: true,
      });
    });
    expect(onSaved).toHaveBeenCalledWith(created, { startImport: true });
  });

  it('validates blank and duplicate season names before hitting the API', async () => {
    const user = userEvent.setup();

    render(
      <SeasonModal
        open
        mode="create"
        season={null}
        seasons={[aw26]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Other' }));
    await user.click(screen.getByRole('button', { name: 'Create season' }));
    expect(screen.getByRole('alert').textContent).toContain('Enter a season name.');
    expect(api.createSeason).not.toHaveBeenCalled();

    const input = screen.getByLabelText('Season name');
    await user.type(input, 'aw26');
    await user.click(screen.getByRole('button', { name: 'Create aw26' }));
    expect(screen.getByRole('alert').textContent).toContain('AW26 already exists in this workspace.');
    expect(api.createSeason).not.toHaveBeenCalled();
  });

  it('edits an existing season, prevents archived current status, and displays API errors', async () => {
    const user = userEvent.setup();
    vi.mocked(api.updateSeason).mockRejectedValueOnce(new Error('Season update failed'));

    render(
      <SeasonModal
        open
        mode="edit"
        season={aw26}
        seasons={[aw26]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Edit season' })).toBeTruthy();
    const currentToggle = screen.getByRole('checkbox') as HTMLInputElement;
    expect(currentToggle.checked).toBe(true);

    await user.click(screen.getByRole('radio', { name: /Archived/i }));
    expect(currentToggle.disabled).toBe(true);
    expect(currentToggle.checked).toBe(false);

    const input = screen.getByLabelText('Season name');
    await user.clear(input);
    await user.type(input, 'AW26 Final');
    await user.click(screen.getByRole('button', { name: 'Save season' }));

    await waitFor(() => {
      expect(api.updateSeason).toHaveBeenCalledWith('season-aw26', {
        name: 'AW26 Final',
        status: 'ARCHIVED',
        isCurrent: false,
      });
    });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Season update failed');
  });

  it('disables actions while saving', async () => {
    const user = userEvent.setup();
    let resolveSave!: (value: Season) => void;
    vi.mocked(api.createSeason).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );

    render(
      <SeasonModal
        open
        mode="create"
        season={null}
        seasons={[]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create SS27' }));

    const creatingBtn = (await screen.findByRole('button', { name: 'Creating…' })) as HTMLButtonElement;
    expect(creatingBtn.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true);

    resolveSave({
      ...aw26,
      id: 'season-ss27',
      name: 'SS27',
      slug: 'ss27',
      styleCount: 0,
    });

    await waitFor(() => {
      expect(api.createSeason).toHaveBeenCalledTimes(1);
    });
  });
});
