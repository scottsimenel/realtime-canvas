import { useState } from 'react';
import Icon from '../common/Icon.jsx';

export default function ActiveUsersWidget({
  users,
  currentUser,
  tabs,
  handleRecolorUser,
  isCollapsedDisabled = false,
  maxHeightClass = 'max-h-96',
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const listContent = (
    <div className={`space-y-2 pt-1 ${maxHeightClass ? `${maxHeightClass} overflow-y-auto custom-scrollbar` : ''} animate-in fade-in duration-200`}>
      {users.map((user) => {
        const isMe = user.id === currentUser?.id;
        const isUserActive = isMe || user.x !== 0 || user.y !== 0;
        const userTabId = user.activeTabId || 'tab-default';
        const tab = tabs.find((t) => t.id === userTabId);
        const tabName = tab ? tab.name : 'Board';

        return (
          <div
            key={user.id}
            className="flex items-center justify-between p-3 rounded-xl bg-slate-950/40 border border-slate-900/60 hover:border-slate-800 transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {isMe ? (
                <div
                  className="relative w-6 h-6 rounded-full border border-white/25 cursor-pointer overflow-hidden hover:scale-110 active:scale-95 focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950 transition shrink-0 shadow-sm"
                  style={{ backgroundColor: user.color }}
                  title="Cursor color"
                >
                  <input
                    type="color"
                    aria-label="Change your cursor color"
                    value={user.color || '#3b82f6'}
                    onChange={(e) => handleRecolorUser(e.target.value)}
                    className="absolute inset-0 w-full h-full p-0 border-0 opacity-0 cursor-pointer"
                  />
                </div>
              ) : (
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/15 shrink-0"
                  style={{ backgroundColor: user.color }}
                />
              )}
              <span className="text-sm font-semibold text-slate-200 truncate max-w-[120px]">
                {user.name}
                {isMe && <span className="text-xs font-normal text-slate-400 ml-1">(you)</span>}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-medium truncate max-w-[80px]"
                title={`On ${tabName}`}
              >
                {tabName}
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  isUserActive
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {isUserActive ? 'On board' : 'Online'}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );

  if (isCollapsedDisabled) {
    return listContent;
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setIsCollapsed(!isCollapsed)}
        aria-expanded={!isCollapsed}
        className="w-full flex items-center justify-between pb-1 text-left cursor-pointer select-none rounded-lg"
      >
        <h2 className="text-sm font-bold text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
          <Icon name="users" className="w-3.5 h-3.5" />
          <span>In this room</span>
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-[11px] bg-indigo-500/10 text-indigo-300 font-bold px-2 py-0.5 rounded-full border border-indigo-500/25">
            {users.length}
          </span>
          <span className="text-slate-300">
            <Icon name={isCollapsed ? 'plus' : 'minus'} className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>
      {!isCollapsed && listContent}
    </div>
  );
}
