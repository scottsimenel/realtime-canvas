import { EVENTS } from '../../../shared/protocol.js';
import { useEffect, useRef, useCallback } from 'react';
import Canvas from '../components/canvas/Canvas.jsx';
import DiceEffects from '../components/dice/DiceEffects.jsx';
import Header from '../components/header/Header.jsx';
import LeftSidebar from '../components/sidebar/LeftSidebar.jsx';
import RightSidebar from '../components/sidebar/RightSidebar.jsx';
import DiceRollerWidget from '../components/sidebar/DiceRollerWidget.jsx';
import SavesModal from '../components/saves/SavesModal.jsx';
import CanvasDock from '../components/canvas/CanvasDock.jsx';
import CanvasTabsBar from '../components/canvas/CanvasTabsBar.jsx';
import ActiveRollsIndicator from '../components/dice/ActiveRollsIndicator.jsx';
import ShortcutsModal from '../components/common/ShortcutsModal.jsx';
import Icon from '../components/common/Icon.jsx';
import { getSocket } from '../lib/socket.js';
import { getFullUrl } from '../lib/url.js';
import { saveProfile } from '../lib/dom.js';
import { useUploadStore } from '../state/uploadStore.js';
import { useNotificationStore } from '../state/notificationStore.js';
import { useElementActions } from './hooks/useElementActions.js';
import { useSelectionActions } from './hooks/useSelectionActions.js';
import { useSocketConnection } from './hooks/useSocketConnection.js';
import { useUserEvents } from './hooks/useUserEvents.js';
import { useElementEvents } from './hooks/useElementEvents.js';
import { useTabEvents } from './hooks/useTabEvents.js';
import { useDiceEvents } from './hooks/useDiceEvents.js';
import { useSaveEvents } from './hooks/useSaveEvents.js';
import { useUiStore } from '../state/uiStore.js';
import { useDiceStore } from '../state/diceStore.js';
import { useSelectionStore } from '../state/selectionStore.js';
import { useHistoryStore } from '../state/historyStore.js';
import { useCanvasStore } from '../state/canvasStore.js';
import { useTabs } from './hooks/useTabs.js';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';
import { useZenModeShortcut } from './hooks/useZenModeShortcut.js';

/**
 * AppContent Component.
 * Contains the main collaborative rendering context, socket listeners, and panels.
 */
export default function AppContent({
  connected,
  reconnectFailed = false,
  onReconnect,
  setConnected,
  joined,
  socketRef,
  currentUser,
  setCurrentUser,
  users,
  setUsers,
  roomIdInput,
  handleLeaveRoom
}) {
  const {
    showHeader,
    showLeftSidebar, setShowLeftSidebar,
    showRightSidebar, setShowRightSidebar,
    leftPanelTab, setLeftPanelTab,
    showDiceRoller, setShowDiceRoller,
    leftPanelCollapsed, setLeftPanelCollapsed,
    rightPanelCollapsed, setRightPanelCollapsed,
    handleCanvasInteraction,
    showSavesModal, setShowSavesModal,
    activeVirtualDimensions, setActiveVirtualDimensions,
    activeTool,
    penColor,
    penSize,
    eraserSize,
    showCursorNames, setShowCursorNames,
    isTabletopMode, handleToggleTabletopMode,
    locateElementTrigger, setLocateElementTrigger,
    showShortcutsModal, setShowShortcutsModal
  } = useUiStore();
  const { notify } = useNotificationStore();

  const {
    selectedElementIds,
    setSelectedElementIds,
    inputWidth, setInputWidth,
    inputHeight, setInputHeight,
    inputRotation, setInputRotation,
    isInspectorFocused, setIsInspectorFocused
  } = useSelectionStore();

  const {
    tabs,
    setTabs,
    activeTabId,
    elements,
    locks,
    setLocks,
    roomSettings,
    setElements
  } = useCanvasStore();

  const {
    saves,
    isLoadingSaves,
    savesError,
    isSaving,
    pendingSaveId,
    pendingSaveAction,
    fetchSaves,
    handleCreateSave,
    handleOverwriteSave,
    handleLoadSave,
    handleDeleteSave
  } = useSaveEvents({ setUsers });

  useSocketConnection({
    joined,
    currentUser,
    roomIdInput,
    setConnected,
    setUsers,
    setCurrentUser
  });

  useUserEvents({ setUsers, setCurrentUser });
  useElementEvents();
  useTabEvents({ setUsers });
  useDiceEvents();
  const {
    hiddenAssetUrls,
    setHiddenAssetUrls,
    showHiddenMode,
    setShowHiddenMode,
    isUploading,
    uploadError,
    toggleHideAsset,
    handleImageUpload,
    allImageAssets,
    visibleAssets,
    hiddenAssets,
    draggedElementId,
    dragOverElementId,
    setCurrentRoomId
  } = useUploadStore();

  useEffect(() => {
    if (roomIdInput && setCurrentRoomId) {
      setCurrentRoomId(roomIdInput);
    }
  }, [roomIdInput, setCurrentRoomId]);

  const {
    handleSpawnShape,
    handleSpawnImage,
    adjustElementLayer,
    adjustSelectedElementsLayer,
    adjustElementsToFront,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDragEnd,
    handleDrop
  } = useElementActions();

  const {
    handleStartInspectorTransform,
    handleEndInspectorTransform,
    handleInspectorChange,
    handleToggleSelectionLock,
    handleDeleteSelected,
    handleClearDrawings
  } = useSelectionActions(currentUser);

  const {
    history,
    redoStack,
    pushHistoryAction,
    handleUndo,
    handleRedo
  } = useHistoryStore();

  // Register keyboard shortcuts & Zen Mode hooks (active only inside workspace)
  useKeyboardShortcuts();
  useZenModeShortcut();

  // Clear selection when active tab changes and sync local user tab indicator
  useEffect(() => {
    setSelectedElementIds([]);
    if (currentUser?.id && activeTabId) {
      setUsers((prev) => {
        const needsUpdate = prev.some(
          (u) => u.id === currentUser.id && (u.activeTabId || 'tab-default') !== activeTabId
        );
        if (!needsUpdate) return prev;
        return prev.map((u) => (u.id === currentUser.id ? { ...u, activeTabId } : u));
      });
    }
  }, [activeTabId, currentUser?.id, setSelectedElementIds, setUsers]);

  const {
    mixedDice, setMixedDice,
    d20Count, setD20Count,
    d20Mode, setD20Mode,
    modifier, setModifier,
    activeRolls, setActiveRolls,
    rollHistory, setRollHistory,
    enable3dDice, setEnable3dDice,
    hoveredRoll, setHoveredRoll,
    shakeClass,
    diceSizeMultiplier, setDiceSizeMultiplier,
    handleCriticalRoll, handleRollDice: storeRollDice,
    handleReroll: storeReroll
  } = useDiceStore();



  const {
    handleSwitchTab,
    handleCreateTab,
    handleDeleteTab,
    handleRenameTab
  } = useTabs(setUsers);

  const roomSettingsSeqRef = useRef({});
  const roomSettingsAckSeqRef = useRef({});
  const roomSettingsInFlightRef = useRef({});
  const roomSettingsConfirmedRef = useRef({});

  const handleUpdateRoomSettings = useCallback((updates) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return false;
    }

    const targetTabId = activeTabId;
    const previousSettings = roomSettings;
    if ((roomSettingsInFlightRef.current[targetTabId] || 0) === 0) {
      roomSettingsConfirmedRef.current[targetTabId] = previousSettings;
    }
    const reqSeq = (roomSettingsSeqRef.current[targetTabId] || 0) + 1;
    roomSettingsSeqRef.current[targetTabId] = reqSeq;
    roomSettingsInFlightRef.current[targetTabId] = (roomSettingsInFlightRef.current[targetTabId] || 0) + 1;

    setTabs((prev) =>
      prev.map((t) =>
        t.id === targetTabId
          ? { ...t, roomSettings: { ...t.roomSettings, ...updates } }
          : t
      )
    );

    let settled = false;
    let timerId = null;

    const finish = (res, disconnected = false) => {
      if (settled) return;
      settled = true;
      if (timerId) {
        clearTimeout(timerId);
      }
      socket.off?.(EVENTS.DISCONNECT, onDisconnect);

      const remaining = (roomSettingsInFlightRef.current[targetTabId] || 1) - 1;
      roomSettingsInFlightRef.current[targetTabId] = remaining > 0 ? remaining : 0;

      if (res && res.success && res.roomSettings) {
        if (reqSeq >= (roomSettingsAckSeqRef.current[targetTabId] || 0)) {
          roomSettingsAckSeqRef.current[targetTabId] = reqSeq;
          roomSettingsConfirmedRef.current[targetTabId] = res.roomSettings;
        }
        if (roomSettingsSeqRef.current[targetTabId] === reqSeq) {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === targetTabId
                ? { ...t, roomSettings: res.roomSettings }
                : t
            )
          );
        }
      } else if (roomSettingsSeqRef.current[targetTabId] === reqSeq) {
        const fallbackSettings = roomSettingsConfirmedRef.current[targetTabId] || previousSettings;
        setTabs((prev) =>
          prev.map((t) =>
            t.id === targetTabId
              ? { ...t, roomSettings: fallbackSettings }
              : t
          )
        );
        notify(
          disconnected
            ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
            : { type: 'error', message: "Couldn't update board settings." }
        );
      }
    };

    const onDisconnect = () => finish(null, true);
    timerId = setTimeout(() => finish(null, false), 10000);
    socket.once?.(EVENTS.DISCONNECT, onDisconnect);
    socket.emit(EVENTS.ROOM_SETTINGS_UPDATE, { updates, tabId: targetTabId }, (res) => finish(res, false));
    return true;
  }, [activeTabId, roomSettings, setTabs, socketRef, notify]);

  const nameRef = useRef('');
  const colorRef = useRef('');
  const confirmedNameRef = useRef('');
  const confirmedColorRef = useRef('');
  const nameSeqRef = useRef(0);
  const nameAckSeqRef = useRef(0);
  const nameInFlightRef = useRef(0);
  const colorSeqRef = useRef(0);
  const colorAckSeqRef = useRef(0);
  const colorInFlightRef = useRef(0);
  const roomIdRef = useRef('');
  const joinedRef = useRef(false);

  // Sync refs with latest state from props
  useEffect(() => {
    nameRef.current = currentUser?.name || '';
    colorRef.current = currentUser?.color || '';
    if (nameInFlightRef.current === 0) {
      confirmedNameRef.current = currentUser?.name || '';
    }
    if (colorInFlightRef.current === 0) {
      confirmedColorRef.current = currentUser?.color || '';
    }
    roomIdRef.current = roomIdInput;
    joinedRef.current = joined;
  }, [currentUser, roomIdInput, joined]);

  const handleRenameUser = useCallback((newName) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return false;
    }
    const trimmed = newName.trim();
    if (!trimmed) return;

    const currentName = nameRef.current || currentUser?.name || '';
    if (trimmed === currentName) return;

    if (nameInFlightRef.current === 0) {
      confirmedNameRef.current = currentName;
    }
    const reqSeq = ++nameSeqRef.current;
    nameInFlightRef.current += 1;

    // Optimistically update local user/roll state immediately
    setCurrentUser((prev) => (prev ? { ...prev, name: trimmed } : null));
    setUsers((prev) =>
      prev.map((u) => (u.id === socket.id ? { ...u, name: trimmed } : u))
    );
    setRollHistory((prev) =>
      prev.map((r) => (r.userId === socket.id ? { ...r, userName: trimmed } : r))
    );
    setActiveRolls((prev) =>
      prev.map((r) => (r.userId === socket.id ? { ...r, userName: trimmed } : r))
    );
    nameRef.current = trimmed;

    let settled = false;
    let timerId = null;

    const finish = (res, disconnected = false) => {
      if (settled) return;
      settled = true;
      if (timerId) {
        clearTimeout(timerId);
      }
      socket.off?.(EVENTS.DISCONNECT, onDisconnect);
      nameInFlightRef.current = Math.max(0, nameInFlightRef.current - 1);

      if (res && res.success) {
        if (reqSeq >= nameAckSeqRef.current) {
          nameAckSeqRef.current = reqSeq;
          confirmedNameRef.current = trimmed;
        }
        if (nameSeqRef.current === reqSeq) {
          saveProfile(trimmed, colorRef.current);
        }
      } else if (nameSeqRef.current === reqSeq) {
        const fallbackName = confirmedNameRef.current || '';
        setCurrentUser((prev) => (prev ? { ...prev, name: fallbackName } : null));
        setUsers((prev) =>
          prev.map((u) => (u.id === socket.id ? { ...u, name: fallbackName } : u))
        );
        setRollHistory((prev) =>
          prev.map((r) => (r.userId === socket.id ? { ...r, userName: fallbackName } : r))
        );
        setActiveRolls((prev) =>
          prev.map((r) => (r.userId === socket.id ? { ...r, userName: fallbackName } : r))
        );
        nameRef.current = fallbackName;
        notify(
          disconnected
            ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
            : { type: 'error', message: "Couldn't update your name. Please try again." }
        );
      }
    };

    const onDisconnect = () => finish(null, true);
    timerId = setTimeout(() => finish(null, false), 10000);
    socket.once?.(EVENTS.DISCONNECT, onDisconnect);
    socket.emit(EVENTS.USER_RENAME, { name: trimmed }, (res) => finish(res, false));
  }, [currentUser, setCurrentUser, setUsers, setRollHistory, setActiveRolls, socketRef, notify]);

  const handleRecolorUser = useCallback((newColor) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return false;
    }
    if (!newColor) return;

    const currentColor = colorRef.current || currentUser?.color;
    if (newColor === currentColor) return;

    if (colorInFlightRef.current === 0) {
      confirmedColorRef.current = currentColor;
    }
    const reqSeq = ++colorSeqRef.current;
    colorInFlightRef.current += 1;

    // Optimistically update local states immediately
    setCurrentUser((prev) => (prev ? { ...prev, color: newColor } : null));
    setUsers((prev) =>
      prev.map((u) => (u.id === socket.id ? { ...u, color: newColor } : u))
    );
    setRollHistory((prev) =>
      prev.map((r) => (r.userId === socket.id ? { ...r, userColor: newColor } : r))
    );
    setActiveRolls((prev) =>
      prev.map((r) => (r.userId === socket.id ? { ...r, userColor: newColor } : r))
    );
    colorRef.current = newColor;

    let settled = false;
    let timerId = null;

    const finish = (res, disconnected = false) => {
      if (settled) return;
      settled = true;
      if (timerId) {
        clearTimeout(timerId);
      }
      socket.off?.(EVENTS.DISCONNECT, onDisconnect);
      colorInFlightRef.current = Math.max(0, colorInFlightRef.current - 1);

      if (res && res.success) {
        if (reqSeq >= colorAckSeqRef.current) {
          colorAckSeqRef.current = reqSeq;
          confirmedColorRef.current = newColor;
        }
        if (colorSeqRef.current === reqSeq) {
          saveProfile(nameRef.current, newColor);
        }
      } else if (colorSeqRef.current === reqSeq) {
        const fallbackColor = confirmedColorRef.current || currentColor;
        setCurrentUser((prev) => (prev ? { ...prev, color: fallbackColor } : null));
        setUsers((prev) =>
          prev.map((u) => (u.id === socket.id ? { ...u, color: fallbackColor } : u))
        );
        setRollHistory((prev) =>
          prev.map((r) => (r.userId === socket.id ? { ...r, userColor: fallbackColor } : r))
        );
        setActiveRolls((prev) =>
          prev.map((r) => (r.userId === socket.id ? { ...r, userColor: fallbackColor } : r))
        );
        colorRef.current = fallbackColor;
        notify(
          disconnected
            ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
            : { type: 'error', message: "Couldn't update your color." }
        );
      }
    };

    const onDisconnect = () => finish(null, true);
    timerId = setTimeout(() => finish(null, false), 10000);
    socket.once?.(EVENTS.DISCONNECT, onDisconnect);
    socket.emit(EVENTS.USER_RECOLOR, { color: newColor }, (res) => finish(res, false));
  }, [currentUser, setCurrentUser, setUsers, setActiveRolls, setRollHistory, socketRef, notify]);


  const handleRollDice = useCallback((modifierOverride) => {
    storeRollDice(currentUser?.color, modifierOverride);
  }, [storeRollDice, currentUser]);

  const handleReroll = useCallback((roll) => {
    storeReroll(roll, currentUser?.color);
  }, [storeReroll, currentUser]);

  // Connect socket and register general listeners
  useEffect(() => {
    const s = getSocket();
    socketRef.current = s;
  }, [socketRef]);

  return (
    <div className={`flex-1 flex flex-col bg-[#070b13] overflow-hidden text-slate-100 h-full min-h-[100dvh] ${shakeClass}`}>
      {/* Non-blocking Offline Banner (visible even in Zen mode) */}
      {!connected && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 w-max max-w-[calc(100vw-1.5rem)] z-[60] px-4 py-2 rounded-full bg-amber-950/95 border border-amber-500/50 text-amber-200 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 pointer-events-none"
        >
          <Icon name="alert-triangle" className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {reconnectFailed
              ? "Connection lost — couldn't reconnect. Editing is paused."
              : 'Connection lost — reconnecting… Editing is paused.'}
          </span>
          {onReconnect && (
            <button
              type="button"
              onClick={onReconnect}
              className="pointer-events-auto ml-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 text-[11px] font-bold transition cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {reconnectFailed ? 'Reconnect' : 'Retry'}
            </button>
          )}
        </div>
      )}

      {/* Header */}
      <Header
        showHeader={showHeader}
        roomIdInput={roomIdInput}
        connected={connected}
        reconnectFailed={reconnectFailed}
        users={users}
        currentUser={currentUser}
        tabs={tabs}
        handleRecolorUser={handleRecolorUser}
        handleRenameUser={handleRenameUser}
        handleUndo={handleUndo}
        undoDisabled={!connected || history.length === 0}
        handleRedo={handleRedo}
        redoDisabled={!connected || redoStack.length === 0}
        onOpenSaves={() => {
          fetchSaves();
          setShowSavesModal(true);
        }}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onLeaveRoom={handleLeaveRoom}
      />

      {/* Main Workspace Panels */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Library Sidebar */}
        <LeftSidebar
          showLeftSidebar={showLeftSidebar}
          setShowLeftSidebar={setShowLeftSidebar}
          leftPanelCollapsed={leftPanelCollapsed}
          setLeftPanelCollapsed={setLeftPanelCollapsed}
          leftPanelTab={leftPanelTab}
          setLeftPanelTab={setLeftPanelTab}
          visibleAssets={visibleAssets}
          hiddenAssets={hiddenAssets}
          showHiddenMode={showHiddenMode}
          setShowHiddenMode={setShowHiddenMode}
          roomSettings={roomSettings}
          allImageAssets={allImageAssets}
          activeVirtualDimensions={activeVirtualDimensions}
          showCursorNames={showCursorNames}
          setShowCursorNames={setShowCursorNames}
          users={users}
          currentUser={currentUser}
          tabs={tabs}
          isUploading={isUploading}
          uploadError={uploadError}
          handleSpawnShape={handleSpawnShape}
          handleSpawnImage={handleSpawnImage}
          handleUpdateRoomSettings={handleUpdateRoomSettings}
          handleImageUpload={handleImageUpload}
          toggleHideAsset={toggleHideAsset}
          hiddenAssetUrls={hiddenAssetUrls}
          setHiddenAssetUrls={setHiddenAssetUrls}
          handleRecolorUser={handleRecolorUser}
          getFullUrl={getFullUrl}
        />

        {/* Center Canvas Area */}
        <main className="flex-1 p-2 sm:p-5 flex flex-col overflow-hidden relative">
          {/* Collaborative Canvas Tabs Bar */}
          <CanvasTabsBar
            users={users}
            handleSwitchTab={handleSwitchTab}
            handleDeleteTab={handleDeleteTab}
            handleRenameTab={handleRenameTab}
            handleCreateTab={handleCreateTab}
          />

          <div className="flex-1 min-h-0 relative">
            {/* Unified Floating Bottom-Center Dock */}
            <CanvasDock
              handleDeleteSelected={handleDeleteSelected}
              handleClearDrawings={handleClearDrawings}
            />

            <Canvas
              socketRef={socketRef}
              elements={elements}
              setElements={setElements}
              locks={locks}
              setLocks={setLocks}
              users={users}
              currentUser={currentUser}
              selectedElementIds={selectedElementIds}
              setSelectedElementIds={setSelectedElementIds}
              activeTool={activeTool}
              penColor={penColor}
              penSize={penSize}
              eraserSize={eraserSize}
              roomSettings={roomSettings}
              tabId={activeTabId}
              onVirtualDimensionsChange={setActiveVirtualDimensions}
              showCursorNames={showCursorNames}
              onCanvasInteraction={handleCanvasInteraction}
              pushHistoryAction={pushHistoryAction}
              locateElementTrigger={locateElementTrigger}
              setLocateElementTrigger={setLocateElementTrigger}
              handleSpawnImage={handleSpawnImage}
              adjustElementsToFront={adjustElementsToFront}
              isTabletopMode={isTabletopMode}
              onToggleTabletopMode={handleToggleTabletopMode}
              roomId={roomIdInput}
            />
          </div>
        </main>

        {/* Right Sidebar Inspector Floating Panel */}
        <RightSidebar
          showRightSidebar={showRightSidebar}
          setShowRightSidebar={setShowRightSidebar}
          rightPanelCollapsed={rightPanelCollapsed}
          setRightPanelCollapsed={setRightPanelCollapsed}
          users={users}
          currentUser={currentUser}
          elements={elements}
          setElements={setElements}
          locks={locks}
          selectedElementIds={selectedElementIds}
          setSelectedElementIds={setSelectedElementIds}
          activeTabId={activeTabId}
          tabs={tabs}
          socketRef={socketRef}
          inputWidth={inputWidth}
          setInputWidth={setInputWidth}
          inputHeight={inputHeight}
          setInputHeight={setInputHeight}
          inputRotation={inputRotation}
          setInputRotation={setInputRotation}
          isInspectorFocused={isInspectorFocused}
          setIsInspectorFocused={setIsInspectorFocused}
          handleStartInspectorTransform={handleStartInspectorTransform}
          handleEndInspectorTransform={handleEndInspectorTransform}
          handleInspectorChange={handleInspectorChange}
          adjustSelectedElementsLayer={adjustSelectedElementsLayer}
          handleDeleteSelected={handleDeleteSelected}
          adjustElementLayer={adjustElementLayer}
          handleToggleSelectionLock={handleToggleSelectionLock}
          handleDragStart={handleDragStart}
          handleDragOver={handleDragOver}
          handleDragLeave={handleDragLeave}
          handleDragEnd={handleDragEnd}
          handleDrop={handleDrop}
          draggedElementId={draggedElementId}
          dragOverElementId={dragOverElementId}
          pushHistoryAction={pushHistoryAction}
          setLocateElementTrigger={setLocateElementTrigger}
        />
      </div>

      {/* Floating Dice Roller Card Popover */}
      <DiceRollerWidget
        showDiceRoller={showDiceRoller}
        setShowDiceRoller={setShowDiceRoller}
        enable3dDice={enable3dDice}
        setEnable3dDice={setEnable3dDice}
        diceSizeMultiplier={diceSizeMultiplier}
        setDiceSizeMultiplier={setDiceSizeMultiplier}
        d20Count={d20Count}
        setD20Count={setD20Count}
        d20Mode={d20Mode}
        setD20Mode={setD20Mode}
        modifier={modifier}
        setModifier={setModifier}
        mixedDice={mixedDice}
        setMixedDice={setMixedDice}
        rollHistory={rollHistory}
        setRollHistory={setRollHistory}
        hoveredRoll={hoveredRoll}
        setHoveredRoll={setHoveredRoll}
        handleRollDice={handleRollDice}
        handleReroll={handleReroll}
        currentUser={currentUser}
      />

      {/* Dice Roll Broadcast Overlay Notifications */}
      <ActiveRollsIndicator />

      {enable3dDice && (
        <DiceEffects activeRolls={activeRolls} onCriticalRoll={handleCriticalRoll} diceSizeMultiplier={diceSizeMultiplier} />
      )}

      {showSavesModal && (
        <SavesModal
          saves={saves}
          isLoading={isLoadingSaves}
          error={savesError}
          isSaving={isSaving}
          pendingSaveId={pendingSaveId}
          pendingSaveAction={pendingSaveAction}
          onRetry={fetchSaves}
          onClose={() => setShowSavesModal(false)}
          onCreateSave={handleCreateSave}
          onOverwriteSave={handleOverwriteSave}
          onLoadSave={(saveId) => handleLoadSave(saveId, () => setShowSavesModal(false))}
          onDeleteSave={handleDeleteSave}
        />
      )}

      {showShortcutsModal && (
        <ShortcutsModal onClose={() => setShowShortcutsModal(false)} />
      )}
    </div>
  );
}
