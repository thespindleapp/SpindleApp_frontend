import { describe, expect, it } from 'vitest';
import type { Season, StyleCard } from '../types';
import {
  defaultSeasonSelection,
  filterStylesBySeason,
  seasonStatusLabel,
  styleSeasonId,
  styleSeasonName,
  validateSeasonName,
} from './seasons';

function makeSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: 'season-1',
    workspaceId: 'ws-1',
    name: 'AW26',
    slug: 'aw26',
    status: 'IN_PRODUCTION',
    isCurrent: true,
    styleCount: 2,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeStyle(overrides: Partial<StyleCard> = {}): StyleCard {
  return {
    id: 'style-1',
    styleNumber: 'AB-101',
    name: 'Pleated Trouser',
    listedAt: '2026-10-02T00:00:00.000Z',
    quantity: 500,
    costFob: 18,
    stage: 'PP',
    status: null,
    brand: { id: 'b1', name: 'Studio', slug: 'studio' },
    fields: {},
    needsConfirmationCount: 0,
    ...overrides,
  };
}

describe('season helpers', () => {
  it('formats status labels cleanly for current, in-production, and archived seasons', () => {
    expect(seasonStatusLabel({ isCurrent: true, status: 'IN_PRODUCTION' })).toBe(
      'Current season · new styles go here',
    );
    expect(seasonStatusLabel({ isCurrent: true, status: 'IN_PRODUCTION' }, { compact: true })).toBe(
      'Current season',
    );
    expect(seasonStatusLabel({ isCurrent: false, status: 'IN_PRODUCTION' })).toBe('In production');
    expect(seasonStatusLabel({ isCurrent: false, status: 'ARCHIVED' })).toBe('Archived');
  });

  it('resolves style season id and name, falling back to season field fact text when unlinked', () => {
    const linked = makeStyle({
      seasonId: 'season-1',
      seasonRecord: {
        id: 'season-1',
        name: 'AW26',
        slug: 'aw26',
        status: 'IN_PRODUCTION',
        isCurrent: true,
      },
    });
    expect(styleSeasonId(linked)).toBe('season-1');
    expect(styleSeasonName(linked)).toBe('AW26');

    const unassigned = makeStyle();
    expect(styleSeasonId(unassigned)).toBeNull();
    expect(styleSeasonName(unassigned)).toBeNull();

    const fieldOnly = makeStyle({
      fields: {
        season: {
          field: 'season',
          confirmationId: 'conf-s',
          emailId: 'e1',
          sourceSubject: 'Re: AB-101',
          proposedValue: 'SS27',
          confirmedValue: 'SS27',
          displayValue: 'SS27',
          confirmationStatus: 'CONFIRMED',
          evidence: null,
          confirmedBy: 'u1',
          confirmedAt: '2026-10-02T00:00:00.000Z',
          source: 'PARSER',
          proposedDiffersFromConfirmed: false,
        },
      },
    });
    expect(styleSeasonId(fieldOnly)).toBeNull();
    expect(styleSeasonName(fieldOnly)).toBe('SS27');
  });

  it('filters styles by ALL, UNASSIGNED, or specific season id', () => {
    const s1 = makeStyle({ id: 's1', seasonId: 'season-1' });
    const s2 = makeStyle({ id: 's2', seasonId: null });
    const s3 = makeStyle({ id: 's3', seasonId: 'season-2' });

    expect(filterStylesBySeason([s1, s2, s3], 'ALL').map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(filterStylesBySeason([s1, s2, s3], 'UNASSIGNED').map((s) => s.id)).toEqual(['s2']);
    expect(filterStylesBySeason([s1, s2, s3], 'season-1').map((s) => s.id)).toEqual(['s1']);
  });

  it('defaults to ALL when existing styles are unassigned and current season has no styles yet', () => {
    const current = makeSeason({ id: 'season-1', isCurrent: true });
    const unassignedStyle = makeStyle({ id: 's1', seasonId: null });
    expect(defaultSeasonSelection([current], [unassignedStyle])).toBe('ALL');

    const assignedStyle = makeStyle({ id: 's2', seasonId: 'season-1' });
    expect(defaultSeasonSelection([current], [unassignedStyle, assignedStyle])).toBe('season-1');
    expect(defaultSeasonSelection([], [unassignedStyle])).toBe('ALL');
  });

  it('validates empty, non-alphanumeric, overly long, and duplicate season names', () => {
    const existing = [
      makeSeason({ id: 'season-1', name: 'AW26', slug: 'aw26' }),
      makeSeason({ id: 'season-2', name: 'Resort 27', slug: 'resort-27' }),
    ];

    expect(validateSeasonName('   ', existing)).toBe('Enter a season name.');
    expect(validateSeasonName('---', existing)).toBe('Season name must contain letters or numbers.');
    expect(validateSeasonName('A'.repeat(41), existing)).toBe('Season name must be 40 characters or less.');
    expect(validateSeasonName('aw26', existing)).toBe('AW26 already exists in this workspace.');
    expect(validateSeasonName('Resort-27', existing)).toBe('Resort 27 already exists in this workspace.');
    expect(validateSeasonName('AW26', existing, 'season-1')).toBeNull();
    expect(validateSeasonName('SS27', existing)).toBeNull();
  });
});
