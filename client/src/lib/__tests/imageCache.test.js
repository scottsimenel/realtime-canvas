import { describe, expect, test, vi } from 'vitest';
import { resolveCachedImage, clearFailedImages } from '../imageCache.js';

function createFakeImageFactory({ autoCompleteOnSrc = false } = {}) {
  const created = [];
  const createImage = () => {
    const img = {
      // Mirrors DOM HTMLImageElement.prototype.loading ("eager")
      loading: 'eager',
      complete: false,
      naturalWidth: 0,
      width: 0,
      height: 0,
      onload: null,
      onerror: null,
      _src: '',
      _handlersAttachedBeforeSrc: false,
      set src(val) {
        this._handlersAttachedBeforeSrc =
          typeof this.onload === 'function' && typeof this.onerror === 'function';
        this._src = val;
        if (autoCompleteOnSrc) {
          this.complete = true;
          this.naturalWidth = 64;
          this.width = 64;
          this.height = 64;
        }
      },
      get src() {
        return this._src;
      },
    };
    created.push(img);
    return img;
  };
  return { createImage, created };
}

describe('imageCache', () => {
  test('attaches onload and onerror before setting src and returns loaded image despite img.loading === "eager"', () => {
    const cache = {};
    const onUpdate = vi.fn();
    const { createImage, created } = createFakeImageFactory();

    const first = resolveCachedImage(cache, '/uploads/map.png', (u) => `http://localhost:5000${u}`, onUpdate, {
      createImage,
    });
    expect(first).toBeNull();
    expect(created).toHaveLength(1);
    expect(created[0]._handlersAttachedBeforeSrc).toBe(true);
    expect(created[0].src).toBe('http://localhost:5000/uploads/map.png');

    // Still in-flight returns null without creating a duplicate request
    const inFlight = resolveCachedImage(cache, '/uploads/map.png', (u) => `http://localhost:5000${u}`, onUpdate, {
      createImage,
    });
    expect(inFlight).toBeNull();
    expect(created).toHaveLength(1);

    // Complete image load
    created[0].complete = true;
    created[0].naturalWidth = 120;
    created[0].width = 120;
    created[0].onload();

    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Subsequent calls must return the loaded HTMLImageElement (even though img.loading === 'eager' is truthy)
    const loaded = resolveCachedImage(cache, '/uploads/map.png', (u) => `http://localhost:5000${u}`, onUpdate, {
      createImage,
    });
    expect(loaded).toBe(created[0]);
    expect(created).toHaveLength(1);
  });

  test('returns image synchronously on first call when browser cache already has it complete', () => {
    const cache = {};
    const onUpdate = vi.fn();
    const { createImage, created } = createFakeImageFactory({ autoCompleteOnSrc: true });

    const img = resolveCachedImage(cache, '/uploads/token.png', (u) => u, onUpdate, { createImage });
    expect(img).toBe(created[0]);
    expect(img.naturalWidth).toBe(64);
    expect(resolveCachedImage(cache, '/uploads/token.png', (u) => u, onUpdate, { createImage })).toBe(img);
  });

  test('caches error placeholder until retryMs elapses, retries afterward, and clearFailedImages clears immediately', () => {
    let clock = 1000;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const cache = {};
      const onUpdate = vi.fn();
      const { createImage, created } = createFakeImageFactory();

      resolveCachedImage(cache, '/uploads/broken.png', (u) => u, onUpdate, {
        retryMs: 10000,
        now: () => clock,
        createImage,
      });

      created[0].onerror();
      expect(onUpdate).toHaveBeenCalledTimes(1);

      // Before retryMs, returns 0-width error placeholder without retrying
      clock = 5000;
      const placeholder = resolveCachedImage(cache, '/uploads/broken.png', (u) => u, onUpdate, {
        retryMs: 10000,
        now: () => clock,
        createImage,
      });
      expect(placeholder).toBe(created[1]);
      expect(placeholder.width).toBe(0);
      expect(created).toHaveLength(2);

      // After retryMs, initiates a fresh retry load
      clock = 12001;
      const retried = resolveCachedImage(cache, '/uploads/broken.png', (u) => u, onUpdate, {
        retryMs: 10000,
        now: () => clock,
        createImage,
      });
      expect(retried).toBeNull();
      expect(created).toHaveLength(3);

      // Simulate another failure, then verify clearFailedImages resets immediately
      created[2].onerror();
      expect(clearFailedImages(cache)).toBe(true);
      expect(clearFailedImages(cache)).toBe(false);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
