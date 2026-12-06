/**
 * Pure DOM, clipboard, profile persistence, and popover layout helpers.
 */

const PROFILE_NAME_KEY = 'canvas_user_name';
const PROFILE_COLOR_KEY = 'canvas_user_color';

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'color',
  'file',
  'button',
  'submit',
  'reset',
  'image',
]);

/**
 * Returns true when an element is an editable text control where global shortcuts should be ignored.
 * Non-text inputs (range sliders, checkboxes, color pickers, file inputs, etc.) allow workspace shortcuts.
 * @param {EventTarget|Element|null} target - Event target element.
 * @returns {boolean}
 */
export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tagName = target.tagName;
  if (tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (tagName === 'INPUT') {
    const inputType = typeof target.type === 'string' ? target.type.toLowerCase() : 'text';
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return Boolean(target.isContentEditable);
}

/**
 * Copies text to the clipboard using Clipboard API with a textarea execCommand fallback for non-HTTPS origins.
 * @param {string} text - Text to copy.
 * @returns {Promise<boolean>} True if copy succeeded.
 */
export async function copyTextToClipboard(text) {
  if (!text || typeof document === 'undefined') return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Loads persisted user display name and cursor color from localStorage, falling back to provided defaults.
 * @param {string} fallbackName
 * @param {string} fallbackColor
 * @returns {{ name: string, color: string }}
 */
export function loadSavedProfile(fallbackName, fallbackColor) {
  try {
    const savedName = localStorage.getItem(PROFILE_NAME_KEY);
    const savedColor = localStorage.getItem(PROFILE_COLOR_KEY);
    return {
      name: savedName && savedName.trim() ? savedName.trim().slice(0, 20) : fallbackName,
      color: savedColor && /^#[0-9a-fA-F]{6}$/.test(savedColor) ? savedColor : fallbackColor,
    };
  } catch {
    return { name: fallbackName, color: fallbackColor };
  }
}

/**
 * Persists user display name and cursor color to localStorage.
 * @param {string} [name]
 * @param {string} [color]
 */
export function saveProfile(name, color) {
  try {
    if (typeof name === 'string' && name.trim()) {
      localStorage.setItem(PROFILE_NAME_KEY, name.trim().slice(0, 20));
    }
    if (typeof color === 'string' && color.trim()) {
      localStorage.setItem(PROFILE_COLOR_KEY, color.trim());
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

/**
 * Sanitizes a room code input by converting spaces to hyphens and stripping unsupported characters.
 * @param {string} raw
 * @returns {string}
 */
export function sanitizeRoomCodeInput(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 32);
}

/**
 * Normalizes a room code for joining or comparing against server room IDs,
 * matching server-side `sanitizeRoomId` punctuation, hyphen collapsing, and truncation.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeRoomCodeForJoin(raw) {
  if (typeof raw !== 'string') return 'canvas-default';
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return clean || 'canvas-default';
}

/**
 * Clamps the desktop hover popover coordinates for roll details within the viewport.
 * @param {number} clientTop - Trigger row top coordinate.
 * @param {number} viewportWidth - Window innerWidth.
 * @param {number} viewportHeight - Window innerHeight.
 * @param {number} [cardWidth=340] - Popover card width + margin.
 * @param {number} [cardHeight=260] - Popover estimated height + margin.
 * @returns {{ left: number, top: number }}
 */
export function clampPopoverPosition(clientTop, viewportWidth, viewportHeight, cardWidth = 340, cardHeight = 260) {
  const safeTopInput = Number.isFinite(clientTop) ? clientTop : 200;
  const safeWidth = Number.isFinite(viewportWidth) ? viewportWidth : 1280;
  const safeHeight = Number.isFinite(viewportHeight) ? viewportHeight : 800;

  const left = Math.min(safeWidth - cardWidth, Math.max(16, (safeWidth / 2) + 215));
  const top = Math.max(80, Math.min(safeHeight - cardHeight, safeTopInput - 60));

  return { left, top };
}

/**
 * Formats an ISO timestamp into a concise relative time string.
 * @param {string} isoString
 * @returns {string}
 */
export function formatRelativeTime(isoString) {
  if (!isoString) return 'Just now';
  const parsed = new Date(isoString).getTime();
  if (!Number.isFinite(parsed)) return 'Just now';
  const diffMs = Math.max(0, Date.now() - parsed);
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}d ago`;
}

/**
 * Picks a random element from a non-empty array.
 * @template T
 * @param {T[]} items
 * @returns {T|undefined}
 */
export function pickRandomItem(items) {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Formats a normalized [0, 1] ratio into a percentage string.
 * @param {number} ratio
 * @returns {string}
 */
export function formatPercent(ratio) {
  const safe = Number.isFinite(ratio) ? ratio : 1;
  return `${Math.round(safe * 100)}%`;
}

/**
 * Clamps a numeric value to an integer within [min, max].
 * @param {number|string} value
 * @param {number} min
 * @param {number} max
 * @returns {number|null}
 */
export function clampIntRange(value, min, max) {
  const parsed = typeof value === 'number' ? value : parseInt(value, 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

/**
 * Converts radians to normalized [0, 359] integer degrees.
 * @param {number} radians
 * @returns {number}
 */
export function radToDeg(radians) {
  const safe = Number.isFinite(radians) ? radians : 0;
  const deg = Math.round((safe * 180) / Math.PI) % 360;
  return deg < 0 ? deg + 360 : deg;
}

/**
 * Converts degrees to radians.
 * @param {number} degrees
 * @returns {number}
 */
export function degToRad(degrees) {
  const safe = Number.isFinite(degrees) ? degrees : 0;
  return ((safe % 360) * Math.PI) / 180;
}

/**
 * Returns '#020617' (dark slate) or '#ffffff' depending on WCAG relative luminance
 * of the given hex background color so text overlays maintain legible contrast.
 * @param {string} hexColor
 * @returns {'#020617'|'#ffffff'}
 */
export function getContrastingTextColor(hexColor) {
  if (typeof hexColor !== 'string') return '#ffffff';
  const cleaned = hexColor.trim().replace(/^#/, '');
  const full = cleaned.length === 3
    ? cleaned.split('').map((c) => c + c).join('')
    : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#ffffff';

  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const linearize = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  return luminance > 0.182 ? '#020617' : '#ffffff';
}
