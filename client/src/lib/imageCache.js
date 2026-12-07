/**
 * Explicit wrapper states for cached HTMLImageElement loads so DOM properties
 * like HTMLImageElement.prototype.loading ("eager") are never mistaken for
 * in-flight cache entries.
 */

export function resolveCachedImage(
  cache,
  rawUrl,
  resolveUrl,
  onUpdate,
  { retryMs = 10000, now = Date.now, createImage = () => new Image() } = {}
) {
  if (!cache || !rawUrl) return null;
  const url = typeof resolveUrl === 'function' ? resolveUrl(rawUrl) : rawUrl;
  if (!url) return null;

  const cached = cache[url];
  if (cached) {
    if (cached.status === 'loaded') {
      return cached.img;
    }
    if (cached.status === 'loading') {
      if (cached.img && cached.img.complete && cached.img.naturalWidth > 0) {
        cache[url] = { status: 'loaded', img: cached.img };
        return cached.img;
      }
      return null;
    }
    if (cached.status === 'error') {
      if (now() - (cached.failedAt || 0) > retryMs) {
        delete cache[url];
      } else {
        return cached.img;
      }
    }
  }

  const img = createImage();
  const entry = { status: 'loading', img };
  cache[url] = entry;

  img.onload = () => {
    const current = cache[url];
    if (current && current !== entry && current.img !== img) return;
    cache[url] = { status: 'loaded', img };
    onUpdate?.();
  };

  img.onerror = () => {
    const current = cache[url];
    if (current && current !== entry && current.img !== img) return;
    console.error(`Failed to load image: ${url}`);
    const errorPlaceholder = createImage();
    cache[url] = { status: 'error', img: errorPlaceholder, failedAt: now() };
    onUpdate?.();
  };

  img.src = url;

  if (img.complete && img.naturalWidth > 0) {
    cache[url] = { status: 'loaded', img };
    return img;
  }

  return null;
}

export function clearFailedImages(cache) {
  if (!cache) return false;
  let cleared = false;
  for (const key of Object.keys(cache)) {
    if (cache[key]?.status === 'error') {
      delete cache[key];
      cleared = true;
    }
  }
  return cleared;
}
