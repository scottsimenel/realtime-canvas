import { useDiceStore } from '../../state/diceStore.js';
import DieIcon from '../common/DieIcon.jsx';
import Icon from '../common/Icon.jsx';
import { clampPopoverPosition } from '../../lib/dom.js';
import {
  formatDiceFormula,
  formatSignedModifier,
  shouldShowRollTotal,
} from '../../lib/dice.js';

/**
 * ActiveRollsIndicator Component.
 * Displays live rolling/resolved dice notifications on the right side of the canvas
 * and a detailed desktop hover/tap card next to the roll history.
 */
export default function ActiveRollsIndicator() {
  const { activeRolls, setActiveRolls, rollTick, hoveredRoll } = useDiceStore();

  if (activeRolls.length === 0 && !hoveredRoll) return null;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const popoverPos =
    hoveredRoll && typeof window !== 'undefined'
      ? clampPopoverPosition(hoveredRoll.clientTop || 200, window.innerWidth, window.innerHeight, 340, 260)
      : { left: 16, top: 200 };

  return (
    <>
      {/* Floating Active Roll Notifications */}
      {activeRolls.length > 0 && (
        <div className="fixed top-28 min-[400px]:top-20 left-4 right-4 sm:left-auto sm:right-4 sm:w-full sm:max-w-md z-50 flex flex-col gap-4.5 pointer-events-none">
          {activeRolls.map((roll) => {
            const isRolling = roll.status === 'rolling';

            // Collect all dice items to display uniformly while rolling
            const allDiceToRoll = [];
            if (roll.d20 && roll.d20.count > 0) {
              for (let i = 0; i < roll.d20.count; i++) {
                allDiceToRoll.push({ type: 20, key: `d20-${i}-1` });
                if (roll.d20.mode !== 'normal') {
                  allDiceToRoll.push({ type: 20, key: `d20-${i}-2` });
                }
              }
            }
            if (roll.dice && Array.isArray(roll.dice)) {
              roll.dice.forEach((group) => {
                for (let i = 0; i < group.count; i++) {
                  allDiceToRoll.push({ type: group.type, key: `d${group.type}-${i}` });
                }
              });
            }

            const formulaText = formatDiceFormula({
              d20: roll.d20,
              dice: roll.dice,
              modifier: roll.modifier || 0,
            });
            const showTotal = shouldShowRollTotal(roll);
            const modText = formatSignedModifier(roll.modifier || 0);

            return (
              <div
                key={roll.rollId}
                data-dice-toast="true"
                className="pointer-events-auto bg-slate-900/98 border border-slate-800 backdrop-blur-md rounded-2xl p-5 shadow-2xl w-full flex flex-col gap-3 transition-all duration-300 transform scale-100 animate-in slide-in-from-right-4 fade-in"
                style={{
                  borderLeftWidth: '5px',
                  borderLeftColor: roll.userColor,
                }}
              >
                {/* Card Header: User, formula, and dismiss */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className="w-3 h-3 rounded-full border border-white/10 shrink-0"
                      style={{ backgroundColor: roll.userColor }}
                    />
                    <span className="text-sm font-black text-slate-100 truncate">{roll.userName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0 max-w-[65%]">
                    <span
                      title={formulaText}
                      className="text-xs bg-indigo-500/10 text-indigo-300 font-extrabold px-2.5 py-1 rounded-lg border border-indigo-500/25 truncate min-w-0"
                    >
                      {formulaText}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveRolls((prev) => prev.filter((r) => r.rollId !== roll.rollId))
                      }
                      aria-label="Dismiss roll notification"
                      title="Dismiss"
                      className="w-6 h-6 shrink-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
                    >
                      <Icon name="x" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Animation Roll Display or Resolved Breakdown */}
                <div className="flex flex-col items-center justify-center py-1 min-h-[75px]">
                  {isRolling ? (
                    <div className="flex flex-col items-center gap-2.5 w-full">
                      <div className="flex items-center justify-center gap-2.5 flex-wrap max-h-36 overflow-hidden">
                        {allDiceToRoll.map((d, idx) => {
                          const fakeVal = prefersReducedMotion
                            ? '?'
                            : ((rollTick + idx * 7) % d.type) + 1;
                          return (
                            <DieIcon
                              key={d.key}
                              type={d.type}
                              value={fakeVal}
                              size="w-9 h-9"
                              className="animate-spin text-slate-200 opacity-85"
                              userColor={roll.userColor}
                            />
                          );
                        })}
                      </div>
                      <span className="text-xs font-bold text-indigo-300 animate-pulse tracking-wide">
                        Rolling…
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3 w-full">
                      {roll.d20 && roll.d20.count > 0 && (
                        <div className="flex flex-col items-center gap-1.5 w-full">
                          <span className="text-[10px] font-bold text-slate-400">
                            d20
                          </span>
                          <div className="flex flex-wrap justify-center gap-2.5">
                            {roll.d20.rolls.map((r, idx) => (
                              <div key={idx} className="flex items-center bg-slate-950/80 border border-slate-800/50 p-2 rounded-xl gap-2 shadow-inner">
                                {roll.d20.mode !== 'normal' ? (
                                  <>
                                    <DieIcon
                                      type={20}
                                      value={r.kept}
                                      size="w-10 h-10"
                                      isKept={true}
                                      userColor={roll.userColor}
                                    />
                                    <DieIcon
                                      type={20}
                                      value={r.discarded}
                                      size="w-10 h-10"
                                      isKept={false}
                                      isDiscarded={true}
                                      userColor={roll.userColor}
                                    />
                                  </>
                                ) : (
                                  <DieIcon
                                    type={20}
                                    value={r.kept}
                                    size="w-10 h-10"
                                    isKept={true}
                                    userColor={roll.userColor}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {roll.dice && roll.dice.length > 0 && (
                        <div className="flex flex-col items-center gap-3 w-full border-t border-slate-800/40 pt-3">
                          <span className="text-[10px] font-bold text-slate-400">
                            Dice
                          </span>
                          <div className="flex flex-wrap justify-center gap-4">
                            {roll.dice.map((group, gIdx) => (
                              <div key={gIdx} className="flex flex-col items-center gap-1.5">
                                <span className="text-[10px] font-extrabold text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/15">
                                  {group.count}d{group.type}
                                </span>
                                <div className="flex flex-wrap justify-center gap-1.5">
                                  {group.rolls.map((val, idx) => (
                                    <DieIcon
                                      key={idx}
                                      type={group.type}
                                      value={val}
                                      size="w-8 h-8"
                                      isKept={true}
                                      userColor={roll.userColor}
                                    />
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {showTotal && (
                        <div className="text-xs font-black text-indigo-300 bg-indigo-500/10 px-4 py-1.5 rounded-full border border-indigo-500/20 animate-in zoom-in duration-300 flex items-center gap-2 shadow-sm mt-1">
                          {modText && <span className="text-slate-300 font-mono">{modText} mod</span>}
                          <span>Total:</span>
                          <span className="text-white text-base font-black">{roll.totalSum}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Roll Hover Popover Card (Desktop >= 1120px only; narrower screens expand inline) */}
      {hoveredRoll && (
        <div
          className="hidden min-[1120px]:flex fixed z-50 w-72 sm:w-80 max-h-[75vh] max-w-[calc(100vw-2rem)] bg-slate-900/98 border border-slate-700/80 backdrop-blur-lg rounded-2xl p-4 sm:p-4.5 shadow-2xl flex-col gap-3.5 pointer-events-none animate-in fade-in duration-150 overflow-hidden"
          style={{
            left: `${popoverPos.left}px`,
            top: `${popoverPos.top}px`,
          }}
        >
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-3 h-3 rounded-full border border-white/10 shrink-0"
                style={{ backgroundColor: hoveredRoll.userColor }}
              />
              <span className="text-sm font-black text-slate-100 truncate">
                {hoveredRoll.userName}
              </span>
            </div>
            <span className="text-[11px] font-bold text-slate-400 shrink-0">
              {new Date(hoveredRoll.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">
              Roll
            </span>
            <span className="text-xs bg-indigo-500/10 text-indigo-300 font-black px-2.5 py-0.5 rounded border border-indigo-500/20">
              {formatDiceFormula({
                d20: hoveredRoll.d20,
                dice: hoveredRoll.dice,
                modifier: hoveredRoll.modifier || 0,
              })}
            </span>
          </div>

          <div className="flex flex-col gap-3.5 py-1 bg-slate-950/40 border border-slate-950/80 p-3 rounded-xl">
            {hoveredRoll.d20 && hoveredRoll.d20.count > 0 && (
              <div className="flex flex-col items-center gap-1.5 w-full">
                <span className="text-[10px] font-bold text-slate-400">
                  d20
                </span>
                <div className="flex flex-wrap justify-center gap-2">
                  {hoveredRoll.d20.rolls.map((r, idx) => (
                    <div key={idx} className="flex items-center bg-slate-900/90 border border-slate-800 rounded-xl p-1.5 gap-1 shadow-inner">
                      {hoveredRoll.d20.mode !== 'normal' ? (
                        <>
                          <DieIcon
                            type={20}
                            value={r.kept}
                            size="w-9 h-9"
                            isKept={true}
                            userColor={hoveredRoll.userColor}
                          />
                          <DieIcon
                            type={20}
                            value={r.discarded}
                            size="w-9 h-9"
                            isKept={false}
                            isDiscarded={true}
                            userColor={hoveredRoll.userColor}
                          />
                        </>
                      ) : (
                        <DieIcon
                          type={20}
                          value={r.kept}
                          size="w-9 h-9"
                          isKept={true}
                          userColor={hoveredRoll.userColor}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {hoveredRoll.dice && hoveredRoll.dice.length > 0 && (
              <div className="flex flex-col gap-3 w-full border-t border-slate-800/40 pt-2.5">
                {hoveredRoll.dice.map((group, gIdx) => (
                  <div key={gIdx} className="flex flex-col items-center gap-1">
                    <span className="text-[10px] font-extrabold text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/15">
                      {group.count}d{group.type}
                    </span>
                    <div className="flex flex-wrap justify-center gap-1">
                      {group.rolls.map((val, idx) => (
                        <DieIcon
                          key={idx}
                          type={group.type}
                          value={val}
                          size="w-7 h-7"
                          isKept={true}
                          userColor={hoveredRoll.userColor}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {shouldShowRollTotal(hoveredRoll) && (
            <div className="flex items-center justify-between border-t border-slate-800/80 pt-2.5">
              <span className="text-xs font-semibold text-slate-300">
                Total{hoveredRoll.modifier ? ` (${formatSignedModifier(hoveredRoll.modifier)} mod)` : ''}
              </span>
              <span className="text-base font-black text-indigo-300 bg-indigo-500/10 px-3.5 py-1 rounded-xl border border-indigo-500/20">
                {hoveredRoll.totalSum}
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
