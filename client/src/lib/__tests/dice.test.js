import { describe, expect, it } from 'vitest';
import {
  clampD20Count,
  clampDiceModifier,
  clampDiePoolCount,
  formatDiceFormula,
  formatSignedModifier,
  shouldShowRollTotal,
} from '../dice.js';

describe('dice formula and clamping helpers', () => {
  it('clamps modifiers, pool counts, and d20 counts safely', () => {
    expect(clampDiceModifier(150)).toBe(99);
    expect(clampDiceModifier(-120)).toBe(-99);
    expect(clampDiceModifier('abc')).toBe(0);
    expect(clampDiceModifier('-4')).toBe(-4);

    expect(clampDiePoolCount(-3)).toBe(0);
    expect(clampDiePoolCount(45)).toBe(30);
    expect(clampDiePoolCount('6')).toBe(6);

    expect(clampD20Count(-1)).toBe(0);
    expect(clampD20Count(12)).toBe(10);
    expect(clampD20Count('2')).toBe(2);
  });

  it('formats signed modifiers and dice formulas', () => {
    expect(formatSignedModifier(0)).toBe('');
    expect(formatSignedModifier(5)).toBe('+5');
    expect(formatSignedModifier(-3)).toBe('-3');

    expect(formatDiceFormula({ d20Count: 0, mixedDice: {}, modifier: 5 })).toBe('');
    expect(
      formatDiceFormula({
        d20Count: 1,
        d20Mode: 'advantage',
        mixedDice: { d6: 2, d4: 0 },
        modifier: 5,
      })
    ).toBe('1d20 (Adv) + 2d6 + 5');
    expect(
      formatDiceFormula({
        d20: { count: 1, mode: 'disadvantage' },
        dice: [{ type: 8, count: 1 }],
        modifier: -2,
      })
    ).toBe('1d20 (Dis) + 1d8 - 2');
  });

  it('determines when roll total should be displayed', () => {
    expect(shouldShowRollTotal({ d20: { count: 1 }, dice: [], modifier: 0 })).toBe(false);
    expect(shouldShowRollTotal({ d20: { count: 1 }, dice: [], modifier: 3 })).toBe(true);
    expect(shouldShowRollTotal({ d20: { count: 2 }, dice: [], modifier: 0 })).toBe(true);
    expect(shouldShowRollTotal({ d20: null, dice: [{ type: 6, count: 2 }], modifier: 0 })).toBe(true);
  });
});
