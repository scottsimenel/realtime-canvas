/**
 * Pure helper functions for TooltipInspector (Info card) bars and stats.
 */

let seq = 0;

/**
 * Generates a unique ID for a bar tracker.
 * @returns {string}
 */
export function newTrackerId() {
  seq += 1;
  return `tr_${Date.now()}_${seq}_${Math.random().toString(36).substring(2, 6)}`;
}

/**
 * Generates a unique ID for an attribute stat row.
 * @returns {string}
 */
export function newStatId() {
  seq += 1;
  return `st_${Date.now()}_${seq}_${Math.random().toString(36).substring(2, 6)}`;
}

/**
 * Clamps a bar tracker value between 0 and maxVal.
 * @param {number|string} value
 * @param {number|string} maxVal
 * @returns {number}
 */
export function clampTrackerValue(value, maxVal) {
  const parsedVal = typeof value === 'number' ? value : parseInt(value, 10);
  const parsedMax = typeof maxVal === 'number' ? maxVal : parseInt(maxVal, 10);
  const safeVal = Number.isFinite(parsedVal) ? parsedVal : 0;
  const safeMax = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 10;
  return Math.max(0, Math.min(safeMax, safeVal));
}

/**
 * Applies a signed delta to a bar tracker value and clamps to [0, maxVal].
 * @param {number|string} currentValue
 * @param {number} delta
 * @param {number|string} maxVal
 * @returns {number}
 */
export function adjustTrackerValue(currentValue, delta, maxVal) {
  const parsedCurrent = typeof currentValue === 'number' ? currentValue : parseInt(currentValue, 10);
  const safeCurrent = Number.isFinite(parsedCurrent) ? parsedCurrent : 0;
  const safeDelta = Number.isFinite(delta) ? delta : 0;
  return clampTrackerValue(safeCurrent + safeDelta, maxVal);
}

/**
 * Capitalizes a tracker color key for user-facing labels.
 * @param {string} color
 * @returns {string}
 */
export function formatTrackerColorLabel(color) {
  if (!color || typeof color !== 'string') return '';
  return color.charAt(0).toUpperCase() + color.slice(1);
}
