/** What the map must know about the island before its pack is on the device. A test compares it with content/. */
export const WIND = {
  concepts: ['wind.direction', 'wind.no-go', 'wind.points-of-sail', 'wind.trim', 'wind.manoeuvres'],
  /** Shown in the game, in this order: «I can: n of 5». */
  skills: ['steer', 'trim', 'tack', 'gybe', 'route'],
} as const;
