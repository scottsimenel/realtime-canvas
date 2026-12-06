import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { PRESET_COLORS, RANDOM_NAMES, generateRandomRoomId } from '../../constants.js';
import { SOCKET_URL, getSocket } from '../../lib/socket.js';
import { sanitizeRoomCodeInput, normalizeRoomCodeForJoin, formatRelativeTime, pickRandomItem, getContrastingTextColor } from '../../lib/dom.js';
import { useNotificationStore } from '../../state/notificationStore.js';
import { EVENTS } from '../../../../shared/protocol.js';
import Icon from '../common/Icon.jsx';

/**
 * Lobby Component.
 * Room discovery portal featuring live room stats, 1-click joining,
 * saved profile defaults, and random room generation.
 */
function fetchRoomsViaSocket(socket, callback, timeoutMs = 8000) {
  let settled = false;
  let timerId = null;

  const finish = (res) => {
    if (settled) return;
    settled = true;
    if (timerId) {
      clearTimeout(timerId);
    }
    socket.off?.(EVENTS.DISCONNECT, onDisconnect);
    callback(res);
  };

  const onDisconnect = () => finish({ success: false, disconnected: true });
  timerId = setTimeout(() => finish({ success: false, timedOut: true }), timeoutMs);
  socket.once?.(EVENTS.DISCONNECT, onDisconnect);
  socket.emit(EVENTS.ROOMS_LIST, (res) => finish(res || { success: false }));

  return () => {
    settled = true;
    if (timerId) {
      clearTimeout(timerId);
    }
    socket.off?.(EVENTS.DISCONNECT, onDisconnect);
  };
}

export default function Lobby({
  connected,
  reconnectFailed = false,
  onReconnect,
  nameInput,
  setNameInput,
  colorInput,
  setColorInput,
  roomIdInput,
  setRoomIdInput,
  handleJoin
}) {
  const { notify } = useNotificationStore();
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [nameError, setNameError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState('all'); // 'all' | 'active' | 'saved'
  const nameInputRef = useRef(null);
  const isMountedRef = useRef(true);
  const isJoiningRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const [inviteRoom] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlRoom = params.get('room') || params.get('roomId');
      if (urlRoom && urlRoom.trim()) {
        return normalizeRoomCodeForJoin(urlRoom);
      }
    } catch {
      // Ignore URL parsing errors
    }
    return null;
  });

  // Manual refresh callback
  const handleManualRefresh = useCallback(async () => {
    setLoadingRooms(true);
    setRoomsError('');
    const socket = getSocket();

    try {
      const res = await fetch(`${SOCKET_URL}/api/rooms`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.rooms)) {
          setRooms(data.rooms);
          setLoadingRooms(false);
          return;
        }
      }
    } catch {
      // Fallback to socket event if REST fails
    }

    if (socket && socket.connected) {
      fetchRoomsViaSocket(socket, (res) => {
        if (!isMountedRef.current) return;
        if (res && res.success && Array.isArray(res.rooms)) {
          setRooms(res.rooms);
        } else {
          setRoomsError("Couldn't load rooms. Check your connection and try again.");
        }
        setLoadingRooms(false);
      });
    } else {
      setRoomsError("Couldn't reach the server. Check your connection and try again.");
      setLoadingRooms(false);
    }
  }, []);

  // Fetch available rooms via REST API and sync via WebSockets
  useEffect(() => {
    const socket = getSocket();
    let isMounted = true;

    let cancelSocketFetch = null;
    const loadRooms = async () => {
      try {
        const res = await fetch(`${SOCKET_URL}/api/rooms`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.rooms) && isMounted) {
            setRooms(data.rooms);
            setRoomsError('');
            setLoadingRooms(false);
            return;
          }
        }
      } catch {
        // Fallback to socket event if REST fails
      }

      if (socket && socket.connected) {
        cancelSocketFetch = fetchRoomsViaSocket(socket, (res) => {
          if (isMounted) {
            if (res && res.success && Array.isArray(res.rooms)) {
              setRooms(res.rooms);
              setRoomsError('');
            } else {
              setRoomsError("Couldn't load rooms. Check your connection and try again.");
            }
            setLoadingRooms(false);
          }
        });
      } else if (isMounted) {
        setRoomsError("Couldn't reach the server. Check your connection and try again.");
        setLoadingRooms(false);
      }
    };

    loadRooms();

    const handleRoomsUpdated = (updatedRooms) => {
      if (Array.isArray(updatedRooms) && isMounted) {
        setRooms(updatedRooms);
        setRoomsError('');
        setLoadingRooms(false);
      }
    };

    socket.on(EVENTS.ROOMS_UPDATED, handleRoomsUpdated);
    socket.on(EVENTS.CONNECT, loadRooms);

    return () => {
      isMounted = false;
      cancelSocketFetch?.();
      socket.off(EVENTS.ROOMS_UPDATED, handleRoomsUpdated);
      socket.off(EVENTS.CONNECT, loadRooms);
    };
  }, []);

  // Filtered rooms based on search query and active filter tabs
  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesId = room.id.toLowerCase().includes(q);
        const matchesName = room.name && room.name.toLowerCase().includes(q);
        if (!matchesId && !matchesName) return false;
      }

      if (roomFilter === 'active') {
        return room.activeUsers > 0;
      }
      if (roomFilter === 'saved') {
        return room.hasSave;
      }

      return true;
    });
  }, [rooms, searchQuery, roomFilter]);

  const normalizedRoomInput = normalizeRoomCodeForJoin(roomIdInput);
  const existingRoomMatch = useMemo(() => {
    return rooms.some((r) => r.id === normalizedRoomInput);
  }, [rooms, normalizedRoomInput]);

  // Random generators
  const handleRandomizeName = () => {
    const random = pickRandomItem(RANDOM_NAMES);
    if (random) {
      setNameInput(random);
      setNameError('');
    }
  };

  const handleGenerateRoomId = () => {
    const newRoom = generateRandomRoomId();
    setRoomIdInput(newRoom);
  };

  const attemptJoin = async (e, targetId) => {
    if (e?.preventDefault) e.preventDefault();
    if (isJoining || isJoiningRef.current || !connected) return;
    if (!nameInput.trim()) {
      setNameError('Enter a name before joining a room.');
      notify({ type: 'warning', message: 'Enter your name before joining a room.' });
      nameInputRef.current?.focus();
      return;
    }
    setNameError('');
    isJoiningRef.current = true;
    setIsJoining(true);
    try {
      await handleJoin(e, targetId);
    } finally {
      isJoiningRef.current = false;
      if (isMountedRef.current) {
        setIsJoining(false);
      }
    }
  };

  const handle1ClickJoin = (targetId) => {
    if (isJoining || isJoiningRef.current || !connected) return;
    setRoomIdInput(targetId);
    attemptJoin(null, targetId);
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || roomFilter !== 'all';

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 bg-[#070b13] relative overflow-y-auto overflow-x-hidden min-h-full">
      {/* Dynamic Background Glows */}
      <div className="absolute top-1/4 left-1/4 w-[450px] h-[450px] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[450px] h-[450px] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-5xl backdrop-blur-2xl bg-slate-900/50 border border-slate-800/80 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 my-auto">
        {/* Header Title & Status */}
        <div className="flex flex-col sm:flex-row items-center justify-between pb-6 mb-6 border-b border-slate-800/80 gap-4">
          <div className="text-center sm:text-left">
            <div className="flex items-center gap-3 justify-center sm:justify-start">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/25">
                AG
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
                Antigravity Canvas
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Draw, add shapes or images, and roll dice together in real time.
            </p>
          </div>

          {/* Connection Badge */}
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/80 border border-slate-800 text-xs">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
              }`}
            />
            <span className="font-semibold text-slate-200">
              {connected ? 'Connected' : reconnectFailed ? 'Disconnected' : 'Connecting…'}
            </span>
            {!connected && onReconnect && (
              <button
                type="button"
                onClick={onReconnect}
                className="ml-1 px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-sky-300 transition cursor-pointer focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {reconnectFailed ? 'Reconnect' : 'Retry'}
              </button>
            )}
          </div>
        </div>

        {/* Invite Banner if joining from link */}
        {inviteRoom && (
          <div className="mb-6 p-3.5 rounded-2xl bg-indigo-950/40 border border-indigo-700/50 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2 text-indigo-200 min-w-0 flex-1">
              <Icon name="mail" className="w-4 h-4 text-indigo-300 shrink-0" />
              <span className="min-w-0">
                You&apos;re invited to join <span className="font-mono font-bold text-indigo-300 break-all">{inviteRoom}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => handle1ClickJoin(inviteRoom)}
              disabled={!connected || isJoining}
              className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-semibold transition active:scale-95 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Join room
            </button>
          </div>
        )}

        {/* Main Dual-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          {/* Left Column: User Profile & Room Entry */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <form onSubmit={(e) => attemptJoin(e)} className="space-y-6">
              {/* Profile Card */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-4">
                <h2 className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                  Your profile
                </h2>

                {/* Display Name */}
                <div>
                  <label htmlFor="lobby-name-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Name
                  </label>
                  <div className="relative flex items-center">
                    <input
                      ref={nameInputRef}
                      id="lobby-name-input"
                      type="text"
                      required
                      maxLength={20}
                      value={nameInput}
                      onChange={(e) => {
                        setNameInput(e.target.value);
                        if (nameError) setNameError('');
                      }}
                      className={`w-full pr-10 pl-3.5 py-2.5 bg-slate-900 border rounded-xl text-slate-100 placeholder-slate-400 focus-visible:ring-2 transition text-sm ${
                        nameError
                          ? 'border-rose-500 focus:border-rose-400 focus-visible:ring-rose-400'
                          : 'border-slate-800 focus:border-sky-500 focus-visible:ring-sky-400'
                      }`}
                      placeholder="Your name"
                    />
                    <button
                      type="button"
                      onClick={handleRandomizeName}
                      title="Random name"
                      aria-label="Generate random name"
                      className="absolute right-2 text-slate-300 hover:text-white transition p-1.5 cursor-pointer rounded-lg"
                    >
                      <Icon name="dices" className="w-4 h-4" />
                    </button>
                  </div>
                  {nameError && (
                    <p className="text-[11px] text-rose-400 mt-1" role="alert">
                      {nameError}
                    </p>
                  )}
                </div>

                {/* Cursor Color */}
                <div>
                  <label htmlFor="lobby-color-picker" className="block text-xs font-semibold text-slate-300 mb-2">
                    Cursor color
                  </label>
                  <div className="flex flex-wrap gap-2 mb-2.5">
                    {PRESET_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setColorInput(color)}
                        aria-label={`Select cursor color ${color}`}
                        aria-pressed={colorInput === color}
                        style={{ backgroundColor: color }}
                        className={`w-7 h-7 rounded-full transition-transform duration-150 cursor-pointer ${
                          colorInput === color
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950 scale-110'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="lobby-color-picker"
                      type="color"
                      aria-label="Custom cursor color"
                      value={colorInput}
                      onChange={(e) => setColorInput(e.target.value)}
                      className="w-8 h-7 bg-transparent border-0 cursor-pointer rounded"
                    />
                    <span className="text-xs text-slate-300 font-mono">{colorInput}</span>
                  </div>
                </div>
              </div>

              {/* Target Room Card */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                    Join or create a room
                  </h2>
                  <button
                    type="button"
                    onClick={handleGenerateRoomId}
                    aria-label="Generate random room code"
                    className="min-h-[26px] text-xs text-blue-400 hover:text-blue-300 font-medium flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md"
                  >
                    <Icon name="dices" className="w-3.5 h-3.5" />
                    <span>Random</span>
                  </button>
                </div>

                <div>
                  <label htmlFor="lobby-room-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Room code
                  </label>
                  <input
                    id="lobby-room-input"
                    type="text"
                    required
                    maxLength={32}
                    value={roomIdInput}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => setRoomIdInput(sanitizeRoomCodeInput(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-400 focus:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-400 transition font-mono text-sm"
                    placeholder="e.g., tavern-hall or dungeon-42"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Letters, numbers, and hyphens. Each room keeps its own boards, images, and saves.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={!connected || isJoining}
                  className={`w-full py-3 px-4 rounded-xl font-semibold text-white shadow-lg transition-all duration-300 cursor-pointer ${
                    connected && !isJoining
                      ? 'bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-700 hover:from-blue-600 hover:via-indigo-600 hover:to-purple-600 shadow-blue-500/10 hover:shadow-blue-500/25 active:scale-[0.98]'
                      : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {!connected
                    ? (reconnectFailed ? 'Disconnected' : 'Connecting…')
                    : isJoining
                    ? 'Joining…'
                    : existingRoomMatch
                    ? 'Join room'
                    : 'Create & enter room'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Rooms Browser */}
          <div className="lg:col-span-7 flex flex-col p-5 rounded-2xl bg-slate-950/60 border border-slate-800/80 min-h-[460px]">
            {/* Browser Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b border-slate-800/80 gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-100 uppercase tracking-wider">
                    Rooms
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-blue-500/10 text-blue-300 border border-blue-500/20">
                    {filteredRooms.length}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Join an active room or reopen a saved one
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  type="text"
                  aria-label="Search rooms"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search rooms…"
                  className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-blue-500/60 w-full sm:w-40"
                />
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  title="Refresh rooms"
                  aria-label="Refresh rooms"
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
                >
                  <Icon name="refresh" className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 py-3 border-b border-slate-800/40 text-xs">
              <button
                type="button"
                onClick={() => setRoomFilter('all')}
                aria-pressed={roomFilter === 'all'}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer font-medium ${
                  roomFilter === 'all'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setRoomFilter('active')}
                aria-pressed={roomFilter === 'active'}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer font-medium flex items-center gap-1.5 ${
                  roomFilter === 'active'
                    ? 'bg-emerald-400 text-slate-950 font-bold'
                    : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${roomFilter === 'active' ? 'bg-slate-950' : 'bg-emerald-400'}`} />
                <span>Online</span>
              </button>
              <button
                type="button"
                onClick={() => setRoomFilter('saved')}
                aria-pressed={roomFilter === 'saved'}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer font-medium flex items-center gap-1.5 ${
                  roomFilter === 'saved'
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Icon name="save" className="w-3.5 h-3.5" />
                <span>Saved</span>
              </button>
            </div>

            {/* Room Cards List */}
            <div className="flex-1 overflow-y-auto max-h-[540px] lg:max-h-[620px] pt-3 pr-1 space-y-2.5 custom-scrollbar">
              {loadingRooms ? (
                <div className="flex flex-col items-center justify-center h-48 text-slate-300 text-xs">
                  <Icon name="loader" className="w-6 h-6 animate-spin text-blue-500 mb-2" />
                  <span>Loading rooms…</span>
                </div>
              ) : roomsError ? (
                <div className="flex flex-col items-center justify-center h-48 text-slate-300 text-xs text-center p-4 gap-3">
                  <Icon name="alert-triangle" className="w-8 h-8 text-amber-400" />
                  <p className="font-semibold text-slate-200">{roomsError}</p>
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold transition cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : filteredRooms.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-slate-300 text-xs text-center p-4">
                  <Icon name="search" className="w-8 h-8 text-slate-400 mb-2" />
                  <p className="font-semibold text-slate-200">
                    {hasActiveFilters ? 'No matching rooms' : 'No rooms yet'}
                  </p>
                  <p className="text-[11px] mt-1 text-slate-400 max-w-xs">
                    {hasActiveFilters
                      ? 'Try another search or filter, or create a new room with any room code.'
                      : 'Create a new room using any room code.'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setRoomFilter('all');
                      }}
                      className="mt-3 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold transition cursor-pointer"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                filteredRooms.map((room) => {
                  const isSelected = normalizedRoomInput === room.id;
                  const isOnline = room.activeUsers > 0;
                  const boardCount = room.tabCount || 1;
                  const itemCount = room.elementsCount || 0;

                  return (
                    <div
                      key={room.id}
                      className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-blue-950/30 border-blue-500/70 shadow-lg shadow-blue-500/10'
                          : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800/80 hover:border-slate-700'
                      }`}
                    >
                      {/* Selectable Room Details Button (keyboard & pointer) */}
                      <button
                        type="button"
                        onClick={() => setRoomIdInput(room.id)}
                        onDoubleClick={() => handle1ClickJoin(room.id)}
                        aria-pressed={isSelected}
                        className="flex-1 min-w-0 w-full text-left bg-transparent border-0 p-0 cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-sky-400"
                      >
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                          <span className="font-bold text-sm text-slate-100 truncate">
                            {room.name || room.id}
                          </span>
                          <span className="text-[10px] font-mono text-slate-300 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 max-w-full truncate">
                            #{room.id}
                          </span>
                        </span>

                        {/* Room stats & badges */}
                        <span className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-slate-300">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 ${
                              isOnline
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'
                              }`}
                            />
                            <span>{room.activeUsers} online</span>
                          </span>

                          {room.hasSave && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20 flex items-center gap-1">
                              <Icon name="save" className="w-3 h-3 text-purple-300" />
                              <span>Saved</span>
                            </span>
                          )}

                          <span className="text-slate-300">
                            {boardCount} {boardCount === 1 ? 'board' : 'boards'} • {itemCount} {itemCount === 1 ? 'item' : 'items'}
                          </span>

                          <span className="text-slate-400 text-[10px]">
                            • {formatRelativeTime(room.lastActive)}
                          </span>
                        </span>

                        {/* Active users avatar preview */}
                        {room.users && room.users.length > 0 && (
                          <span className="flex items-center gap-1 mt-2">
                            <span className="flex items-center -space-x-1.5 overflow-hidden">
                              {room.users.slice(0, 5).map((u) => (
                                <span
                                  key={u.id}
                                  title={u.name}
                                  style={{ backgroundColor: u.color, color: getContrastingTextColor(u.color) }}
                                  className="w-4 h-4 rounded-full border border-slate-900 flex items-center justify-center text-[8px] font-bold shadow-sm"
                                >
                                  {u.name ? u.name.charAt(0).toUpperCase() : '?'}
                                </span>
                              ))}
                            </span>
                            {room.users.length > 5 && (
                              <span className="text-[10px] text-slate-400 ml-1">
                                +{room.users.length - 5}
                              </span>
                            )}
                          </span>
                        )}
                      </button>

                      {/* Join Action Button */}
                      <button
                        type="button"
                        onClick={() => handle1ClickJoin(room.id)}
                        disabled={!connected || isJoining}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-blue-700 hover:bg-blue-600 text-white shadow-md shadow-blue-500/20'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white'
                        }`}
                      >
                        Join
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
