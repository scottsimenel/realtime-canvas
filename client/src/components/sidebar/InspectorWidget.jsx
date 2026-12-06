import { useId, useRef } from 'react';
import TooltipInspector from './TooltipInspector.jsx';
import Icon from '../common/Icon.jsx';
import { formatPercent, clampIntRange, radToDeg, degToRad } from '../../lib/dom.js';

const PRESET_COLORS = [
  '#3b82f6', '#ef4444', '#10b981', '#8b5cf6', '#f59e0b',
  '#ec4899', '#14b8a6', '#64748b', '#ffffff', '#000000'
];

export default function InspectorWidget(props) {
  const { selectedElementIds, elements } = props;
  if (!selectedElementIds || selectedElementIds.length === 0) return null;
  const selectedEl = elements.find((el) => el.id === selectedElementIds[0]);
  if (!selectedEl) return null;
  return <InspectorWidgetContent {...props} selectedEl={selectedEl} />;
}

function InspectorWidgetContent({
  selectedElementIds,
  elements,
  selectedEl,
  locks = {},
  currentUser,
  users = [],
  inputWidth,
  setInputWidth,
  inputHeight,
  setInputHeight,
  inputRotation,
  setInputRotation,
  handleStartInspectorTransform,
  handleEndInspectorTransform,
  handleInspectorChange,
  adjustSelectedElementsLayer,
  handleDeleteSelected,
}) {
  const widthId = useId();
  const heightId = useId();
  const rotationId = useId();
  const shapeId = useId();
  const escapeCancelRef = useRef(false);

  const selectedElements = elements.filter((el) => selectedElementIds.includes(el.id));
  const allBoardLocked = selectedElements.length > 0 && selectedElements.every((el) => el.properties?.locked);
  const hasBoardLocked = selectedElements.some((el) => el.properties?.locked);
  const shapesSelected = selectedElements.filter(
    (el) => ['rectangle', 'circle', 'triangle', 'star', 'hexagon'].includes(el.type)
  );
  const shapeTargetIds = shapesSelected.map((el) => el.id);
  const editableShapes = shapesSelected.filter((el) => {
    if (el.properties?.locked) return false;
    const holder = locks[el.id];
    return !holder || holder === currentUser?.id;
  });
  const editableShapesCount = editableShapes.length;
  const allShapesUnavailable = shapesSelected.length > 0 && editableShapesCount === 0;
  const handleShapeStyleChange = (updates) =>
    handleInspectorChange(updates, { targetIds: shapeTargetIds });

  const editableElements = selectedElements.filter((el) => {
    if (el.properties?.locked) return false;
    const holder = locks[el.id];
    return !holder || holder === currentUser?.id;
  });
  const deletableCount = editableElements.length;
  const allUnavailable = selectedElements.length > 0 && deletableCount === 0;
  const remoteLockHolderIds = [...new Set(
    selectedElements
      .filter((el) => !el.properties?.locked)
      .map((el) => locks[el.id])
      .filter((id) => id && id !== currentUser?.id)
  )];
  const singleLockHolder = remoteLockHolderIds.length === 1
    ? users.find((u) => u.id === remoteLockHolderIds[0])
    : null;

  const snapSource = editableElements.length > 0 ? editableElements : selectedElements;
  const strokeSource = editableShapes.length > 0 ? editableShapes : shapesSelected;

  const allSnapEnabled = snapSource.every((el) => el.properties?.snapToGrid !== false);
  const someSnapEnabled = snapSource.some((el) => el.properties?.snapToGrid !== false);
  const snapCheckedState = allSnapEnabled ? true : someSnapEnabled ? 'mixed' : false;

  const allStrokeEnabled = strokeSource.length > 0 && strokeSource.every((el) => el.properties?.strokeEnabled !== false);
  const someStrokeEnabled = strokeSource.some((el) => el.properties?.strokeEnabled !== false);
  const strokeCheckedState = allStrokeEnabled ? true : someStrokeEnabled ? 'mixed' : false;

  const currentRotationDeg = (() => {
    if (inputRotation !== '') {
      const parsed = parseInt(inputRotation, 10);
      if (Number.isFinite(parsed)) return parsed;
    }
    return radToDeg(selectedEl.properties?.rotation || 0);
  })();

  const syncWidthInput = () => {
    if (selectedElements.length > 0) {
      const firstWidth = selectedElements[0].width;
      const allSameWidth = selectedElements.every((el) => el.width === firstWidth);
      setInputWidth(allSameWidth ? String(firstWidth) : '');
    }
  };

  const commitWidth = () => {
    const clamped = clampIntRange(inputWidth, 10, 2000);
    if (clamped !== null) {
      const ok = handleInspectorChange({ width: clamped });
      if (ok !== false) {
        setInputWidth(String(clamped));
      } else {
        syncWidthInput();
      }
    } else {
      syncWidthInput();
    }
  };

  const syncHeightInput = () => {
    if (selectedElements.length > 0) {
      const firstHeight = selectedElements[0].height;
      const allSameHeight = selectedElements.every((el) => el.height === firstHeight);
      setInputHeight(allSameHeight ? String(firstHeight) : '');
    }
  };

  const commitHeight = () => {
    const clamped = clampIntRange(inputHeight, 10, 2000);
    if (clamped !== null) {
      const ok = handleInspectorChange({ height: clamped });
      if (ok !== false) {
        setInputHeight(String(clamped));
      } else {
        syncHeightInput();
      }
    } else {
      syncHeightInput();
    }
  };

  const syncRotationInput = () => {
    if (selectedElements.length > 0) {
      const normalizedDeg = radToDeg(selectedElements[0].properties?.rotation || 0);
      const allSameRot = selectedElements.every(
        (el) => radToDeg(el.properties?.rotation || 0) === normalizedDeg
      );
      setInputRotation(allSameRot ? String(normalizedDeg) : '');
    }
  };

  const commitRotation = () => {
    const clamped = clampIntRange(inputRotation, 0, 360);
    if (clamped !== null) {
      const rad = degToRad(clamped);
      const ok = handleInspectorChange((el) => ({
        properties: { ...(el.properties || {}), rotation: rad },
      }));
      if (ok !== false) {
        setInputRotation(String(clamped % 360));
      } else {
        syncRotationInput();
      }
    } else {
      syncRotationInput();
    }
  };

  const commonFill = strokeSource.length > 0 && strokeSource.every((el) => el.properties?.fill === strokeSource[0].properties?.fill)
    ? strokeSource[0].properties?.fill
    : null;
  const commonStroke = strokeSource.length > 0 && strokeSource.every((el) => el.properties?.stroke === strokeSource[0].properties?.stroke)
    ? strokeSource[0].properties?.stroke
    : null;

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <h2 className="text-xs font-bold text-slate-200 uppercase tracking-widest">
            Selected
          </h2>
          <span className="text-xs bg-sky-500/10 text-sky-300 font-bold px-2.5 py-0.5 rounded-full border border-sky-500/25">
            {selectedElementIds.length} selected
          </span>
        </div>

        {allUnavailable && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
              hasBoardLocked
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
            }`}
          >
            <Icon
              name="lock"
              className={`w-3.5 h-3.5 shrink-0 ${hasBoardLocked ? 'text-amber-300' : 'text-sky-300'}`}
            />
            <span>
              {allBoardLocked
                ? 'Locked on board — unlock in Layers to edit.'
                : !hasBoardLocked
                ? (selectedElementIds.length === 1
                    ? `${singleLockHolder?.name || 'Someone'} is editing this item.`
                    : singleLockHolder
                    ? `${singleLockHolder.name} is editing selected items.`
                    : 'Someone else is editing selected items.')
                : 'Selected items are locked or being edited by someone else.'}
            </span>
          </div>
        )}

        <fieldset disabled={allUnavailable} className="space-y-4 disabled:opacity-60">

        {/* Width & Height Inputs */}
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label htmlFor={widthId} className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-1 select-none">
              Width (px)
            </label>
            <input
              id={widthId}
              type="number"
              min="10"
              max="2000"
              value={inputWidth}
              placeholder={selectedElementIds.length > 1 && inputWidth === '' ? 'Mixed' : 'Width'}
              onFocus={() => {
                escapeCancelRef.current = false;
                handleStartInspectorTransform();
              }}
              onBlur={() => {
                if (escapeCancelRef.current) {
                  escapeCancelRef.current = false;
                  syncWidthInput();
                } else {
                  commitWidth();
                }
                handleEndInspectorTransform({ source: 'focus' });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  escapeCancelRef.current = true;
                  syncWidthInput();
                  e.currentTarget.blur();
                }
              }}
              onChange={(e) => setInputWidth(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
            />
          </div>
          <div>
            <label htmlFor={heightId} className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-1 select-none">
              Height (px)
            </label>
            <input
              id={heightId}
              type="number"
              min="10"
              max="2000"
              value={inputHeight}
              placeholder={selectedElementIds.length > 1 && inputHeight === '' ? 'Mixed' : 'Height'}
              onFocus={() => {
                escapeCancelRef.current = false;
                handleStartInspectorTransform();
              }}
              onBlur={() => {
                if (escapeCancelRef.current) {
                  escapeCancelRef.current = false;
                  syncHeightInput();
                } else {
                  commitHeight();
                }
                handleEndInspectorTransform({ source: 'focus' });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  escapeCancelRef.current = true;
                  syncHeightInput();
                  e.currentTarget.blur();
                }
              }}
              onChange={(e) => setInputHeight(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
            />
          </div>
        </div>

        {/* Rotation Control */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor={rotationId} className="text-[10px] font-bold text-slate-300 uppercase tracking-wider select-none">
              Rotation
            </label>
            <span className="text-xs font-mono text-slate-300">
              {currentRotationDeg}°
            </span>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              aria-label="Rotation angle"
              min="0"
              max="360"
              value={currentRotationDeg}
              onPointerDown={() => handleStartInspectorTransform({ isSlider: true })}
              onMouseUp={handleEndInspectorTransform}
              onTouchEnd={handleEndInspectorTransform}
              onPointerCancel={handleEndInspectorTransform}
              onChange={(e) => {
                const deg = parseInt(e.target.value, 10);
                const rad = degToRad(deg);
                const ok = handleInspectorChange((el) => ({
                  properties: {
                    ...(el.properties || {}),
                    rotation: rad,
                  },
                }));
                if (ok !== false) {
                  setInputRotation(String(deg));
                } else {
                  syncRotationInput();
                }
              }}
              className="flex-1 h-6 bg-transparent cursor-pointer accent-sky-500"
            />
            <input
              id={rotationId}
              type="number"
              min="0"
              max="360"
              value={inputRotation}
              placeholder={selectedElementIds.length > 1 && inputRotation === '' ? 'Mixed' : '0'}
              onFocus={() => {
                escapeCancelRef.current = false;
                handleStartInspectorTransform();
              }}
              onBlur={() => {
                if (escapeCancelRef.current) {
                  escapeCancelRef.current = false;
                  syncRotationInput();
                } else {
                  commitRotation();
                }
                handleEndInspectorTransform({ source: 'focus' });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  escapeCancelRef.current = true;
                  syncRotationInput();
                  e.currentTarget.blur();
                }
              }}
              onChange={(e) => setInputRotation(e.target.value)}
              className="w-16 px-2 py-1.5 bg-slate-950/80 border border-slate-800 rounded-lg text-xs text-center text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
            />
          </div>
        </div>

        {/* Snapping Control */}
        <div className="flex items-center justify-between border-t border-slate-800/85 pt-3 select-none">
          <div className="flex flex-col gap-0.5 text-left">
            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
              Snap to grid
            </span>
            <span className="text-[10px] text-slate-400">
              Snap to grid cells when board grid snapping is on
            </span>
          </div>
          <button
            type="button"
            role="checkbox"
            aria-checked={snapCheckedState}
            aria-label="Toggle grid snapping"
            onClick={() => {
              const nextSnap = !allSnapEnabled;
              handleInspectorChange({
                properties: {
                  snapToGrid: nextSnap
                }
              });
            }}
            className={`w-10 h-6 rounded-full p-0.5 border transition-colors duration-200 cursor-pointer flex items-center shrink-0 ${
              allSnapEnabled
                ? 'bg-sky-500 border-sky-600 justify-end'
                : someSnapEnabled
                ? 'bg-sky-500/40 border-sky-500/60 justify-center'
                : 'bg-slate-950/80 border-slate-700 justify-start'
            }`}
            title="Toggle grid snapping"
          >
            <span className="w-4 h-4 rounded-full shadow-md bg-white" />
          </button>
        </div>

        {/* Layer Order Controls */}
        <div className="border-t border-slate-800/85 pt-3 space-y-2">
          <span className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider select-none">
            Layer order
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => adjustSelectedElementsLayer('front')}
              className="py-2 px-2.5 rounded-lg bg-slate-950/60 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              title="Bring to front"
            >
              <Icon name="chevrons-up" className="w-3.5 h-3.5" />
              <span>Bring to front</span>
            </button>
            <button
              type="button"
              onClick={() => adjustSelectedElementsLayer('forward')}
              className="py-2 px-2.5 rounded-lg bg-slate-950/60 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              title="Bring forward"
            >
              <Icon name="chevron-up" className="w-3.5 h-3.5" />
              <span>Bring forward</span>
            </button>
            <button
              type="button"
              onClick={() => adjustSelectedElementsLayer('backward')}
              className="py-2 px-2.5 rounded-lg bg-slate-950/60 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              title="Send backward"
            >
              <Icon name="chevron-down" className="w-3.5 h-3.5" />
              <span>Send backward</span>
            </button>
            <button
              type="button"
              onClick={() => adjustSelectedElementsLayer('back')}
              className="py-2 px-2.5 rounded-lg bg-slate-950/60 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              title="Send to back"
            >
              <Icon name="chevrons-down" className="w-3.5 h-3.5" />
              <span>Send to back</span>
            </button>
          </div>
        </div>

        {/* Dynamic Style Controls */}
        {shapesSelected.length > 0 && (
          <fieldset
            disabled={allShapesUnavailable}
            className="border-t border-slate-800/85 pt-4 space-y-4 disabled:opacity-60"
          >
            <h3 className="text-[10px] font-bold text-slate-300 uppercase tracking-widest select-none">
              {shapesSelected.length < selectedElements.length
                ? `Style (${shapesSelected.length} ${shapesSelected.length === 1 ? 'shape' : 'shapes'})`
                : 'Style'}
            </h3>

            {/* Shape Type Selector */}
            <div className="space-y-1">
              <label htmlFor={shapeId} className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider select-none">
                Shape
              </label>
              <select
                id={shapeId}
                value={strokeSource.every((el) => el.type === strokeSource[0].type) ? strokeSource[0].type : ''}
                onChange={(e) => {
                  const newType = e.target.value;
                  handleShapeStyleChange({ type: newType });
                }}
                className="w-full px-3 py-2 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-100 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition cursor-pointer"
              >
                <option value="" disabled>Mixed shapes</option>
                <option value="rectangle">Rectangle</option>
                <option value="circle">Circle</option>
                <option value="triangle">Triangle</option>
                <option value="star">Star</option>
                <option value="hexagon">Hexagon</option>
              </select>
            </div>

            {/* Fill Controls */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider select-none">
                  Fill
                </span>
                <span className="text-[10px] text-slate-300 font-mono">
                  {(() => {
                    const firstFillOpacity = strokeSource[0].properties?.fillOpacity;
                    const allSameOpacity = strokeSource.every((el) => el.properties?.fillOpacity === firstFillOpacity);
                    return allSameOpacity ? formatPercent(firstFillOpacity !== undefined ? firstFillOpacity : 1) : 'Mixed';
                  })()}
                </span>
              </div>

              {/* Preset Row + Picker */}
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select fill color ${c}`}
                    aria-pressed={commonFill === c}
                    onClick={() => handleShapeStyleChange({ properties: { fill: c } })}
                    className={`w-6 h-6 rounded-full border hover:scale-110 active:scale-95 transition cursor-pointer ${
                      commonFill === c ? 'ring-2 ring-sky-400 border-white scale-105' : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <div
                  className="relative w-6 h-6 rounded-full border border-slate-600 overflow-hidden cursor-pointer bg-slate-950 flex items-center justify-center focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950"
                  title="Custom fill color"
                >
                  <input
                    type="color"
                    aria-label="Custom fill color"
                    value={strokeSource[0].properties?.fill || '#3b82f6'}
                    onFocus={() => handleStartInspectorTransform({ targetIds: shapeTargetIds })}
                    onBlur={handleEndInspectorTransform}
                    onChange={(e) => handleShapeStyleChange({ properties: { fill: e.target.value } })}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <Icon name="pipette" className="w-3 h-3 text-slate-300 pointer-events-none select-none" />
                </div>
              </div>

              {/* Fill Opacity Slider */}
              <input
                type="range"
                aria-label="Fill opacity"
                min="0"
                max="1"
                step="0.05"
                value={(() => {
                  const firstFillOpacity = strokeSource[0].properties?.fillOpacity;
                  const allSameOpacity = strokeSource.every((el) => el.properties?.fillOpacity === firstFillOpacity);
                  return allSameOpacity ? (firstFillOpacity !== undefined ? firstFillOpacity : 1) : 1;
                })()}
                onPointerDown={() => handleStartInspectorTransform({ isSlider: true, targetIds: shapeTargetIds })}
                onMouseUp={handleEndInspectorTransform}
                onTouchEnd={handleEndInspectorTransform}
                onPointerCancel={handleEndInspectorTransform}
                onChange={(e) => handleShapeStyleChange({ properties: { fillOpacity: parseFloat(e.target.value) } })}
                className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
              />
            </div>

            {/* Outline Controls */}
            <div className="space-y-2 border-t border-slate-800/60 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider select-none">
                  Outline
                </span>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={strokeCheckedState}
                  aria-label="Toggle outline"
                  onClick={() => {
                    const nextEnabled = !allStrokeEnabled;
                    handleShapeStyleChange({ properties: { strokeEnabled: nextEnabled } });
                  }}
                  className={`w-10 h-6 rounded-full p-0.5 border transition-colors duration-200 cursor-pointer flex items-center ${
                    allStrokeEnabled
                      ? 'bg-sky-500 border-sky-600 justify-end'
                      : someStrokeEnabled
                      ? 'bg-sky-500/40 border-sky-500/60 justify-center'
                      : 'bg-slate-950/80 border-slate-700 justify-start'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                </button>
              </div>

              {someStrokeEnabled && (
                <div className="space-y-3 pt-1.5 animate-in fade-in duration-200">
                  {/* Outline Color */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Select outline color ${c}`}
                        aria-pressed={commonStroke === c}
                        onClick={() => handleShapeStyleChange({ properties: { stroke: c } })}
                        className={`w-6 h-6 rounded-full border hover:scale-110 active:scale-95 transition cursor-pointer ${
                          commonStroke === c ? 'ring-2 ring-sky-400 border-white scale-105' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <div
                      className="relative w-6 h-6 rounded-full border border-slate-600 overflow-hidden cursor-pointer bg-slate-950 flex items-center justify-center focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950"
                      title="Custom outline color"
                    >
                      <input
                        type="color"
                        aria-label="Custom outline color"
                        value={strokeSource[0].properties?.stroke || '#2563eb'}
                        onFocus={() => handleStartInspectorTransform({ targetIds: shapeTargetIds })}
                        onBlur={handleEndInspectorTransform}
                        onChange={(e) => handleShapeStyleChange({ properties: { stroke: e.target.value } })}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <Icon name="pipette" className="w-3 h-3 text-slate-300 pointer-events-none select-none" />
                    </div>
                  </div>

                  {/* Outline Width Slider */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                      <span>Outline width</span>
                      <span>
                        {(() => {
                          const firstStrokeWidth = strokeSource[0].properties?.strokeWidth;
                          const allSameWidth = strokeSource.every((el) => el.properties?.strokeWidth === firstStrokeWidth);
                          return allSameWidth ? `${firstStrokeWidth !== undefined ? firstStrokeWidth : 2}px` : 'Mixed';
                        })()}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Outline width"
                      min="1"
                      max="15"
                      step="1"
                      value={(() => {
                        const firstStrokeWidth = strokeSource[0].properties?.strokeWidth;
                        const allSameWidth = strokeSource.every((el) => el.properties?.strokeWidth === firstStrokeWidth);
                        return allSameWidth ? (firstStrokeWidth !== undefined ? firstStrokeWidth : 2) : 2;
                      })()}
                      onPointerDown={() => handleStartInspectorTransform({ isSlider: true, targetIds: shapeTargetIds })}
                      onMouseUp={handleEndInspectorTransform}
                      onTouchEnd={handleEndInspectorTransform}
                      onPointerCancel={handleEndInspectorTransform}
                      onChange={(e) => handleShapeStyleChange({ properties: { strokeWidth: parseInt(e.target.value, 10) } })}
                      className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
                    />
                  </div>

                  {/* Outline Opacity Slider */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                      <span>Outline opacity</span>
                      <span>
                        {(() => {
                          const firstStrokeOpacity = strokeSource[0].properties?.strokeOpacity;
                          const allSameOpacity = strokeSource.every((el) => el.properties?.strokeOpacity === firstStrokeOpacity);
                          return allSameOpacity ? formatPercent(firstStrokeOpacity !== undefined ? firstStrokeOpacity : 1) : 'Mixed';
                        })()}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Outline opacity"
                      min="0"
                      max="1"
                      step="0.05"
                      value={(() => {
                        const firstStrokeOpacity = strokeSource[0].properties?.strokeOpacity;
                        const allSameOpacity = strokeSource.every((el) => el.properties?.strokeOpacity === firstStrokeOpacity);
                        return allSameOpacity ? (firstStrokeOpacity !== undefined ? firstStrokeOpacity : 1) : 1;
                      })()}
                      onPointerDown={() => handleStartInspectorTransform({ isSlider: true, targetIds: shapeTargetIds })}
                      onMouseUp={handleEndInspectorTransform}
                      onTouchEnd={handleEndInspectorTransform}
                      onPointerCancel={handleEndInspectorTransform}
                      onChange={(e) => handleShapeStyleChange({ properties: { strokeOpacity: parseFloat(e.target.value) } })}
                      className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </fieldset>
        )}

        {/* Delete Button */}
        <button
          type="button"
          disabled={deletableCount === 0}
          onClick={handleDeleteSelected}
          title={
            deletableCount === 0
              ? (!hasBoardLocked
                  ? (selectedElementIds.length === 1
                      ? 'Someone else is editing this item'
                      : 'Someone else is editing selected items')
                  : (selectedElementIds.length === 1
                      ? 'Selected item is locked — unlock in Layers to delete'
                      : 'Selected items are locked — unlock them in Layers to delete'))
              : deletableCount < selectedElementIds.length
              ? `Delete ${deletableCount} unlocked ${deletableCount === 1 ? 'item' : 'items'}`
              : (selectedElementIds.length === 1 ? 'Delete selected item' : 'Delete selected items')
          }
          className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            deletableCount === 0
              ? 'bg-slate-900/40 border-slate-800 text-slate-500 cursor-not-allowed opacity-50'
              : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/35 hover:border-rose-500/60 text-rose-400 cursor-pointer active:scale-[0.98]'
          }`}
        >
          <Icon name="trash" className="w-3.5 h-3.5" />
          <span>
            {deletableCount > 0 && deletableCount < selectedElementIds.length
              ? `Delete ${deletableCount} unlocked ${deletableCount === 1 ? 'item' : 'items'}`
              : (selectedElementIds.length === 1 ? 'Delete item' : `Delete ${selectedElementIds.length} items`)}
          </span>
        </button>
        </fieldset>
      </div>

      {selectedElementIds.length === 1 && selectedEl && ['rectangle', 'circle', 'triangle', 'star', 'hexagon', 'image'].includes(selectedEl.type) && (
        <TooltipInspector
          element={selectedEl}
          disabled={allUnavailable}
          onChange={handleInspectorChange}
          onStartTransform={handleStartInspectorTransform}
          onEndTransform={handleEndInspectorTransform}
        />
      )}
    </div>
  );
}
