import { useState, useId, useRef } from 'react';
import Icon from '../common/Icon.jsx';
import {
  newTrackerId,
  newStatId,
  adjustTrackerValue,
  formatTrackerColorLabel,
} from '../../lib/tooltipMath.js';

function TrackerRow({
  tracker,
  quickAdjustValue,
  onQuickAdjustChange,
  onQuickAdjust,
  onStepAdjust,
  onUpdate,
  onRemove,
  onStartTransform,
  onEndTransform,
}) {
  const [labelDraft, setLabelDraft] = useState(tracker.label || '');
  const [valueDraft, setValueDraft] = useState(
    tracker.value === undefined || tracker.value === null ? '' : String(tracker.value)
  );
  const [maxDraft, setMaxDraft] = useState(
    tracker.max === undefined || tracker.max === null ? '' : String(tracker.max)
  );
  const cancelOnBlurRef = useRef(false);

  const [prevTracker, setPrevTracker] = useState(tracker);
  if (
    tracker.label !== prevTracker.label ||
    tracker.value !== prevTracker.value ||
    tracker.max !== prevTracker.max
  ) {
    setPrevTracker(tracker);
    setLabelDraft(tracker.label || '');
    setValueDraft(tracker.value === undefined || tracker.value === null ? '' : String(tracker.value));
    setMaxDraft(tracker.max === undefined || tracker.max === null ? '' : String(tracker.max));
  }

  const colors = ['red', 'green', 'blue', 'amber', 'purple', 'rose'];
  const colorMap = {
    red: 'bg-red-500',
    green: 'bg-emerald-500',
    blue: 'bg-blue-500',
    amber: 'bg-amber-500',
    purple: 'bg-purple-500',
    rose: 'bg-rose-500',
  };

  const parsedQuickAmount = parseInt(quickAdjustValue || '', 10);
  const isQuickValid = Number.isFinite(parsedQuickAmount) && parsedQuickAmount > 0;

  return (
    <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800/80 space-y-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <input
          type="text"
          aria-label="Bar label"
          value={labelDraft}
          onFocus={() => {
            cancelOnBlurRef.current = false;
            onStartTransform?.();
          }}
          onChange={(e) => setLabelDraft(e.target.value)}
          onBlur={() => {
            if (cancelOnBlurRef.current) {
              cancelOnBlurRef.current = false;
              setLabelDraft(tracker.label || '');
            } else if (labelDraft !== tracker.label) {
              if (onUpdate(tracker.id, { label: labelDraft }) === false) {
                setLabelDraft(tracker.label || '');
              }
            }
            onEndTransform?.({ source: 'focus' });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              cancelOnBlurRef.current = true;
              setLabelDraft(tracker.label || '');
              e.currentTarget.blur();
            }
          }}
          placeholder="Label (e.g., HP)"
          className="flex-1 min-w-0 px-2 py-1 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
        />
        <div className="flex items-center gap-1">
          <input
            type="number"
            aria-label={`${tracker.label || 'Bar'} current value`}
            value={valueDraft}
            onFocus={() => {
              cancelOnBlurRef.current = false;
              onStartTransform?.();
            }}
            onChange={(e) => setValueDraft(e.target.value)}
            onBlur={() => {
              if (cancelOnBlurRef.current) {
                cancelOnBlurRef.current = false;
                setValueDraft(String(tracker.value ?? 0));
              } else {
                const parsed = parseInt(valueDraft, 10);
                const nextVal = Number.isFinite(parsed) ? parsed : 0;
                const ok = nextVal !== tracker.value
                  ? onUpdate(tracker.id, { value: nextVal })
                  : true;
                setValueDraft(String(ok === false ? (tracker.value ?? 0) : nextVal));
              }
              onEndTransform?.({ source: 'focus' });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                cancelOnBlurRef.current = true;
                setValueDraft(String(tracker.value ?? 0));
                e.currentTarget.blur();
              }
            }}
            className="w-10 min-[380px]:w-12 px-1 py-1 bg-slate-900 border border-slate-800 rounded-md text-xs text-center text-slate-100 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
            placeholder="0"
          />
          <span className="text-slate-400 text-xs select-none">/</span>
          <input
            type="number"
            aria-label={`${tracker.label || 'Bar'} maximum`}
            value={maxDraft}
            onFocus={() => {
              cancelOnBlurRef.current = false;
              onStartTransform?.();
            }}
            onChange={(e) => setMaxDraft(e.target.value)}
            onBlur={() => {
              if (cancelOnBlurRef.current) {
                cancelOnBlurRef.current = false;
                setMaxDraft(String(tracker.max ?? 10));
              } else {
                const parsed = parseInt(maxDraft, 10);
                const nextMax = Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
                const ok = nextMax !== tracker.max
                  ? onUpdate(tracker.id, { max: nextMax })
                  : true;
                setMaxDraft(String(ok === false ? (tracker.max ?? 10) : nextMax));
              }
              onEndTransform?.({ source: 'focus' });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                cancelOnBlurRef.current = true;
                setMaxDraft(String(tracker.max ?? 10));
                e.currentTarget.blur();
              }
            }}
            className="w-10 min-[380px]:w-12 px-1 py-1 bg-slate-900 border border-slate-800 rounded-md text-xs text-center text-slate-100 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
            placeholder="10"
          />
        </div>
        <button
          type="button"
          onClick={() => onRemove(tracker.id)}
          aria-label={`Remove ${tracker.label || 'bar'}`}
          className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
          title="Remove bar"
        >
          <Icon name="trash" className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 gap-y-1.5 text-[10px]">
        <div className="flex items-center gap-1.5">
          {colors.map((c) => {
            const label = formatTrackerColorLabel(c);
            return (
              <button
                key={c}
                type="button"
                aria-label={`${label} bar color`}
                aria-pressed={tracker.color === c}
                onClick={() => onUpdate(tracker.id, { color: c })}
                className={`w-6 h-6 rounded-full ${colorMap[c]} border transition cursor-pointer hover:scale-110 ${
                  tracker.color === c ? 'border-white ring-1 ring-white/60 scale-110' : 'border-transparent'
                }`}
                title={label}
              />
            );
          })}
        </div>

        <label className="min-h-[24px] py-0.5 flex items-center gap-1.5 text-slate-300 cursor-pointer hover:text-white select-none shrink-0">
          <input
            type="checkbox"
            checked={!!tracker.showOnCanvas}
            onChange={(e) => onUpdate(tracker.id, { showOnCanvas: e.target.checked })}
            className="rounded border-slate-700 bg-slate-900 text-sky-500"
          />
          <span>Show on board</span>
        </label>
      </div>

      <div className="flex flex-col gap-1.5 pt-1.5 border-t border-slate-900/60 select-none">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Quick adjust</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onStepAdjust(tracker.id, -1)}
              aria-label={`Subtract 1 from ${tracker.label || 'bar'}`}
              className="w-7 h-7 rounded bg-slate-900 hover:bg-rose-500/20 border border-slate-800 text-rose-300 text-xs font-bold transition cursor-pointer"
              title="Subtract 1"
            >
              -1
            </button>
            <input
              type="number"
              min="1"
              aria-label={`Adjust amount for ${tracker.label || 'bar'}`}
              value={quickAdjustValue || ''}
              onChange={(e) => onQuickAdjustChange(tracker.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && isQuickValid) {
                  e.preventDefault();
                  onQuickAdjust(tracker.id, e.shiftKey ? 'add' : 'subtract');
                }
              }}
              placeholder="Amount"
              className="w-16 px-2 py-1 bg-slate-900 border border-slate-800 rounded text-[11px] text-center text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => onStepAdjust(tracker.id, 1)}
              aria-label={`Add 1 to ${tracker.label || 'bar'}`}
              className="w-7 h-7 rounded bg-slate-900 hover:bg-emerald-500/20 border border-slate-800 text-emerald-300 text-xs font-bold transition cursor-pointer"
              title="Add 1"
            >
              +1
            </button>
          </div>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={!isQuickValid}
            onClick={() => onQuickAdjust(tracker.id, 'subtract')}
            className="flex-1 py-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-bold transition cursor-pointer active:scale-95 text-center disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Subtract (-)
          </button>
          <button
            type="button"
            disabled={!isQuickValid}
            onClick={() => onQuickAdjust(tracker.id, 'add')}
            className="flex-1 py-1.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold transition cursor-pointer active:scale-95 text-center disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Add (+)
          </button>
        </div>
      </div>
    </div>
  );
}

function StatRow({ stat, onUpdate, onRemove, onStartTransform, onEndTransform }) {
  const [labelDraft, setLabelDraft] = useState(stat.label || '');
  const [valueDraft, setValueDraft] = useState(stat.value || '');
  const [prevStat, setPrevStat] = useState(stat);
  const cancelOnBlurRef = useRef(false);

  if (stat.label !== prevStat.label || stat.value !== prevStat.value) {
    setPrevStat(stat);
    setLabelDraft(stat.label || '');
    setValueDraft(stat.value || '');
  }

  return (
    <div className="flex items-center gap-1.5">
      <input
        type="text"
        aria-label="Stat label"
        value={labelDraft}
        onFocus={() => {
          cancelOnBlurRef.current = false;
          onStartTransform?.();
        }}
        onChange={(e) => setLabelDraft(e.target.value)}
        onBlur={() => {
          if (cancelOnBlurRef.current) {
            cancelOnBlurRef.current = false;
            setLabelDraft(stat.label || '');
          } else if (labelDraft !== stat.label) {
            if (onUpdate(stat.id, { label: labelDraft }) === false) {
              setLabelDraft(stat.label || '');
            }
          }
          onEndTransform?.({ source: 'focus' });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            cancelOnBlurRef.current = true;
            setLabelDraft(stat.label || '');
            e.currentTarget.blur();
          }
        }}
        placeholder="Label (e.g., AC)"
        className="flex-1 min-w-0 px-2 py-1.5 bg-slate-950/80 border border-slate-800 rounded-md text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
      />
      <input
        type="text"
        aria-label="Stat value"
        value={valueDraft}
        onFocus={() => {
          cancelOnBlurRef.current = false;
          onStartTransform?.();
        }}
        onChange={(e) => setValueDraft(e.target.value)}
        onBlur={() => {
          if (cancelOnBlurRef.current) {
            cancelOnBlurRef.current = false;
            setValueDraft(stat.value || '');
          } else if (valueDraft !== stat.value) {
            if (onUpdate(stat.id, { value: valueDraft }) === false) {
              setValueDraft(stat.value || '');
            }
          }
          onEndTransform?.({ source: 'focus' });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            cancelOnBlurRef.current = true;
            setValueDraft(stat.value || '');
            e.currentTarget.blur();
          }
        }}
        placeholder="Value (e.g., 16)"
        className="flex-1 min-w-0 px-2 py-1.5 bg-slate-950/80 border border-slate-800 rounded-md text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
      />
      <button
        type="button"
        onClick={() => onRemove(stat.id)}
        aria-label={`Remove ${stat.label || 'stat'}`}
        className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
        title="Remove stat"
      >
        <Icon name="trash" className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

const getBaseTooltip = (el) =>
  el?.properties?.tooltip || {
    enabled: false,
    title: '',
    trackers: [],
    stats: [],
  };

export default function TooltipInspector({
  element,
  disabled = false,
  onChange,
  onStartTransform,
  onEndTransform,
}) {
  const titleId = useId();
  const titleCancelRef = useRef(false);
  const tooltip = getBaseTooltip(element);

  const [prevElementId, setPrevElementId] = useState(element.id);
  const [prevTitle, setPrevTitle] = useState(tooltip.title);
  const [localTitle, setLocalTitle] = useState(tooltip.title || '');

  if (element.id !== prevElementId || tooltip.title !== prevTitle) {
    setPrevElementId(element.id);
    setPrevTitle(tooltip.title);
    setLocalTitle(tooltip.title || '');
  }

  const [quickAdjustValues, setQuickAdjustValues] = useState({});

  const updateTooltip = (updater) =>
    onChange((el) => {
      const currentTooltip = getBaseTooltip(el);
      const patch = typeof updater === 'function' ? updater(currentTooltip) : updater;
      if (!patch) return null;
      return {
        properties: {
          tooltip: {
            ...currentTooltip,
            ...patch,
          },
        },
      };
    });

  const handleTitleBlur = () => {
    if (titleCancelRef.current) {
      titleCancelRef.current = false;
      setLocalTitle(tooltip.title || '');
    } else if (localTitle !== tooltip.title) {
      if (updateTooltip({ title: localTitle }) === false) {
        setLocalTitle(tooltip.title || '');
      }
    }
    onEndTransform?.({ source: 'focus' });
  };

  const handleAddTracker = () => {
    const newTracker = {
      id: newTrackerId(),
      label: 'HP',
      value: 10,
      max: 10,
      color: 'red',
      showOnCanvas: true,
    };
    updateTooltip((curr) => ({
      trackers: [...(curr.trackers || []), newTracker],
    }));
  };

  const handleUpdateTracker = (trackerId, updates) =>
    updateTooltip((curr) => ({
      trackers: (curr.trackers || []).map((t) =>
        t.id === trackerId ? { ...t, ...updates } : t
      ),
    }));

  const handleRemoveTracker = (trackerId) => {
    updateTooltip((curr) => ({
      trackers: (curr.trackers || []).filter((t) => t.id !== trackerId),
    }));
  };

  const handleQuickAdjust = (trackerId, type) => {
    const adjustVal = parseInt(quickAdjustValues[trackerId] || '', 10);
    if (!Number.isFinite(adjustVal) || adjustVal <= 0) return;

    const delta = type === 'subtract' ? -adjustVal : adjustVal;
    const ok = updateTooltip((curr) => {
      const tracker = (curr.trackers || []).find((t) => t.id === trackerId);
      if (!tracker) return null;
      const newValue = adjustTrackerValue(tracker.value, delta, tracker.max);
      return {
        trackers: (curr.trackers || []).map((t) =>
          t.id === trackerId ? { ...t, value: newValue } : t
        ),
      };
    });
    if (ok !== false) {
      setQuickAdjustValues((prev) => ({ ...prev, [trackerId]: '' }));
    }
  };

  const handleStepAdjust = (trackerId, delta) => {
    updateTooltip((curr) => {
      const tracker = (curr.trackers || []).find((t) => t.id === trackerId);
      if (!tracker) return null;
      const newValue = adjustTrackerValue(tracker.value, delta, tracker.max);
      return {
        trackers: (curr.trackers || []).map((t) =>
          t.id === trackerId ? { ...t, value: newValue } : t
        ),
      };
    });
  };

  const handleAddStat = () => {
    const newStat = {
      id: newStatId(),
      label: 'AC',
      value: '10',
    };
    updateTooltip((curr) => ({
      stats: [...(curr.stats || []), newStat],
    }));
  };

  const handleUpdateStat = (statId, updates) =>
    updateTooltip((curr) => ({
      stats: (curr.stats || []).map((s) =>
        s.id === statId ? { ...s, ...updates } : s
      ),
    }));

  const handleRemoveStat = (statId) => {
    updateTooltip((curr) => ({
      stats: (curr.stats || []).filter((s) => s.id !== statId),
    }));
  };

  const trackers = tooltip.trackers || [];
  const stats = tooltip.stats || [];

  return (
    <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
        <h2 className="text-xs font-bold text-slate-200 uppercase tracking-widest flex items-center gap-1.5 select-none">
          <Icon name="message-square" className="w-3.5 h-3.5 text-slate-300" />
          <span>Info card</span>
        </h2>
        <button
          type="button"
          role="switch"
          disabled={disabled}
          aria-checked={!!tooltip.enabled}
          aria-label="Enable info card"
          onClick={() => updateTooltip((curr) => ({ enabled: !curr.enabled }))}
          className={`w-10 h-6 rounded-full p-0.5 border transition-colors duration-200 flex items-center ${
            disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
          } ${
            tooltip.enabled
              ? 'bg-sky-500 border-sky-600 justify-end'
              : 'bg-slate-950/80 border-slate-700 justify-start'
          }`}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
        </button>
      </div>

      {tooltip.enabled && (
        <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">
          <div>
            <label htmlFor={titleId} className="block text-[10px] font-semibold text-slate-300 uppercase tracking-wider mb-1 select-none">
              Title
            </label>
            <input
              id={titleId}
              type="text"
              value={localTitle}
              disabled={disabled}
              onFocus={() => {
                titleCancelRef.current = false;
                onStartTransform?.();
              }}
              onChange={(e) => setLocalTitle(e.target.value)}
              onBlur={handleTitleBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  titleCancelRef.current = true;
                  setLocalTitle(tooltip.title || '');
                  e.currentTarget.blur();
                }
              }}
              placeholder="e.g., Grog the Barbarian"
              className="w-full px-2.5 py-1.5 bg-slate-950/80 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
            />
          </div>

          <hr className="border-slate-800/40" />

          <div className="space-y-2">
            <div className="flex items-center justify-between select-none">
              <span className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider">
                Bars
              </span>
              <button
                type="button"
                onClick={handleAddTracker}
                className="min-h-[26px] px-1.5 py-1 rounded text-[11px] text-sky-400 hover:text-sky-300 font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <Icon name="plus" className="w-3 h-3" />
                <span>Add bar</span>
              </button>
            </div>

            {trackers.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-3 rounded-lg border border-dashed border-slate-800 bg-slate-950/20">
                No bars yet. Add a bar for HP, shields, or charges.
              </p>
            ) : (
              <div className="space-y-3">
                {trackers.map((tracker) => (
                  <TrackerRow
                    key={tracker.id}
                    tracker={tracker}
                    quickAdjustValue={quickAdjustValues[tracker.id]}
                    onQuickAdjustChange={(id, val) => setQuickAdjustValues((prev) => ({ ...prev, [id]: val }))}
                    onQuickAdjust={handleQuickAdjust}
                    onStepAdjust={handleStepAdjust}
                    onUpdate={handleUpdateTracker}
                    onRemove={handleRemoveTracker}
                    onStartTransform={onStartTransform}
                    onEndTransform={onEndTransform}
                  />
                ))}
              </div>
            )}
          </div>

          <hr className="border-slate-800/40" />

          <div className="space-y-2">
            <div className="flex items-center justify-between select-none">
              <span className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider">
                Stats
              </span>
              <button
                type="button"
                onClick={handleAddStat}
                className="min-h-[26px] px-1.5 py-1 rounded text-[11px] text-sky-400 hover:text-sky-300 font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <Icon name="plus" className="w-3 h-3" />
                <span>Add stat</span>
              </button>
            </div>

            {stats.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-3 rounded-lg border border-dashed border-slate-800 bg-slate-950/20">
                No stats yet. Add quick reference fields like AC or Speed.
              </p>
            ) : (
              <div className="space-y-2">
                {stats.map((stat) => (
                  <StatRow
                    key={stat.id}
                    stat={stat}
                    onUpdate={handleUpdateStat}
                    onRemove={handleRemoveStat}
                    onStartTransform={onStartTransform}
                    onEndTransform={onEndTransform}
                  />
                ))}
              </div>
            )}
          </div>
        </fieldset>
      )}
    </div>
  );
}
