import { describe, expect, test } from 'vitest';
import {
  isEditableTarget,
  sanitizeRoomCodeInput,
  normalizeRoomCodeForJoin,
  clampPopoverPosition,
  loadSavedProfile,
  saveProfile,
  formatPercent,
  clampIntRange,
  radToDeg,
  degToRad,
  getContrastingTextColor,
} from '../dom.js';

describe('dom helpers', () => {
  test('isEditableTarget detects text inputs, textareas, selects, and contentEditable while allowing non-text controls', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'number' })).toBe(true);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'search' })).toBe(true);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'range' })).toBe(false);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'checkbox' })).toBe(false);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'radio' })).toBe(false);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'color' })).toBe(false);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'file' })).toBe(false);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'button' })).toBe(false);
    expect(isEditableTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditableTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableTarget({ tagName: 'BUTTON', isContentEditable: false })).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  test('sanitizeRoomCodeInput converts spaces to hyphens and limits length', () => {
    expect(sanitizeRoomCodeInput('Dragon Lair 42')).toBe('dragon-lair-42');
    expect(sanitizeRoomCodeInput('My   Room!!  Name')).toBe('my-room-name');
    expect(sanitizeRoomCodeInput('a'.repeat(50)).length).toBe(32);
  });

  test('normalizeRoomCodeForJoin trims hyphens, replaces punctuation, and matches server defaults', () => {
    expect(normalizeRoomCodeForJoin('Dungeon-1')).toBe('dungeon-1');
    expect(normalizeRoomCodeForJoin('dungeon.1')).toBe('dungeon-1');
    expect(normalizeRoomCodeForJoin('-room-')).toBe('room');
    expect(normalizeRoomCodeForJoin('---')).toBe('canvas-default');
    expect(normalizeRoomCodeForJoin('')).toBe('canvas-default');
  });

  test('clampPopoverPosition keeps floating card within viewport bounds', () => {
    const pos = clampPopoverPosition(10, 1280, 800);
    expect(pos.top).toBe(80);
    expect(pos.left).toBeLessThanOrEqual(1280 - 340);

    const lowPos = clampPopoverPosition(790, 1280, 800);
    expect(lowPos.top).toBe(800 - 260);
  });

  test('loadSavedProfile falls back cleanly when storage is unavailable', () => {
    const res = loadSavedProfile('Silver Fox', '#38bdf8');
    expect(res).toEqual({ name: 'Silver Fox', color: '#38bdf8' });
    expect(() => saveProfile('New Name', '#10b981')).not.toThrow();
  });

  test('formatPercent, clampIntRange, radToDeg, and degToRad behave accurately', () => {
    expect(formatPercent(0.75)).toBe('75%');
    expect(clampIntRange(5, 10, 2000)).toBe(10);
    expect(clampIntRange(5000, 10, 2000)).toBe(2000);
    expect(clampIntRange('', 10, 2000)).toBeNull();
    expect(radToDeg(Math.PI)).toBe(180);
    expect(radToDeg(-Math.PI / 2)).toBe(270);
    expect(degToRad(180)).toBeCloseTo(Math.PI, 5);
  });

  test('getContrastingTextColor selects readable ink for light and dark hex colors', () => {
    expect(getContrastingTextColor('#ffffff')).toBe('#020617');
    expect(getContrastingTextColor('#f59e0b')).toBe('#020617');
    expect(getContrastingTextColor('#3b82f6')).toBe('#020617');
    expect(getContrastingTextColor('#8b5cf6')).toBe('#020617');
    expect(getContrastingTextColor('#ef4444')).toBe('#020617');
    expect(getContrastingTextColor('#4f46e5')).toBe('#ffffff');
    expect(getContrastingTextColor('#1e293b')).toBe('#ffffff');
    expect(getContrastingTextColor('invalid')).toBe('#ffffff');
  });
});
