/**
 * Pure dice formula formatting and clamping helpers.
 * Keeps math and string formatting decoupled from JSX views.
 */

/**
 * Clamps a numeric dice modifier into the supported [-99, 99] integer range.
 * @param {number|string} value
 * @returns {number}
 */
export function clampDiceModifier(value) {
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(-99, Math.min(99, parsed));
}

/**
 * Clamps a custom die pool count into [0, 30].
 * @param {number|string} value
 * @returns {number}
 */
export function clampDiePoolCount(value) {
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(30, parsed));
}

/**
 * Clamps the d20 roll count into [0, 10].
 * @param {number|string} value
 * @returns {number}
 */
export function clampD20Count(value) {
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(10, parsed));
}

/**
 * Formats a non-zero integer modifier with an explicit sign (e.g. "+5", "-2").
 * Returns an empty string when zero or invalid.
 * @param {number} modifier
 * @returns {string}
 */
export function formatSignedModifier(modifier) {
  const safe = clampDiceModifier(modifier);
  if (safe === 0) return '';
  return safe > 0 ? `+${safe}` : `${safe}`;
}

/**
 * Formats a human-readable dice roll formula from either widget state or a roll payload.
 * Returns an empty string if no dice are included in the roll.
 * @param {object} params
 * @param {{ count?: number, mode?: string }} [params.d20]
 * @param {Array<{ type: number, count: number }>} [params.dice]
 * @param {number} [params.d20Count]
 * @param {string} [params.d20Mode]
 * @param {Record<string, number>} [params.mixedDice]
 * @param {number} [params.modifier]
 * @returns {string}
 */
export function formatDiceFormula({
  d20,
  dice,
  d20Count,
  d20Mode,
  mixedDice,
  modifier = 0,
} = {}) {
  const parts = [];

  const resolvedD20Count = d20 ? d20.count || 0 : d20Count || 0;
  const resolvedD20Mode = d20 ? d20.mode || 'normal' : d20Mode || 'normal';

  if (resolvedD20Count > 0) {
    let modeSuffix = '';
    if (resolvedD20Mode === 'advantage') modeSuffix = ' (Adv)';
    else if (resolvedD20Mode === 'disadvantage') modeSuffix = ' (Dis)';
    parts.push(`${resolvedD20Count}d20${modeSuffix}`);
  }

  if (Array.isArray(dice)) {
    dice.forEach((group) => {
      if (group && group.count > 0) {
        parts.push(`${group.count}d${group.type}`);
      }
    });
  } else if (mixedDice && typeof mixedDice === 'object') {
    Object.entries(mixedDice).forEach(([key, count]) => {
      if (count > 0) {
        parts.push(`${count}${key}`);
      }
    });
  }

  if (parts.length === 0) return '';

  const base = parts.join(' + ');
  const safeMod = clampDiceModifier(modifier);
  if (safeMod > 0) return `${base} + ${safeMod}`;
  if (safeMod < 0) return `${base} - ${Math.abs(safeMod)}`;
  return base;
}

/**
 * Determines whether a roll breakdown should display a numeric Total value.
 * Plain single-d20 rolls with zero modifier already show their value on the die face.
 * @param {object} roll
 * @returns {boolean}
 */
export function shouldShowRollTotal(roll) {
  if (!roll) return false;
  const hasPool = Array.isArray(roll.dice) && roll.dice.length > 0;
  const hasModifier = typeof roll.modifier === 'number' && roll.modifier !== 0;
  const hasMultipleD20 = Boolean(roll.d20 && roll.d20.count > 1);
  return hasPool || hasModifier || hasMultipleD20;
}
