/**
 * Coordinate transformations, rotated hit detection, selection checks,
 * and path splitting math utilities for the high-DPI Canvas drawing engine.
 */

// Translate client coordinates to local coordinates relative to center of a rotated element
export const getLocalCoords = (x, y, element) => {
  const cx = element.x + element.width / 2;
  const cy = element.y + element.height / 2;
  const dx = x - cx;
  const dy = y - cy;
  const rad = element.properties?.rotation || 0;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: dx * cos + dy * sin,
    y: -dx * sin + dy * cos,
  };
};

// Check if mouse hits a handle on the selected element
export const getHandleAtCoords = (x, y, element, scale) => {
  const local = getLocalCoords(x, y, element);
  const w = element.width;
  const h = element.height;
  const r = 16 / scale; // hit tolerance radius in virtual space (enlarged for touch & precision)
  const offset = 4 / scale;
  const rotOffset = 24 / scale;

  // NW
  if (Math.hypot(local.x - (-w / 2 - offset), local.y - (-h / 2 - offset)) <= r) return 'nw';
  // NE
  if (Math.hypot(local.x - (w / 2 + offset), local.y - (-h / 2 - offset)) <= r) return 'ne';
  // SE
  if (Math.hypot(local.x - (w / 2 + offset), local.y - (h / 2 + offset)) <= r) return 'se';
  // SW
  if (Math.hypot(local.x - (-w / 2 - offset), local.y - (h / 2 + offset)) <= r) return 'sw';

  // Rotation handle (located 24px above top center)
  if (Math.hypot(local.x - 0, local.y - (-h / 2 - rotOffset)) <= r) return 'rotate';

  return null;
};

// Check if circular eraser (or click point) intersects with any segment of a path element
export const checkEraserIntersectsPath = (ex, ey, eraserRad, pathEl) => {
  const points = pathEl.properties?.points || [];
  if (points.length < 2) return false;

  // Translate coordinates into path local rotated space
  const local = getLocalCoords(ex, ey, pathEl);
  const w = pathEl.width;
  const h = pathEl.height;

  // Math helper to get shortest distance from a point to a segment
  const getDistanceToSegment = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - ax, py - ay);

    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t)); // Clamp projection inside segment bounds

    const closestX = ax + t * dx;
    const closestY = ay + t * dy;
    return Math.hypot(px - closestX, py - closestY);
  };

  const pathStrokeWidth = pathEl.properties?.strokeWidth || 4;
  const hitTolerance = eraserRad + pathStrokeWidth / 2;

  for (let i = 0; i < points.length - 1; i++) {
    // Map normalized coordinates back to local element space
    const ax = -w / 2 + points[i].x * w;
    const ay = -h / 2 + points[i].y * h;
    const bx = -w / 2 + points[i + 1].x * w;
    const by = -h / 2 + points[i + 1].y * h;

    const dist = getDistanceToSegment(local.x, local.y, ax, ay, bx, by);
    if (dist <= hitTolerance) {
      return true;
    }
  }
  return false;
};

// Split a path element into multiple sub-paths where the eraser intersects
export const splitPathElement = (ex, ey, eraserRad, pathEl) => {
  const points = pathEl.properties?.points || [];
  if (points.length < 2) return [];

  const local = getLocalCoords(ex, ey, pathEl);
  const w = pathEl.width;
  const h = pathEl.height;
  const strokeWidth = pathEl.properties?.strokeWidth || 4;
  const hitTolerance = eraserRad; // Erase vertices strictly inside the eraser

  // 1. Calculate local coordinates for all points
  const localPts = points.map((p) => ({
    x: -w / 2 + p.x * w,
    y: -h / 2 + p.y * h,
  }));

  // 2. Identify which points are erased (inside eraser circle)
  const isPtErased = localPts.map(
    (lp) => Math.hypot(lp.x - local.x, lp.y - local.y) <= hitTolerance
  );

  // Helper to get distance from a point to a segment
  const getDistanceToSegment = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };

  // 3. Identify which segments are erased (intersect the eraser + stroke thickness)
  const isSegErased = [];
  for (let i = 0; i < localPts.length - 1; i++) {
    const dist = getDistanceToSegment(
      local.x,
      local.y,
      localPts[i].x,
      localPts[i].y,
      localPts[i + 1].x,
      localPts[i + 1].y
    );
    isSegErased.push(dist <= eraserRad + strokeWidth / 2);
  }

  // 4. Split into chunks of points
  const chunks = [];
  let currentChunk = [];

  for (let i = 0; i < points.length; i++) {
    if (isPtErased[i]) {
      // Current point is erased. End current chunk
      if (currentChunk.length >= 2) {
        chunks.push(currentChunk);
      }
      currentChunk = [];
    } else {
      // Point is not erased
      if (currentChunk.length === 0) {
        currentChunk.push(points[i]);
      } else {
        // Check if segment from previous point to this point was erased
        if (isSegErased[i - 1]) {
          // Segment is erased! Split here.
          if (currentChunk.length >= 2) {
            chunks.push(currentChunk);
          }
          currentChunk = [points[i]];
        } else {
          currentChunk.push(points[i]);
        }
      }
    }
  }
  if (currentChunk.length >= 2) {
    chunks.push(currentChunk);
  }

  if (chunks.length === 0) {
    return [];
  }

  // 5. Convert chunks back into new path elements
  const parentCx = pathEl.x + w / 2;
  const parentCy = pathEl.y + h / 2;
  const rot = pathEl.properties?.rotation || 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);

  return chunks.map((chunk, idx) => {
    // Chunk points are original normalized points. Get local coords relative to parent:
    const chunkLocalPts = chunk.map((pt) => ({
      x: -w / 2 + pt.x * w,
      y: -h / 2 + pt.y * h,
    }));

    // Find local bounding box of this chunk
    let minLx = Infinity;
    let maxLx = -Infinity;
    let minLy = Infinity;
    let maxLy = -Infinity;
    chunkLocalPts.forEach((lp) => {
      if (lp.x < minLx) minLx = lp.x;
      if (lp.x > maxLx) maxLx = lp.x;
      if (lp.y < minLy) minLy = lp.y;
      if (lp.y > maxLy) maxLy = lp.y;
    });

    const chunkW = Math.max(maxLx - minLx, 4);
    const chunkH = Math.max(maxLy - minLy, 4);

    // Normalize points for the new element
    const newNormalizedPoints = chunkLocalPts.map((lp) => ({
      x: (lp.x - minLx) / chunkW,
      y: (lp.y - minLy) / chunkH,
    }));

    // Center of new element in parent local space
    const newCxLocal = minLx + chunkW / 2;
    const newCyLocal = minLy + chunkH / 2;

    // Center in global space
    const newCxGlobal = parentCx + newCxLocal * cos - newCyLocal * sin;
    const newCyGlobal = parentCy + newCxLocal * sin + newCyLocal * cos;

    const newX = newCxGlobal - chunkW / 2;
    const newY = newCyGlobal - chunkH / 2;

    const newId = `el_path_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 9)}`;

    return {
      id: newId,
      type: 'path',
      x: Math.round(newX),
      y: Math.round(newY),
      width: Math.round(chunkW),
      height: Math.round(chunkH),
      properties: {
        points: newNormalizedPoints,
        stroke: pathEl.properties.stroke,
        strokeWidth: pathEl.properties.strokeWidth,
        rotation: rot,
      },
    };
  });
};

// Shared single-element hit test
const isPointInElement = (x, y, el) => {
  const local = getLocalCoords(x, y, el);
  const hw = el.width / 2;
  const hh = el.height / 2;

  if (el.type === 'rectangle' || el.type === 'image' || el.type === 'star') {
    return local.x >= -hw && local.x <= hw && local.y >= -hh && local.y <= hh;
  }
  if (el.type === 'circle') {
    const dx = local.x / hw;
    const dy = local.y / hh;
    return dx * dx + dy * dy <= 1;
  }
  if (el.type === 'triangle') {
    const sign = (p1, p2, p3) => (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
    const d1 = sign(local, { x: 0, y: -hh }, { x: hw, y: hh });
    const d2 = sign(local, { x: hw, y: hh }, { x: -hw, y: hh });
    const d3 = sign(local, { x: -hw, y: hh }, { x: 0, y: -hh });
    const has_neg = d1 < 0 || d2 < 0 || d3 < 0;
    const has_pos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(has_neg && has_pos);
  }
  if (el.type === 'hexagon') {
    for (let j = 0; j < 6; j++) {
      const a1 = (Math.PI / 3) * j;
      const a2 = (Math.PI / 3) * (j + 1);
      const p1 = { x: hw * Math.cos(a1), y: hh * Math.sin(a1) };
      const p2 = { x: hw * Math.cos(a2), y: hh * Math.sin(a2) };
      const cross = (p2.x - p1.x) * (local.y - p1.y) - (p2.y - p1.y) * (local.x - p1.x);
      if (cross < 0) return false;
    }
    return true;
  }
  if (el.type === 'path') {
    return checkEraserIntersectsPath(x, y, 8, el);
  }
  return false;
};

// Check if coordinates hit an unlocked element, checking top-most first
export const getElementAtCoords = (x, y, elements) => {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el.properties?.locked) continue;
    if (isPointInElement(x, y, el)) {
      return el;
    }
  }
  return null;
};

/**
 * Returns a board-locked element at (x, y) when no unlocked element covers it.
 * @param {number} x - Virtual X coordinate.
 * @param {number} y - Virtual Y coordinate.
 * @param {Array<Object>} elements - Canvas elements array.
 * @returns {Object|null} The top-most locked element hit, or null.
 */
export const getLockedElementAtCoords = (x, y, elements) => {
  if (!Array.isArray(elements)) return null;
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (!el.properties?.locked) continue;
    if (isPointInElement(x, y, el)) {
      return el;
    }
  }
  return null;
};

// Get hovered element for tooltips
export const getHoveredElement = (x, y, elements) => {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el.type !== 'rectangle' && el.type !== 'circle' && el.type !== 'image' && el.type !== 'triangle' && el.type !== 'star' && el.type !== 'hexagon') continue;
    
    const local = getLocalCoords(x, y, el);
    const hw = el.width / 2;
    const hh = el.height / 2;
    
    if (el.type === 'rectangle' || el.type === 'image') {
      if (local.x >= -hw && local.x <= hw && local.y >= -hh && local.y <= hh) {
        return el;
      }
    } else if (el.type === 'circle') {
      const dx = local.x / hw;
      const dy = local.y / hh;
      if (dx * dx + dy * dy <= 1) {
        return el;
      }
    } else if (el.type === 'triangle') {
      const sign = (p1, p2, p3) => (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
      const d1 = sign(local, { x: 0, y: -hh }, { x: hw, y: hh });
      const d2 = sign(local, { x: hw, y: hh }, { x: -hw, y: hh });
      const d3 = sign(local, { x: -hw, y: hh }, { x: 0, y: -hh });
      const has_neg = (d1 < 0) || (d2 < 0) || (d3 < 0);
      const has_pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
      if (!(has_neg && has_pos)) {
        return el;
      }
    } else if (el.type === 'hexagon') {
      let inside = true;
      for (let j = 0; j < 6; j++) {
        const a1 = (Math.PI / 3) * j;
        const a2 = (Math.PI / 3) * (j + 1);
        const p1 = { x: hw * Math.cos(a1), y: hh * Math.sin(a1) };
        const p2 = { x: hw * Math.cos(a2), y: hh * Math.sin(a2) };
        const cross = (p2.x - p1.x) * (local.y - p1.y) - (p2.y - p1.y) * (local.x - p1.x);
        if (cross < 0) {
          inside = false;
          break;
        }
      }
      if (inside) return el;
    } else if (el.type === 'star') {
      if (local.x >= -hw && local.x <= hw && local.y >= -hh && local.y <= hh) {
        return el;
      }
    }
  }
  return null;
};

// Group Transform helpers
export const getGroupBoundingBox = (selectedIds, elements) => {
  if (!selectedIds || selectedIds.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  selectedIds.forEach((id) => {
    const el = elements.find((e) => e.id === id);
    if (!el) return;

    const w = el.width;
    const h = el.height;
    const cx = el.x + w / 2;
    const cy = el.y + h / 2;
    const rad = el.properties?.rotation || 0;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const corners = [
      { x: -w / 2, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2, y: h / 2 },
      { x: -w / 2, y: h / 2 },
    ];

    corners.forEach((c) => {
      const gx = cx + c.x * cos - c.y * sin;
      const gy = cy + c.x * sin + c.y * cos;
      if (gx < minX) minX = gx;
      if (gx > maxX) maxX = gx;
      if (gy < minY) minY = gy;
      if (gy > maxY) maxY = gy;
    });
  });

  if (minX === Infinity) return null;

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
};

export const getGroupHandleAtCoords = (mx, my, bbox, scale) => {
  if (!bbox) return null;
  const r = 16 / scale; // hit tolerance radius in virtual space (enlarged for touch & precision)
  const offset = 4 / scale;
  const rotOffset = 24 / scale;

  if (Math.hypot(mx - (bbox.x - offset), my - (bbox.y - offset)) <= r) return 'nw';
  if (Math.hypot(mx - (bbox.x + bbox.width + offset), my - (bbox.y - offset)) <= r) return 'ne';
  if (Math.hypot(mx - (bbox.x + bbox.width + offset), my - (bbox.y + bbox.height + offset)) <= r) return 'se';
  if (Math.hypot(mx - (bbox.x - offset), my - (bbox.y + bbox.height + offset)) <= r) return 'sw';
  if (Math.hypot(mx - bbox.cx, my - (bbox.y - rotOffset)) <= r) return 'rotate';

  return null;
};

export const checkElementIntersectsBox = (el, sMinX, sMaxX, sMinY, sMaxY) => {
  const w = el.width;
  const h = el.height;
  const cx = el.x + w / 2;
  const cy = el.y + h / 2;
  const rad = el.properties?.rotation || 0;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const isPointInSelectionBox = (px, py) => {
    return px >= sMinX && px <= sMaxX && py >= sMinY && py <= sMaxY;
  };

  const isPointInRotatedElement = (px, py) => {
    const dx = px - cx;
    const dy = py - cy;
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;
    return lx >= -w / 2 && lx <= w / 2 && ly >= -h / 2 && ly <= h / 2;
  };

  const elementCorners = [
    { x: -w / 2, y: -h / 2 },
    { x: w / 2, y: -h / 2 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 },
  ];
  for (const c of elementCorners) {
    const gx = cx + c.x * cos - c.y * sin;
    const gy = cy + c.x * sin + c.y * cos;
    if (isPointInSelectionBox(gx, gy)) {
      return true;
    }
  }

  const boxCorners = [
    { x: sMinX, y: sMinY },
    { x: sMaxX, y: sMinY },
    { x: sMaxX, y: sMaxY },
    { x: sMinX, y: sMaxY },
  ];
  for (const bc of boxCorners) {
    if (isPointInRotatedElement(bc.x, bc.y)) {
      return true;
    }
  }

  const sCx = (sMinX + sMaxX) / 2;
  const sCy = (sMinY + sMaxY) / 2;
  if (isPointInRotatedElement(sCx, sCy)) {
    return true;
  }

  return false;
};

/**
 * Calculates new pan offset keeping a focal point anchored on screen during pinch or wheel zoom.
 *
 * @param {Object} currentPan - Current pan offset { x, y }
 * @param {number} currentZoom - Current zoom factor (e.g. 1.0)
 * @param {number} nextZoom - Target zoom factor (clamped)
 * @param {Object|null} oldFocalPoint - Screen focal point before zoom { x, y }
 * @param {Object|null} newFocalPoint - Screen focal point after zoom/movement { x, y }
 * @param {Object} canvasSize - Current viewport size { width, height }
 * @returns {{ x: number, y: number }} New pan offset { x, y }
 */
export const calculateFocalZoomPan = (
  currentPan,
  currentZoom,
  nextZoom,
  oldFocalPoint,
  newFocalPoint,
  canvasSize
) => {
  if (!currentZoom || currentZoom <= 0 || !nextZoom || nextZoom <= 0) {
    return currentPan || { x: 0, y: 0 };
  }
  const pan = currentPan || { x: 0, y: 0 };
  const ratio = nextZoom / currentZoom;
  const cx = (canvasSize?.width || 0) / 2;
  const cy = (canvasSize?.height || 0) / 2;
  const oldX = oldFocalPoint?.x ?? cx;
  const oldY = oldFocalPoint?.y ?? cy;
  const newX = newFocalPoint?.x ?? oldX;
  const newY = newFocalPoint?.y ?? oldY;

  return {
    x: (newX - cx) - ratio * (oldX - cx - pan.x),
    y: (newY - cy) - ratio * (oldY - cy - pan.y),
  };
};

/**
 * Scales pan offset proportionally when zooming around viewport center (e.g. Zoom +/- buttons).
 *
 * @param {Object} currentPan - Current pan offset { x, y }
 * @param {number} currentZoom - Current zoom factor
 * @param {number} nextZoom - Target zoom factor
 * @returns {{ x: number, y: number }} Scaled pan offset
 */
export const scalePanOffsetForZoom = (currentPan, currentZoom, nextZoom) => {
  if (!currentZoom || currentZoom <= 0 || !nextZoom || nextZoom <= 0) {
    return currentPan || { x: 0, y: 0 };
  }
  const pan = currentPan || { x: 0, y: 0 };
  const ratio = nextZoom / currentZoom;
  return {
    x: pan.x * ratio,
    y: pan.y * ratio,
  };
};

/**
 * Checks whether both touch points of a 2-finger pinch fall onto the exact same unlocked element.
 *
 * @param {{x: number, y: number}} coords1 - First touch point in virtual coordinates.
 * @param {{x: number, y: number}} coords2 - Second touch point in virtual coordinates.
 * @param {Array<Object>} elements - List of canvas elements.
 * @param {Object} [locks] - Active locks dictionary.
 * @param {string} [currentUserId] - Current user ID.
 * @returns {Object|null} The target element if both points hit the same unlocked element, otherwise null.
 */
export const getPinchTargetElement = (coords1, coords2, elements, locks = {}, currentUserId = null) => {
  if (!coords1 || !coords2 || !elements || elements.length === 0) return null;

  const el1 = getElementAtCoords(coords1.x, coords1.y, elements);
  const el2 = getElementAtCoords(coords2.x, coords2.y, elements);

  if (!el1 || !el2 || el1.id !== el2.id) {
    return null;
  }

  // Check if permanently locked via element properties
  if (el1.properties?.locked) {
    return null;
  }

  // Check if locked by another user
  const lockHolderId = locks[el1.id];
  if (lockHolderId && lockHolderId !== currentUserId) {
    return null;
  }

  return el1;
};

/**
 * Calculates new dimensions and position for a token during a pinch-to-resize touch gesture.
 * Resizes around the pinch midpoint and clamps to min/max dimensions while preserving aspect ratio.
 *
 * @param {Object} token - Initial token state before pinch started ({ width, height, x, y, initialCx, initialCy, aspectRatio }).
 * @param {number} startDistance - Initial Euclidean distance between touch points.
 * @param {number} currentDistance - Current Euclidean distance between touch points.
 * @param {{x: number, y: number}} [startMidpoint] - Initial midpoint in virtual coordinates.
 * @param {{x: number, y: number}} [currentMidpoint] - Current midpoint in virtual coordinates.
 * @param {Object} [options] - Optional constraints { minDimension: 20, maxDimension: 5000, preserveAspectRatio: true }.
 * @returns {{ x: number, y: number, width: number, height: number, scaleFactor: number }}
 */
export const calculateTokenPinchResize = (
  token,
  startDistance,
  currentDistance,
  startMidpoint = { x: 0, y: 0 },
  currentMidpoint = { x: 0, y: 0 },
  options = {}
) => {
  if (!token) {
    return { x: 0, y: 0, width: 24, height: 24, scaleFactor: 1 };
  }

  if (!startDistance || startDistance <= 0 || !currentDistance || currentDistance <= 0) {
    return {
      x: token.x ?? 0,
      y: token.y ?? 0,
      width: token.width ?? 24,
      height: token.height ?? 24,
      scaleFactor: 1,
    };
  }

  const minDim = options.minDimension || 20;
  const maxDim = options.maxDimension || 5000;

  const scaleFactor = currentDistance / startDistance;
  let newWidth = Math.round(token.width * scaleFactor);
  let newHeight = Math.round(token.height * scaleFactor);

  const aspectRatio = token.aspectRatio || (token.width && token.height ? token.width / token.height : 1);
  const preserveAspect = token.type === 'image' || Boolean(token.properties?.url) || Boolean(options.preserveAspectRatio ?? true);

  if (preserveAspect && aspectRatio > 0) {
    if (token.width >= token.height) {
      newWidth = Math.max(minDim, Math.min(maxDim, newWidth));
      newHeight = Math.round(newWidth / aspectRatio);
      if (newHeight < minDim) {
        newHeight = minDim;
        newWidth = Math.round(minDim * aspectRatio);
      } else if (newHeight > maxDim) {
        newHeight = maxDim;
        newWidth = Math.round(maxDim * aspectRatio);
      }
    } else {
      newHeight = Math.max(minDim, Math.min(maxDim, newHeight));
      newWidth = Math.round(newHeight * aspectRatio);
      if (newWidth < minDim) {
        newWidth = minDim;
        newHeight = Math.round(minDim / aspectRatio);
      } else if (newWidth > maxDim) {
        newWidth = maxDim;
        newHeight = Math.round(maxDim / aspectRatio);
      }
    }
  } else {
    newWidth = Math.max(minDim, Math.min(maxDim, newWidth));
    newHeight = Math.max(minDim, Math.min(maxDim, newHeight));
  }

  const initialCx = token.initialCx !== undefined ? token.initialCx : token.x + token.width / 2;
  const initialCy = token.initialCy !== undefined ? token.initialCy : token.y + token.height / 2;

  const deltaX = (currentMidpoint?.x ?? 0) - (startMidpoint?.x ?? 0);
  const deltaY = (currentMidpoint?.y ?? 0) - (startMidpoint?.y ?? 0);

  const newCx = initialCx + deltaX;
  const newCy = initialCy + deltaY;

  return {
    x: Math.round(newCx - newWidth / 2),
    y: Math.round(newCy - newHeight / 2),
    width: newWidth,
    height: newHeight,
    scaleFactor,
  };
};

/**
 * Calculates the snapped center coordinate on a square or flat-topped hexagonal grid.
 *
 * @param {number} cx - Target center x coordinate in virtual space.
 * @param {number} cy - Target center y coordinate in virtual space.
 * @param {string} [gridType='square'] - Grid geometry ('square' | 'hexagon').
 * @param {number} [gridSize=40] - Grid spacing factor.
 * @returns {{ x: number, y: number }} Snapped center coordinates.
 */
export const getSnappedCenter = (cx, cy, gridType = 'square', gridSize = 40) => {
  const safeSize = gridSize > 0 ? gridSize : 40;
  if (gridType === 'hexagon') {
    const R = safeSize;
    const hSpacing = 1.5 * R;
    const vSpacing = Math.sqrt(3) * R;

    const approxCol = Math.round(cx / hSpacing);

    let minDistance = Infinity;
    let snapCx = cx;
    let snapCy = cy;

    for (let dCol = -2; dCol <= 2; dCol++) {
      const col = approxCol + dCol;
      if (col < 0) continue;
      const tcx = col * hSpacing;
      const isOdd = Math.abs(col) % 2 === 1;
      const yOffset = isOdd ? vSpacing / 2 : 0;

      const approxRow = Math.round((cy - yOffset) / vSpacing);
      for (let dRow = -2; dRow <= 2; dRow++) {
        const row = approxRow + dRow;
        if (row < 0) continue;
        const tcy = row * vSpacing + yOffset;

        const dist = Math.hypot(cx - tcx, cy - tcy);
        if (dist < minDistance) {
          minDistance = dist;
          snapCx = tcx;
          snapCy = tcy;
        }
      }
    }
    return { x: snapCx, y: snapCy };
  }

  const snapCx = Math.round((cx - safeSize / 2) / safeSize) * safeSize + safeSize / 2;
  const snapCy = Math.round((cy - safeSize / 2) / safeSize) * safeSize + safeSize / 2;
  return { x: snapCx, y: snapCy };
};

/**
 * Determines whether a new touch/pointer contact can start an independent token drag
 * in Continuous Touchscreen / Tabletop Mode.
 *
 * @param {{x: number, y: number}} coords - Virtual canvas coordinates of the pointer down event.
 * @param {Array<Object>} elements - Ordered list of canvas elements.
 * @param {Object} [locks={}] - Active collaborative locks map ({ [elementId]: userId }).
 * @param {string|null} [currentUserId=null] - Current user's socket/session ID.
 * @param {Object} [activePointerDrags={}] - Map of currently active local pointer drags ({ [pointerId]: { elementId } }).
 * @returns {{ element: Object, offsetX: number, offsetY: number } | null} Drag target and offsets, or null if passive/blocked.
 */
export const canStartPointerTokenDrag = (
  coords,
  elements,
  locks = {},
  currentUserId = null,
  activePointerDrags = {}
) => {
  if (!coords || !elements || elements.length === 0) return null;

  const element = getElementAtCoords(coords.x, coords.y, elements);
  if (!element || element.properties?.locked) {
    return null;
  }

  const lockHolderId = locks[element.id];
  if (lockHolderId && lockHolderId !== currentUserId) {
    return null;
  }

  const activeSessions = Object.values(activePointerDrags || {});
  const isAlreadyDraggedLocally = activeSessions.some(
    (session) => session && session.elementId === element.id
  );
  if (isAlreadyDraggedLocally) {
    return null;
  }

  return {
    element,
    offsetX: Math.round(coords.x - element.x),
    offsetY: Math.round(coords.y - element.y),
  };
};

/**
 * Calculates the updated top-left { x, y } coordinates for a dragged element,
 * applying square or hexagonal grid center snapping when enabled.
 *
 * @param {Object} element - Element being dragged ({ width, height, properties }).
 * @param {{x: number, y: number}} coords - Current pointer virtual coordinates.
 * @param {number} offsetX - Initial horizontal grab offset from element.x.
 * @param {number} offsetY - Initial vertical grab offset from element.y.
 * @param {Object} [roomSettings] - Room grid configuration ({ gridSnapping, showGrid, gridType, gridSize }).
 * @returns {{ x: number, y: number }} New top-left position for the element.
 */
export const calculateSnappedDragPosition = (
  element,
  coords,
  offsetX = 0,
  offsetY = 0,
  roomSettings = {}
) => {
  if (!element || !coords) {
    return { x: element?.x ?? 0, y: element?.y ?? 0 };
  }

  let newX = Math.round(coords.x - offsetX);
  let newY = Math.round(coords.y - offsetY);

  const globalGridSnapping = roomSettings?.gridSnapping === true;
  const showGrid = roomSettings?.showGrid === true;
  const isSnapEnabled = globalGridSnapping && element.properties?.snapToGrid !== false;

  if (isSnapEnabled && showGrid) {
    const w = element.width || 0;
    const h = element.height || 0;
    const cx = newX + w / 2;
    const cy = newY + h / 2;
    const snapped = getSnappedCenter(
      cx,
      cy,
      roomSettings?.gridType || 'square',
      roomSettings?.gridSize || 40
    );
    newX = Math.round(snapped.x - w / 2);
    newY = Math.round(snapped.y - h / 2);
  }

  return { x: newX, y: newY };
};

/**
 * Computes the next zoom level multiplicatively and clamps within [min, max].
 * @param {number} currentZoom - Current zoom ratio.
 * @param {'in'|'out'} direction - Zoom direction.
 * @param {number} [factor=1.25] - Step multiplier.
 * @param {number} [min=0.25] - Minimum zoom ratio.
 * @param {number} [max=8.0] - Maximum zoom ratio.
 * @returns {number} Clamped next zoom level rounded to 3 decimals.
 */
export const calculateMultiplicativeZoom = (
  currentZoom,
  direction,
  factor = 1.25,
  min = 0.25,
  max = 8.0
) => {
  const safeZoom = Number.isFinite(currentZoom) && currentZoom > 0 ? currentZoom : 1;
  const rawNext = direction === 'in' ? safeZoom * factor : safeZoom / factor;
  const clamped = Math.max(min, Math.min(max, rawNext));
  return Math.round(clamped * 1000) / 1000;
};

/**
 * Formats a numeric zoom ratio into a human-readable percentage label.
 * @param {number} zoom - Current zoom ratio.
 * @returns {string}
 */
export const formatZoomPercentage = (zoom) => {
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return `${Math.round(safeZoom * 100)}%`;
};

/**
 * Calculates a nudged element position by (dx, dy) in virtual space.
 * @param {{ x: number, y: number }} element - Element with x/y coordinates.
 * @param {number} dx - Horizontal delta.
 * @param {number} dy - Vertical delta.
 * @returns {{ x: number, y: number }}
 */
export const calculateNudgedPosition = (element, dx, dy) => ({
  x: Math.round((element?.x || 0) + (dx || 0)),
  y: Math.round((element?.y || 0) + (dy || 0)),
});

/**
 * Calculates clamped screen coordinates for the canvas info card tooltip.
 * @param {{ x: number, y: number, width: number, height: number }} element
 * @param {number} offsetX
 * @param {number} offsetY
 * @param {number} scale
 * @param {number} canvasWidth
 * @returns {{ left: number, top: number, isFlipped: boolean }}
 */
export const calculateTooltipLayout = (element, offsetX, offsetY, scale, canvasWidth) => {
  const cx = element.x + element.width / 2;
  const screenCx = offsetX + cx * scale;
  const screenTopY = offsetY + element.y * scale;
  const screenH = element.height * scale;

  const halfTooltipWidth = 136;
  const left = Math.max(halfTooltipWidth, Math.min((canvasWidth || 800) - halfTooltipWidth, screenCx));

  if (screenTopY < 165) {
    return { left, top: screenTopY + screenH + 10, isFlipped: true };
  }
  return { left, top: screenTopY - 10, isFlipped: false };
};

/**
 * Computes the current visible viewport center in virtual board coordinates.
 * @param {{ width: number, height: number }} virtualDimensions
 * @param {{ width: number, height: number }} canvasSize
 * @param {number} [userZoom=1]
 * @param {{ x: number, y: number }} [panOffset={ x: 0, y: 0 }]
 * @returns {{ x: number, y: number }}
 */
export const calculateViewportCenter = (
  virtualDimensions,
  canvasSize,
  userZoom = 1,
  panOffset = { x: 0, y: 0 }
) => {
  const virtualWidth = virtualDimensions?.width || 1920;
  const virtualHeight = virtualDimensions?.height || 1080;
  const canvasW = canvasSize?.width || virtualWidth;
  const canvasH = canvasSize?.height || virtualHeight;
  const baseScale = Math.min(canvasW / virtualWidth, canvasH / virtualHeight) || 1;
  const scale = baseScale * (userZoom || 1) || 1;

  return {
    x: Math.round(virtualWidth / 2 - (panOffset?.x || 0) / scale),
    y: Math.round(virtualHeight / 2 - (panOffset?.y || 0) / scale),
  };
};


