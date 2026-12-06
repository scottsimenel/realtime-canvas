import { describe, expect, test } from 'vitest';
import {
  clampTrackerValue,
  adjustTrackerValue,
  formatTrackerColorLabel,
  newTrackerId,
  newStatId,
} from '../tooltipMath.js';

describe('tooltipMath helpers', () => {
  test('clampTrackerValue clamps between 0 and maxVal', () => {
    expect(clampTrackerValue(-5, 20)).toBe(0);
    expect(clampTrackerValue(25, 20)).toBe(20);
    expect(clampTrackerValue(12, 20)).toBe(12);
    expect(clampTrackerValue('8', '15')).toBe(8);
  });

  test('adjustTrackerValue applies signed deltas and clamps', () => {
    expect(adjustTrackerValue(10, -4, 20)).toBe(6);
    expect(adjustTrackerValue(10, -15, 20)).toBe(0);
    expect(adjustTrackerValue(10, 15, 20)).toBe(20);
  });

  test('formatTrackerColorLabel capitalizes color names', () => {
    expect(formatTrackerColorLabel('red')).toBe('Red');
    expect(formatTrackerColorLabel('amber')).toBe('Amber');
    expect(formatTrackerColorLabel('')).toBe('');
  });

  test('generates unique tracker and stat IDs', () => {
    expect(newTrackerId()).not.toBe(newTrackerId());
    expect(newStatId()).not.toBe(newStatId());
  });
});
