import { useEffect, useRef, useState } from 'react';
import DieIcon from '../common/DieIcon.jsx';
import Icon from '../common/Icon.jsx';
import { useNotificationStore } from '../../state/notificationStore.js';
import { useUiStore } from '../../state/uiStore.js';
import {
  clampD20Count,
  clampDiceModifier,
  clampDiePoolCount,
  formatDiceFormula,
  formatSignedModifier,
  shouldShowRollTotal,
} from '../../lib/dice.js';
import { isEditableTarget } from '../../lib/dom.js';

export default function DiceRollerWidget({
  showDiceRoller,
  setShowDiceRoller,
  enable3dDice,
  setEnable3dDice,
  diceSizeMultiplier,
  setDiceSizeMultiplier,
  d20Count,
  setD20Count,
  d20Mode,
  setD20Mode,
  modifier = 0,
  setModifier = () => {},
  mixedDice,
  setMixedDice,
  rollHistory,
  setRollHistory,
  setHoveredRoll,
  handleRollDice,
  handleReroll,
}) {
  const { confirmDialog } = useNotificationStore();
  const { showHeader, showShortcutsModal, showSavesModal, setShowUsersPopover } = useUiStore();
  const panelRef = useRef(null);
  const closeButtonRef = useRef(null);
  const [expandedRollId, setExpandedRollId] = useState(null);
  const [modifierInput, setModifierInput] = useState(String(modifier));
  const [prevModifier, setPrevModifier] = useState(modifier);

  if (modifier !== prevModifier) {
    setPrevModifier(modifier);
    setModifierInput(String(modifier));
  }

  const formula = formatDiceFormula({ d20Count, d20Mode, mixedDice, modifier });
  const isDisabled = !formula;
  const hasAnySelection = d20Count > 0 || modifier !== 0 || Object.values(mixedDice).some((v) => v > 0);

  useEffect(() => {
    if (!showDiceRoller) {
      setHoveredRoll(null);
      return undefined;
    }
    setShowUsersPopover(false);
    const focusTimer = setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);
    return () => clearTimeout(focusTimer);
  }, [showDiceRoller, setShowUsersPopover, setHoveredRoll]);

  useEffect(() => {
    if (!showDiceRoller) return undefined;

    const closeRoller = () => {
      setShowDiceRoller(false);
      setHoveredRoll(null);
      setTimeout(() => {
        document.querySelector('[data-dice-toggle="true"]')?.focus();
      }, 0);
    };

    const onKeyDown = (e) => {
      if (confirmDialog || showShortcutsModal || showSavesModal) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeRoller();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length > 0) {
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          } else if (!panelRef.current.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }

      if (e.key === 'Enter' && !isDisabled) {
        const target = e.target;
        const inModifierInput = target?.dataset?.diceModifier === 'true';
        const inEditable = isEditableTarget(target);
        if ((!inEditable || inModifierInput) && target?.tagName !== 'BUTTON') {
          if (panelRef.current && panelRef.current.contains(target)) {
            e.preventDefault();
            if (inModifierInput) {
              const clamped = clampDiceModifier(modifierInput);
              setModifier(clamped);
              setModifierInput(String(clamped));
              handleRollDice(clamped);
            } else {
              handleRollDice();
            }
          }
        }
      }
    };

    const onPointerDown = (e) => {
      const target = e.target;
      if (
        panelRef.current?.contains(target) ||
        target?.closest?.('[data-dice-toggle="true"]') ||
        target?.closest?.('[data-dice-toast="true"]')
      ) {
        return;
      }
      setShowDiceRoller(false);
      setHoveredRoll(null);
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [
    showDiceRoller,
    confirmDialog,
    showShortcutsModal,
    showSavesModal,
    isDisabled,
    modifierInput,
    setModifier,
    handleRollDice,
    setShowDiceRoller,
    setHoveredRoll,
  ]);

  if (!showDiceRoller) return null;

  const commitModifierInput = (rawValue) => {
    const clamped = clampDiceModifier(rawValue);
    setModifier(clamped);
    setModifierInput(String(clamped));
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Dice roller"
      className={`fixed bottom-24 left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] sm:w-[400px] ${
        showHeader ? 'max-h-[calc(100dvh-12.5rem)] sm:max-h-[calc(100dvh-11rem)]' : 'max-h-[calc(100dvh-7.5rem)]'
      } bg-slate-950/90 backdrop-blur-lg border border-slate-800/80 rounded-3xl p-5 shadow-2xl z-40 flex flex-col gap-4 overflow-y-auto custom-scrollbar animate-in slide-in-from-bottom-5 fade-in duration-200 select-none`}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <Icon name="dices" className="w-4 h-4 text-indigo-400" />
          <span>Dice roller</span>
        </h2>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={() => {
            setShowDiceRoller(false);
            setHoveredRoll(null);
            setTimeout(() => {
              document.querySelector('[data-dice-toggle="true"]')?.focus();
            }, 0);
          }}
          aria-label="Close dice roller"
          className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg bg-slate-900 border border-slate-800 transition cursor-pointer active:scale-95 flex items-center justify-center"
          title="Close dice roller"
        >
          <Icon name="x" className="w-4 h-4" />
        </button>
      </div>

      {/* 3D Dice Toggle */}
      <div className="flex flex-col gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800/50">
        <div className="flex items-center justify-between">
          <label htmlFor="dice-3d-toggle" className="text-xs font-semibold text-slate-300 cursor-pointer">
            3D dice
          </label>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              id="dice-3d-toggle"
              type="checkbox"
              aria-label="3D dice"
              checked={enable3dDice}
              onChange={(e) => setEnable3dDice(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-10 h-6 bg-slate-800 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-400 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-slate-300 after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500 peer-checked:after:bg-white"></div>
          </label>
        </div>

        {enable3dDice && (
          <div className="space-y-1.5 border-t border-slate-800/40 pt-2 select-none animate-in slide-in-from-top-2 duration-200">
            <div className="flex justify-between text-[11px] text-slate-300 font-semibold">
              <label htmlFor="dice-size-slider">Dice size</label>
              <span className="text-indigo-400 font-mono">{diceSizeMultiplier.toFixed(1)}x</span>
            </div>
            <input
              id="dice-size-slider"
              type="range"
              aria-label="Dice size"
              min="0.5"
              max="2.5"
              step="0.1"
              value={diceSizeMultiplier}
              onChange={(e) => setDiceSizeMultiplier(parseFloat(e.target.value))}
              className="w-full accent-indigo-500 h-6 bg-transparent cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* d20 Configuration */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">
            d20
          </span>
          {d20Count > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setD20Count((prev) => clampD20Count(prev - 1))}
                aria-label="Decrease d20 count"
                title="Decrease d20 count"
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 transition cursor-pointer"
              >
                <Icon name="minus" className="w-3 h-3" />
              </button>
              <span className="text-xs font-bold w-5 text-center text-slate-200 font-mono">
                {d20Count}
              </span>
              <button
                type="button"
                onClick={() => setD20Count((prev) => clampD20Count(prev + 1))}
                disabled={d20Count >= 10}
                aria-label="Increase d20 count"
                title="Increase d20 count"
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 transition text-slate-300 cursor-pointer disabled:cursor-not-allowed"
              >
                <Icon name="plus" className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5 bg-slate-900/60 p-1 border border-slate-800 rounded-xl">
          {[
            { label: 'Off', nextCount: 0, mode: 'normal', title: 'No d20' },
            { label: 'Normal', nextCount: d20Count > 0 ? d20Count : 1, mode: 'normal', title: 'Standard d20 roll' },
            { label: 'Adv', nextCount: d20Count > 0 ? d20Count : 1, mode: 'advantage', title: 'Advantage — roll two d20s and keep the higher' },
            { label: 'Dis', nextCount: d20Count > 0 ? d20Count : 1, mode: 'disadvantage', title: 'Disadvantage — roll two d20s and keep the lower' },
          ].map((opt) => {
            const isActive = opt.nextCount === 0
              ? d20Count === 0
              : d20Count > 0 && d20Mode === opt.mode;
            return (
              <button
                key={opt.label}
                type="button"
                title={opt.title}
                aria-pressed={isActive}
                onClick={() => {
                  setD20Count(opt.nextCount);
                  setD20Mode(opt.mode);
                }}
                className={`py-2 px-1 text-xs font-bold rounded-lg transition-all cursor-pointer active:scale-95 text-center ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm font-extrabold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dice bag */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">
            Dice bag
          </span>
          {hasAnySelection && (
            <button
              type="button"
              onClick={() => {
                setMixedDice({ d4: 0, d6: 0, d8: 0, d10: 0, d12: 0, d100: 0 });
                setD20Count(0);
                setModifier(0);
                setModifierInput('0');
              }}
              className="min-h-[26px] px-2 py-1 rounded-lg text-xs text-rose-400 hover:text-rose-300 transition font-bold cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-2.5">
          {['d4', 'd6', 'd8', 'd10', 'd12', 'd100'].map((type) => {
            const count = mixedDice[type] || 0;
            return (
              <div
                key={type}
                className={`flex items-center justify-between px-2.5 py-2 rounded-xl border transition ${
                  count > 0
                    ? 'bg-indigo-600/10 border-indigo-500/30 text-indigo-200'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400'
                }`}
              >
                <span className={`text-sm font-black ${count > 0 ? 'text-indigo-400' : 'text-slate-300'}`}>
                  {type}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMixedDice((prev) => ({
                        ...prev,
                        [type]: clampDiePoolCount(count - 1),
                      }));
                    }}
                    disabled={count === 0}
                    aria-label={`Decrease ${type}`}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-slate-900 transition text-slate-300 cursor-pointer disabled:cursor-not-allowed"
                    title={`Decrease ${type}`}
                  >
                    <Icon name="minus" className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-sm font-bold w-5 text-center text-slate-200 font-mono">
                    {count}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMixedDice((prev) => ({
                        ...prev,
                        [type]: clampDiePoolCount(count + 1),
                      }));
                    }}
                    disabled={count >= 30}
                    aria-label={`Increase ${type}`}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 transition text-slate-300 cursor-pointer disabled:cursor-not-allowed"
                    title={`Increase ${type}`}
                  >
                    <Icon name="plus" className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Roll Modifier */}
      <div className="flex items-center justify-between bg-slate-900/50 px-3 py-2 rounded-xl border border-slate-800/80">
        <label htmlFor="dice-modifier-input" className="text-xs font-semibold text-slate-300">
          Modifier
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setModifier((prev) => clampDiceModifier(prev - 1))}
            disabled={modifier <= -99}
            aria-label="Decrease modifier"
            title="Decrease modifier"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 transition text-slate-300 cursor-pointer disabled:cursor-not-allowed"
          >
            <Icon name="minus" className="w-3.5 h-3.5" />
          </button>
          <input
            id="dice-modifier-input"
            data-dice-modifier="true"
            type="number"
            aria-label="Modifier"
            min={-99}
            max={99}
            value={modifierInput}
            onChange={(e) => {
              const raw = e.target.value;
              setModifierInput(raw);
              if (raw !== '' && raw !== '-') {
                setModifier(clampDiceModifier(raw));
              }
            }}
            onBlur={() => commitModifierInput(modifierInput)}
            className="w-14 h-8 text-center text-sm font-bold font-mono bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={() => setModifier((prev) => clampDiceModifier(prev + 1))}
            disabled={modifier >= 99}
            aria-label="Increase modifier"
            title="Increase modifier"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 transition text-slate-300 cursor-pointer disabled:cursor-not-allowed"
          >
            <Icon name="plus" className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Roll Button */}
      <button
        type="button"
        onClick={() => {
          const clamped = clampDiceModifier(modifierInput);
          setModifier(clamped);
          setModifierInput(String(clamped));
          handleRollDice(clamped);
        }}
        disabled={isDisabled}
        className="w-full py-3.5 bg-gradient-to-r from-indigo-700 to-violet-700 hover:from-indigo-600 hover:to-violet-600 text-white font-bold text-sm rounded-xl shadow-xl shadow-indigo-950/40 hover:shadow-indigo-600/10 border border-indigo-500/30 transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer active:scale-97 disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:from-indigo-700 disabled:hover:to-violet-700"
      >
        <Icon name="dices" className="w-4 h-4" />
        <span>{isDisabled ? 'Select dice to roll' : `Roll ${formula}`}</span>
      </button>

      {/* Roll history */}
      <div className="border-t border-slate-800/80 pt-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-300">
            Roll history
          </span>
          {rollHistory.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setRollHistory([]);
                setHoveredRoll(null);
                setExpandedRollId(null);
              }}
              aria-label="Clear roll history"
              className="min-h-[26px] px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-200 cursor-pointer font-bold flex items-center gap-1"
            >
              <Icon name="trash" className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {rollHistory.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4 bg-slate-950/10 border border-dashed border-slate-800/60 rounded-xl">
            No rolls yet.
          </p>
        ) : (
          <div className="max-h-72 sm:max-h-80 overflow-y-auto space-y-2 pr-0.5 custom-scrollbar">
            {rollHistory.map((roll) => {
              const form = formatDiceFormula({
                d20: roll.d20,
                dice: roll.dice,
                modifier: roll.modifier || 0,
              });
              const hasD20 = roll.d20 && roll.d20.count > 0;
              const hasPool = roll.dice && roll.dice.length > 0;
              const showTotal = shouldShowRollTotal(roll);
              const isExpanded = expandedRollId === roll.rollId;
              const modText = formatSignedModifier(roll.modifier || 0);

              return (
                <div
                  key={roll.rollId}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoveredRoll({ ...roll, clientTop: rect.top });
                  }}
                  onMouseLeave={() => setHoveredRoll(null)}
                  className="text-xs p-3 rounded-xl bg-slate-900 border border-slate-800/60 hover:bg-slate-850 hover:border-slate-700 flex flex-col gap-2 transition duration-150"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={(e) => {
                        const cardRect = e.currentTarget.closest('div.rounded-xl')?.getBoundingClientRect();
                        setHoveredRoll((prev) =>
                          prev?.rollId === roll.rollId ? null : { ...roll, clientTop: cardRect?.top || 200 }
                        );
                        setExpandedRollId((prev) => (prev === roll.rollId ? null : roll.rollId));
                      }}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left bg-transparent border-0 min-h-[24px] py-1 cursor-pointer rounded"
                    >
                      <span className="flex items-center gap-2 font-bold min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/10 shrink-0"
                          style={{ backgroundColor: roll.userColor }}
                        />
                        <span className="text-slate-200 truncate max-w-[130px] font-black text-xs">
                          {roll.userName}
                        </span>
                      </span>
                      <span className="text-slate-400 text-[10px] shrink-0">
                        {new Date(roll.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </button>
                    {handleReroll && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleReroll(roll);
                        }}
                        aria-label={`Roll ${form} again`}
                        title="Roll again"
                        className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-slate-300 hover:text-indigo-300 hover:border-indigo-500/40 transition cursor-pointer shrink-0"
                      >
                        <Icon name="refresh" className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-indigo-400 font-extrabold truncate max-w-[180px] text-xs">
                      {form}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {hasD20 && (
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          {roll.d20.rolls.map((r, idx) => (
                            <span key={idx} className="flex items-center gap-0.5">
                              <DieIcon
                                type={20}
                                value={r.kept}
                                size="w-5 h-5"
                                isKept={true}
                                userColor={roll.userColor}
                              />
                              {roll.d20.mode !== 'normal' && (
                                <DieIcon
                                  type={20}
                                  value={r.discarded}
                                  size="w-5 h-5"
                                  isKept={false}
                                  isDiscarded={true}
                                  userColor={roll.userColor}
                                />
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                      {showTotal && (
                        <span className="text-indigo-300 font-black ml-1 bg-indigo-500/15 px-2 py-0.5 rounded text-[11px]">
                          ={roll.totalSum}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Mobile / narrow viewport inline roll breakdown */}
                  {isExpanded && (hasPool || modText) && (
                    <div className="min-[1120px]:hidden border-t border-slate-800/80 pt-2 mt-1 flex flex-col gap-2">
                      {hasPool && (
                        <div className="flex flex-wrap gap-3">
                          {roll.dice.map((group, gIdx) => (
                            <div key={gIdx} className="flex flex-col gap-1">
                              <span className="text-[10px] font-bold text-indigo-300">
                                {group.count}d{group.type}
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {group.rolls.map((val, idx) => (
                                  <DieIcon
                                    key={idx}
                                    type={group.type}
                                    value={val}
                                    size="w-6 h-6"
                                    isKept={true}
                                    userColor={roll.userColor}
                                  />
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {modText && (
                        <div className="flex items-center justify-between text-[11px] text-slate-300">
                          <span>Modifier</span>
                          <span className="font-mono font-bold text-indigo-300">{modText}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
