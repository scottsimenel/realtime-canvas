import { describe, expect, test, vi } from 'vitest';

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useId: () => 'test-id',
    useRef: (init) => ({ current: init }),
  };
});

import InspectorWidget from '../InspectorWidget.jsx';

function findElementByAriaLabel(node, label) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElementByAriaLabel(child, label);
      if (found) return found;
    }
    return null;
  }
  if (node.props?.['aria-label'] === label) {
    return node;
  }
  return findElementByAriaLabel(node.props?.children, label);
}

describe('InspectorWidget unit tests', () => {
  test('returns null when selectedElementIds is empty', () => {
    const result = InspectorWidget({
      selectedElementIds: [],
      elements: [],
      inputWidth: '',
      setInputWidth: () => {},
      inputHeight: '',
      setInputHeight: () => {},
      inputRotation: '',
      setInputRotation: () => {},
      handleStartInspectorTransform: () => {},
      handleEndInspectorTransform: () => {},
      handleInspectorChange: () => {},
      adjustSelectedElementsLayer: () => {},
      handleDeleteSelected: () => {},
    });
    expect(result).toBeNull();
  });

  test('returns null when selected element is not found in elements list (tab switch race safety)', () => {
    const result = InspectorWidget({
      selectedElementIds: ['el_missing_123'],
      elements: [
        { id: 'el_existing_456', type: 'rectangle', x: 0, y: 0, width: 100, height: 100, properties: {} }
      ],
      inputWidth: '',
      setInputWidth: () => {},
      inputHeight: '',
      setInputHeight: () => {},
      inputRotation: '',
      setInputRotation: () => {},
      handleStartInspectorTransform: () => {},
      handleEndInspectorTransform: () => {},
      handleInspectorChange: () => {},
      adjustSelectedElementsLayer: () => {},
      handleDeleteSelected: () => {},
    });
    expect(result).toBeNull();
  });

  test('Snap to grid and Outline toggles evaluate only editable items in mixed locked/unlocked selection', () => {
    const handleInspectorChange = vi.fn();
    const root = InspectorWidget({
      selectedElementIds: ['locked-shape', 'unlocked-shape'],
      elements: [
        {
          id: 'locked-shape',
          type: 'rectangle',
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          properties: { locked: true, snapToGrid: false, strokeEnabled: false },
        },
        {
          id: 'unlocked-shape',
          type: 'rectangle',
          x: 50,
          y: 50,
          width: 100,
          height: 100,
          properties: { locked: false, snapToGrid: true, strokeEnabled: true },
        },
      ],
      locks: {},
      currentUser: { id: 'user-1' },
      users: [],
      inputWidth: '',
      setInputWidth: () => {},
      inputHeight: '',
      setInputHeight: () => {},
      inputRotation: '',
      setInputRotation: () => {},
      handleStartInspectorTransform: () => {},
      handleEndInspectorTransform: () => {},
      handleInspectorChange,
      adjustSelectedElementsLayer: () => {},
      handleDeleteSelected: () => {},
    });

    const contentTree = root.type(root.props);
    const snapToggle = findElementByAriaLabel(contentTree, 'Toggle grid snapping');
    const outlineToggle = findElementByAriaLabel(contentTree, 'Toggle outline');

    expect(snapToggle.props['aria-checked']).toBe(true);
    expect(outlineToggle.props['aria-checked']).toBe(true);

    snapToggle.props.onClick();
    expect(handleInspectorChange).toHaveBeenCalledWith({
      properties: { snapToGrid: false },
    });

    outlineToggle.props.onClick();
    expect(handleInspectorChange).toHaveBeenCalledWith(
      { properties: { strokeEnabled: false } },
      { targetIds: ['locked-shape', 'unlocked-shape'] }
    );
  });
});
