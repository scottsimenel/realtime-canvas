import { useState, useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import { getContrastingTextColor } from '../../lib/dom.js';

export default function TabButton({ tab, isActive, tabUsers, onSwitch, onDelete, onRename, isDeleteDisabled }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(tab.name);
  const inputRef = useRef(null);
  const tabButtonRef = useRef(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const startEditing = () => {
    setEditName(tab.name);
    setIsEditing(true);
  };

  const restoreTabFocus = () => {
    setTimeout(() => {
      tabButtonRef.current?.focus();
    }, 0);
  };

  const handleSubmit = () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsEditing(false);
    const trimmed = editName.trim();
    if (trimmed && trimmed !== tab.name) {
      onRename(tab.id, trimmed);
    } else {
      setEditName(tab.name);
    }
    setTimeout(() => {
      isSubmittingRef.current = false;
    }, 0);
    restoreTabFocus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      isSubmittingRef.current = true;
      setIsEditing(false);
      setEditName(tab.name);
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 0);
      restoreTabFocus();
    }
  };

  return (
    <div
      className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl transition duration-200 border select-none relative shrink-0 ${
        isActive
          ? 'bg-sky-500/10 border-sky-500/30 text-sky-300 font-bold shadow-md'
          : 'bg-slate-950/20 border-slate-900 text-slate-300 hover:bg-slate-900/40 hover:text-slate-100'
      }`}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          aria-label="Board name"
          maxLength={32}
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          onBlur={handleSubmit}
          onKeyDown={handleKeyDown}
          onClick={(e) => e.stopPropagation()}
          className="bg-slate-950/80 border border-sky-500 rounded px-1.5 py-0.5 text-xs text-sky-300 focus:outline-none w-24 font-semibold"
        />
      ) : (
        <button
          ref={tabButtonRef}
          type="button"
          role="tab"
          aria-selected={isActive}
          tabIndex={isActive ? 0 : -1}
          onClick={() => onSwitch(tab.id)}
          onDoubleClick={startEditing}
          onKeyDown={(e) => {
            if (e.key === 'F2') {
              e.preventDefault();
              startEditing();
            }
          }}
          className="text-xs truncate max-w-[110px] font-semibold px-1 py-0.5 rounded cursor-pointer text-left bg-transparent border-0"
        >
          {tab.name}
        </button>
      )}

      {/* Rename trigger button on active tab */}
      {!isEditing && isActive && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            startEditing();
          }}
          aria-label={`Rename board ${tab.name}`}
          className="w-6 h-6 rounded-md flex items-center justify-center text-slate-300 hover:text-sky-300 hover:bg-sky-500/10 cursor-pointer transition"
          title="Rename board"
        >
          <Icon name="pencil" className="w-3 h-3" />
        </button>
      )}

      {/* Users Avatars indicator */}
      {tabUsers.length > 0 && (
        <div className="flex items-center -space-x-1.5">
          {tabUsers.map((u) => (
            <div
              key={u.id}
              style={{ backgroundColor: u.color, color: getContrastingTextColor(u.color) }}
              className="w-4 h-4 rounded-full border border-slate-900 flex items-center justify-center text-[8px] font-black shadow-sm"
              title={u.name}
            >
              {u.name.substring(0, 1).toUpperCase()}
            </div>
          ))}
        </div>
      )}

      {/* Delete button */}
      {!isDeleteDisabled && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(tab.id);
          }}
          aria-label={`Delete board ${tab.name}`}
          className={`w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition cursor-pointer shrink-0 ${
            isActive
              ? 'opacity-80 hover:opacity-100'
              : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto touch-visible'
          }`}
          title="Delete board"
        >
          <Icon name="x" className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
