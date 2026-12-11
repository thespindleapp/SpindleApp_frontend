import type { Season, StyleCard } from '../types';
import { displayFact } from './range';

export const SEASON_PRESETS = ['SS27', 'AW27', 'Resort 27'] as const;

export type SeasonFilterValue = 'ALL' | 'UNASSIGNED' | string;

export function seasonStatusLabel(
  season: Pick<Season, 'isCurrent' | 'status'>,
  options?: { compact?: boolean },
): string {
  if (season.isCurrent) {
    return options?.compact ? 'Current season' : 'Current season · new styles go here';
  }
  if (season.status === 'ARCHIVED') {
    return 'Archived';
  }
  return 'In production';
}

export function styleSeasonId(style: Pick<StyleCard, 'seasonId' | 'seasonRecord'>): string | null {
  return style.seasonRecord?.id ?? style.seasonId ?? null;
}

export function styleSeasonName(style: Pick<StyleCard, 'seasonRecord' | 'fields'>): string | null {
  if (style.seasonRecord?.name) return style.seasonRecord.name;
  const fieldFact = displayFact(style.fields.season);
  return fieldFact.text === '—' ? null : fieldFact.text;
}

export function filterStylesBySeason(styles: StyleCard[], selectedSeason: SeasonFilterValue): StyleCard[] {
  if (selectedSeason === 'ALL') return styles;
  if (selectedSeason === 'UNASSIGNED') {
    return styles.filter((style) => styleSeasonId(style) === null);
  }
  return styles.filter((style) => styleSeasonId(style) === selectedSeason);
}

export function defaultSeasonSelection(seasons: Season[], styles: StyleCard[]): SeasonFilterValue {
  if (!Array.isArray(seasons) || seasons.length === 0) return 'ALL';
  const current = seasons.find((season) => season.isCurrent) ?? seasons[0];
  if (!current) return 'ALL';
  const safeStyles = Array.isArray(styles) ? styles : [];
  const hasUnassigned = safeStyles.some((style) => styleSeasonId(style) === null);
  const currentHasStyles = safeStyles.some((style) => styleSeasonId(style) === current.id);
  if (safeStyles.length > 0 && hasUnassigned && !currentHasStyles) {
    return 'ALL';
  }
  return current.id;
}

export function validateSeasonName(rawName: string, seasons: Season[], editingId?: string | null): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) return 'Enter a season name.';
  if (trimmed.length > 40) return 'Season name must be 40 characters or less.';
  const normalized = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!normalized) return 'Season name must contain letters or numbers.';
  const duplicate = seasons.find((season) => season.id !== editingId && season.slug === normalized);
  if (duplicate) return `${duplicate.name} already exists in this workspace.`;
  return null;
}
