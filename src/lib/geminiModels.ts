// Default models ordered by capability and efficiency (Gemini 3.x series)
export const DEFAULT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-flash-latest',
];

/**
 * Filter and sort available models so fast/flash models come first.
 * Excludes decommissioned 1.x/2.x models and non-text/tts/image models.
 */
export function prioritizeModels(models: string[]): string[] {
  const filtered = models.filter((m) =>
    !m.includes('embedding') &&
    !m.includes('imagen') &&
    !m.includes('aqa') &&
    !m.includes('tts') &&
    !m.includes('image') &&
    !m.includes('clip') &&
    !m.includes('banana') &&
    !m.includes('robotics') &&
    !m.includes('transcribe') &&
    !m.includes('lyria') &&
    !m.includes('gemini-2.') &&
    !m.includes('gemini-1.') &&
    !m.includes('gemini-1.5') &&
    !m.includes('gemini-2.0') &&
    !m.includes('gemini-2.5')
  );

  return filtered.sort((a, b) => {
    if (a.includes('3.5-flash-lite') && !b.includes('3.5-flash-lite')) return -1;
    if (!a.includes('3.5-flash-lite') && b.includes('3.5-flash-lite')) return 1;

    if (a.includes('3.6-flash') && !b.includes('3.6-flash')) return -1;
    if (!a.includes('3.6-flash') && b.includes('3.6-flash')) return 1;

    if (a.includes('flash-lite-latest') && !b.includes('flash-lite-latest')) return -1;
    if (!a.includes('flash-lite-latest') && b.includes('flash-lite-latest')) return 1;

    if (a.includes('3-flash-preview') && !b.includes('3-flash-preview')) return -1;
    if (!a.includes('3-flash-preview') && b.includes('3-flash-preview')) return 1;

    if (a.includes('3.8-flash') && !b.includes('3.8-flash')) return -1;
    if (!a.includes('3.8-flash') && b.includes('3.8-flash')) return 1;

    const aFlash = a.includes('flash');
    const bFlash = b.includes('flash');
    if (aFlash && !bFlash) return -1;
    if (!aFlash && bFlash) return 1;

    return 0;
  });
}
