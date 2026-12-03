/**
 * Parse "HH:MM" into minutes from midnight (0..1439).
 */
export function parseTimeToMinutes(hhmm: string, fallbackMinutes: number): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) return fallbackMinutes;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Determine if a UTC timestamp falls within the configured [start, end) peak window.
 */
export function isInPeakWindow(
  timestamp: Date,
  peakHoursStart: string = '18:00',
  peakHoursEnd: string = '22:00',
): boolean {
  const startMin = parseTimeToMinutes(peakHoursStart, 18 * 60);
  const endMin = parseTimeToMinutes(peakHoursEnd, 22 * 60);
  const currentMin = timestamp.getUTCHours() * 60 + timestamp.getUTCMinutes();

  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight wrap-around (e.g. 22:00 -> 06:00)
  return currentMin >= startMin || currentMin < endMin;
}
