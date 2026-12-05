/**
 * src/lib/impact-statistics-display.ts
 * Pure Display Helpers for Verified Impact Counters
 *
 * Story: LBW-57 (Icon normalization and responsive counter typography)
 */

const ICON_EMOJI_NORMALIZED_MAP: Record<string, string> = {
  users: '👥',
  usergroup: '👥',
  people: '👥',
  community: '👥',
  eye: '👁️',
  vision: '👁️',
  treepine: '🌲',
  trees: '🌲',
  tree: '🌲',
  leaf: '🌿',
  leaves: '🌿',
  sprout: '🌿',
  environment: '🌿',
  hearthandshake: '🤝',
  handshake: '🤝',
  relief: '🤝',
  graduationcap: '🎓',
  education: '🎓',
  school: '🎓',
  award: '🏅',
  trophy: '🏅',
  milestone: '🏅',
  heart: '❤️',
  charity: '❤️',
  sparkles: '✨',
};

/**
 * Resolves a stored icon identifier (PascalCase, lowercase, snake_case, or kebab-case)
 * to a decorative emoji with a safe fallback for unknown/empty values.
 */
export function resolveImpactIconEmoji(iconName?: string | null): string {
  if (typeof iconName !== 'string') {
    return '✨';
  }

  const normalizedKey = iconName
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (!normalizedKey) {
    return '✨';
  }

  return ICON_EMOJI_NORMALIZED_MAP[normalizedKey] ?? '✨';
}

/**
 * Selects responsive counter typography classes calibrated for the formatted string length
 * and grid column density so long values fit cleanly inside cards without clipping.
 */
export function getCounterTypographyClass(formattedValue: string, cardCount: number = 4): string {
  const length = formattedValue.length;
  const isDenseDesktopGrid = cardCount >= 4;

  if (length <= 7) {
    return 'text-3xl sm:text-4xl lg:text-4xl xl:text-5xl';
  }

  if (length <= 11) {
    return isDenseDesktopGrid
      ? 'text-2xl sm:text-3xl lg:text-[1.65rem] xl:text-[1.85rem]'
      : 'text-3xl sm:text-4xl';
  }

  if (length <= 15) {
    return isDenseDesktopGrid ? 'text-xl sm:text-2xl xl:text-2xl' : 'text-2xl sm:text-3xl';
  }

  return isDenseDesktopGrid
    ? 'text-lg sm:text-xl xl:text-xl break-words'
    : 'text-xl sm:text-2xl break-words';
}
