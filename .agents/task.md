# Tasks

## 📦 WS5 — Housekeeping
- `[x]` 5.1 Add the changelog note at the top of the Workflows section in `agent.md`.
- `[x]` 5.2 Cross-check and verify that `STRUCTURE.md` documents every file added by the refactor.

## 📦 WS1 — Finish Stage 7: Protocol Rewiring
- `[x]` 1.1 Import `EVENTS` from protocol in `client/src/components/canvas/Canvas.jsx` and `client/src/components/sidebar/RightSidebar.jsx`.
- `[x]` 1.2 Systematic rewire of the 18 hardcoded socket event emits in `Canvas.jsx` (17) and `RightSidebar.jsx` (1).
- `[x]` 1.3 Verify zero hardcoded emits remain via `git grep` count test.

## 📦 WS4 — Slim AppContent.jsx (Stage 8)
- `[x]` 4.1 Move active tool states (`activeTool`, `penColor`, `penSize`, `eraserSize`) to `uiStore.js`.
- `[x]` 4.2 Move canvas configurations (`showCursorNames`, `activeVirtualDimensions`, `showSavesModal`) to `uiStore.js`.
- `[x]` 4.3 Move selection transform references (`inspectorLockRef`, `originalInspectorElementsRef`) to `selectionStore.js`.
- `[x]` 4.4 Verify and resolve `activeTabIdRef` mapping.
- `[x]` 4.5 Ensure `AppContent.jsx` is under 500 lines.

## 📦 WS2 — Replace Existence-Only Tests with Behavioral Tests
- `[x]` 2.1 Delete the 20 definition check assertions.
- `[x]` 2.2 Add math behavioral tests for hit-testing math (`CanvasSelection.test.js`) and rotations (`DiceMath.test.js`).
- `[x]` 2.3 Add store reducer behavioral tests (`historyStore.test.js`, `clipboardStore.test.js`, `canvasStore.test.js`).
- `[x]` 2.4 Verify test coverage meets target thresholds (≥70% statements / ≥60% branches).

## 📦 WS3 — Rewrite walkthrough.md
- `[x]` 3.1 Restructure walkthrough to separate legacy 2024 work from the current refactor.
- `[x]` 3.2 Update exact line count metrics and document remediation achievements.
- `[x]` 3.3 Paste final verification logs and checks.

## 📦 WS6 — Revamped Elements Layer Ordering Manager
- `[x]` 6.1 Add `locateElementTrigger` state and context exports to `uiStore.js`.
- `[x]` 6.2 Destructure and pass `locateElementTrigger` and its setter in `AppContent.jsx`.
- `[x]` 6.3 Implement locating and viewport panning/centering in `Canvas.jsx` via `useEffect`.
- `[x]` 6.4 Add `searchQuery` and `activeFilter` states, search input, filter chips, styled swatches, quick front/back shifting, and locate button to `RightSidebar.jsx`.
- `[x]` 6.5 Verify linter, unit tests, and production build.

## 📦 WS7 — Collaborative Image & Asset Library Manager
- `[x]` 7.1 Add new events to `shared/protocol.js`.
- `[x]` 7.2 Implement `deleteAsset` and `renameAsset` in `server/registry.js`.
- `[x]` 7.3 Handle `ASSET_DELETE` and `ASSET_RENAME` in `server/handlers/elementHandler.js`.
- `[x]` 7.4 Add search, filters, rename, and delete actions to `client/src/state/uploadStore.js`.
- `[x]` 7.5 Register asset delete/rename broadcast listeners in `useElementEvents.js`.
- `[x]` 7.6 Implement `onDragOver` and `onDrop` in `Canvas.jsx` to spawn assets.
- `[x]` 7.7 Add search/filters controls, draggable items, and rename/delete buttons to `LeftSidebar.jsx`.
- `[x]` 7.8 Run ESLint, tests, and build checks.

## 📦 WS8 — Collaborative Folder Management for Assets
- `[x]` 8.1 Register folder and move events in `shared/protocol.js`.
- `[x]` 8.2 Add folder Map and mutations in `server/registry.js` (including save/load serialization).
- `[x]` 8.3 Handle folder CRUD and move events in `server/handlers/elementHandler.js`.
- `[x]` 8.4 Add folder states and actions to `client/src/state/uploadStore.js` and initialize on join.
- `[x]` 8.5 Register folder broadcast sync listeners in `useElementEvents.js`.
- `[x]` 8.6 Redesign `LeftSidebar.jsx` images tab to support folders tree rendering, Collapsible views, and CRUD controls.
- `[x]` 8.7 Implement drag-to-move-assets-to-folders logic in `LeftSidebar.jsx` dropzones.
- `[x]` 8.8 Add folder unit tests in `uploadStore.test.js` and verify builds.

## 📦 WS9 — Inspector Panel Selection Behavior Update
- `[x]` 9.1 Update `handleCanvasInteraction` in `client/src/state/uiStore.js` to prevent auto-opening or collapsing the inspector panel on token selection or canvas interaction.
- `[x]` 9.2 Update unit test in `client/src/state/__tests/stores.test.js` to assert the updated behavior.
- `[x]` 9.3 Run linter, test coverage, and build checks.
- `[x]` 9.4 Sync artifacts, commit, and push.

## 📦 WS10 — Touchscreen Drag Reliability Fix
- `[x]` 10.1 Add CSS `touch-action: none` / `touch-none` to `containerRef` and `<canvas>`.
- `[x]` 10.2 Add `handlePointerCancel` and attach `onPointerCancel` and `onLostPointerCapture` to clean up active pointers and drag states without leaving zombie pointers.
- `[x]` 10.3 Guard `handlePointerLeave` so captured drags are not prematurely terminated when crossing boundaries.
- `[x]` 10.4 Wrap `setPointerCapture` and `releasePointerCapture` calls in `try...catch` and check `hasPointerCapture`.
- `[x]` 10.5 Add `e.preventDefault()` on `pointerdown` for touch events and isolate floating zoom controls.
- `[x]` 10.6 Run ESLint, tests, and production build checks.
- `[x]` 10.7 Sync artifacts, commit, and push.

## 📦 WS11 — Multi-Room Canvas Architecture & Room Discovery
- `[x]` 11.1 Update `shared/protocol.js` with `ROOMS_LIST`, `ROOMS_UPDATED`, and `LEAVE_ROOM` events.
- `[x]` 11.2 Refactor `server/registry.js` to scope saves by `roomId` and migrate legacy root saves into `server/saves/canvas-default/`.
- `[x]` 11.3 Create `server/roomManager.js` to manage multi-room instances, sanitize room IDs, and list active/saved rooms.
- `[x]` 11.4 Update `server/server.js` with `roomManager`, `GET /api/rooms`, and room-scoped uploads `POST /api/upload?roomId=...`.
- `[x]` 11.5 Rewire `server/handlers/*` (`connectionHandler`, `elementHandler`, `tabHandler`, `diceHandler`, `saveHandler`) to look up room registry via `roomManager` and isolate broadcasts to `socket.roomId`.
- `[x]` 11.6 Redesign `client/src/components/lobby/Lobby.jsx` with an Available Rooms browser, live user count badges, 1-click join, random room generator, and deep linking via `?room=...`.
- `[x]` 11.7 Update `Header.jsx`, `App.jsx`, and `uploadStore.js` with "Copy Invite Link", "Switch Room", and room-scoped image uploads.
- `[x]` 11.8 Write tests for `roomManager`, verify ESLint, all client tests, and production build.
- `[x]` 11.9 Sync artifacts, commit, and push.

## 📦 WS12 — Responsive Scrollable Containers & Viewport Optimization
- `[x]` 12.1 Fix `SavesModal.jsx`: Expand modal card with `max-h-[85vh]` and saves list to `max-h-[55vh] flex-1 overflow-y-auto`.
- `[x]` 12.2 Fix `LeftSidebar.jsx`: Remove redundant outer `<aside>` `overflow-y-auto`, eliminate nested `max-h-72` in Images/Folders tab, and remove nested `max-h-48` in Preset Backgrounds grid.
- `[x]` 12.3 Fix `RightSidebar.jsx`: Remove redundant outer `<aside>` `overflow-y-auto`, expand layers list to `max-h-[calc(100vh-320px)]`.
- `[x]` 12.4 Fix `ActiveUsersWidget.jsx`: Support customizable `maxHeightClass` (defaulting to `max-h-96` / `max-h-[50vh]` for Header popover and natural flow for RightSidebar).
- `[x]` 12.5 Fix `DiceRollerWidget.jsx`: Expand widget container to `max-h-[82vh] w-[360px] sm:w-[400px]` and roll history to `max-h-72 sm:max-h-80`.
- `[x]` 12.6 Fix `ActiveRollsIndicator.jsx`: Remove unscrollable `max-h-60` cutoff in `pointer-events-none` hover popover and set popover to `max-h-[75vh]`.
- `[x]` 12.7 Fix `Lobby.jsx`: Expand Available Canvases browser to `max-h-[540px] lg:max-h-[620px]` to show 6-8 rooms at once.
- `[x]` 12.8 Run ESLint, client unit tests, and production build checks.
- `[x]` 12.9 Sync artifacts (`task.md`, `walkthrough.md`), commit, and push.

## 📦 WS13 — Image Folder Functionality & Interaction Overhaul
- `[x]` 13.1 Add `newFolderId()` to `client/src/lib/ids.js`.
- `[x]` 13.2 Update `client/src/state/uploadStore.js`: use `newFolderId()`, add duplicate name prevention, support `targetFolderId` in `handleImageUpload`, and enhance `visibleAssets` search matching for folders.
- `[x]` 13.3 Overhaul `client/src/components/sidebar/LeftSidebar.jsx`:
  - Self-contained drag payload (`assetId`, `isPreset`, `sourceFolderId`).
  - React state-driven drag hover (`dragOverFolderId`, `isOverRootDropzone`), eliminating DOM class flickering.
  - OS desktop file drop directly onto folders & root to upload.
  - Guard self-drops & reject presets.
  - Expand root dropzone to entire root section.
  - Fix Enter/Blur double-emit bug on folder and asset rename.
  - Persist `collapsedFolderIds` in `localStorage`.
  - Auto-expand folders on search matches, hide empty folders during search, and hide folder UI on "Presets" filter tab.
  - Add character limits (`maxLength={40}`) and context-aware delete confirmation.
- `[x]` 13.4 Add unit tests for folder enhancements in `uploadStore.test.js`.
- `[x]` 13.5 Run ESLint, client unit tests, server tests, and production build checks.
- `[x]` 13.6 Sync artifacts (`task.md`, `walkthrough.md`), commit, and push.

## 📦 WS14 — Theme Tokens, Responsive Viewport, Dock & Sidebars
- `[x]` 14.1 Add missing Tailwind v4 palette tokens (`slate-850`, `slate-750`, `slate-650`, `slate-550`, `slate-455`, `slate-450`, `slate-405`, `slate-355`, `slate-350`, `slate-205`, `slate-905`, `indigo-650`, `indigo-205`, `rose-455`, `rose-350`, `sky-350`) in `client/src/index.css` `@theme` and fix `duration-205` to `duration-200`.
- `[x]` 14.2 Set `#root` and `AppContent` viewport height to `100dvh` (`100vh` fallback), add `viewport-fit=cover` and `<title>Antigravity Canvas</title>` in `client/index.html`, and use responsive padding (`p-1.5 sm:p-5`) in `AppContent.jsx`.
- `[x]` 14.3 Make `CanvasDock.jsx` responsive on mobile (`max-w-[calc(100vw-1rem)] overflow-x-auto no-scrollbar`), tighten button padding on mobile, and elevate Canvas Zoom pill (`bottom-20 sm:bottom-4`) to eliminate overlap.
- `[x]` 14.4 Responsive sidebars (`LeftSidebar.jsx`, `RightSidebar.jsx`): responsive margins/widths (`left-3 right-3 sm:left-6 sm:right-auto sm:w-80`), mutual exclusion on mobile (`<1024px`), fix `uiStore.js` `handleCanvasInteraction` to cleanly close sidebars on mobile canvas tap, and fix `handleToggleZenMode` to avoid forcing both open on mobile.
- `[x]` 14.5 Lobby mobile polish: `overflow-x-hidden` on outer wrapper to prevent 450px glow orb horizontal scroll, and add `autoCapitalize="none" autoCorrect="off" spellCheck="false"` to Room ID input.
- `[x]` 14.6 Run verification loop (lint, tests, build), commit, and push WS14.

## 📦 WS15 — Header, Tabs, Asset Folder Mobile Fallback & Popovers
- `[x]` 15.1 Fix `Header.jsx` mobile overflow: hide Undo/Redo/Saves text labels below `md:`, make mobile profile name and rename trigger visible and tap-editable, and enlarge color picker.
- `[x]` 15.2 Fix Header Online Users popover hover gap, add `onClick` toggle and outside-click dismissal for touch, and anchor within screen bounds.
- `[x]` 15.3 Update `TabButton.jsx` so active tabs expose rename (`✏️`) and delete (`✕`) safely on touch without invisible `opacity-0` click traps, and fix tab delete confirmation + duplicate tab naming in `useTabs.js`.
- `[x]` 15.4 In `LeftSidebar.jsx`, add a touch-friendly "Move to Folder" selector on uploaded asset cards, fix invisible `opacity-0` overlay button touch traps, and spawn click/tap shapes & images at the center of the user's current viewport in `useElementActions.js`.
- `[x]` 15.5 Fix `ActiveRollsIndicator.jsx` popover positioning (`right: 336px` bug) & orphaned `hoveredRoll` state, process all queued rolls in `DiceEffects.jsx`, and add `Escape`/backdrop/load-close to `SavesModal.jsx`.
- `[x]` 15.6 Run verification loop (lint, tests, build), commit, and push WS15.

## 📦 WS16 — Core Canvas Touch Gestures, Lock Race, Ruler, Cursors & Pen/Eraser Fixes
- `[x]` 16.1 Extract focal-point-preserving pinch-to-zoom math and zoom-button pan scaling into `CanvasSelection.js` (with unit tests) and wire into `Canvas.jsx`.
- `[x]` 16.2 Prevent Finger-1 `pointerdown` from triggering immediate Eraser deletions before a 2-finger pinch is recognized.
- `[x]` 16.3 Fix the async `ELEMENT_LOCK` fast-flick race condition in `Canvas.jsx` so locks are never orphaned and final coordinates are always emitted.
- `[x]` 16.4 Update Ruler (`measure`) tool to support both click-and-drag (touch & desktop) and click-move-click.
- `[x]` 16.5 Enlarge resize/rotate handle hit targets in `CanvasSelection.js`, show element tooltips on touch selection, clamp horizontal tooltip coordinates, and counter-rotate `'i'` badge in `CanvasRenderer.js`.
- `[x]` 16.6 Respect `el.properties?.locked` in Eraser tool and "Clear All Drawings" (plus confirmation), support single-tap Pen dots, add contextual canvas cursors, and reset Spacebar pan on window `blur`.
- `[x]` 16.7 Run verification loop (lint, tests, build), commit, and push WS16.

## 📦 WS17 — Inspector, Layer Manager, RightSidebar Delete & Undo/Redo Fixes
- `[x]` 17.1 Fix `RightSidebar.jsx` layer delete to pass `tabId: activeTabId` and `elementIds: [el.id]`, remove nested scrollbar, and support `Ctrl/Cmd+Click` multi-selection.
- `[x]` 17.2 Fix multi-select "Bring Forward" / "Send Backward" boundary swapping and no-op emissions in `useElementActions.js`.
- `[x]` 17.3 Clamp live Width/Height broadcasts in `InspectorWidget.jsx`, fix inspector lock cleanup on selection change/slider release in `useSelectionActions.js`, and fix `TooltipInspector.jsx` empty-string concatenation & `Enter` key commit.
- `[x]` 17.4 Expand `historyStore.js` and `useSelectionActions.js` so inspector property/type/tooltip changes are tracked by Undo/Redo and deleted/erased elements restore their original layer index.
- `[x]` 17.5 Run verification loop (lint, tests, build), commit, and push WS17.

## 📦 WS18 — Automated Tests, Verification & Documentation Sync
- `[x]` 18.1 Add unit tests in `CanvasSelection.test.js`, `historyStore.test.js`, and `stores.test.js` covering focal-point zoom math, property/type undo-redo, and mobile sidebar state transitions.
- `[x]` 18.2 Run ESLint, Vitest coverage suite, server tests, and Vite production build.
- `[x]` 18.3 Update `STRUCTURE.md` if any helpers were added, and document full achievements in `walkthrough.md`.
- `[x]` 18.4 Final git commit and push.

## 📦 WS19 — Grid Customization: Line Weight & Color
- `[x]` 19.1 Server registry updates: add `gridColor: null` and `gridLineWidth: 1` to default `roomSettings` in constructor, `createTab`, and `loadState`, and support `gridColor`, `gridLineWidth`, and `gridLineWeight` in `updateRoomSettings`.
- `[x]` 19.2 Client state updates: add `gridColor: null` and `gridLineWidth: 1` to fallback tab `roomSettings` in `canvasStore.js`.
- `[x]` 19.3 Canvas rendering updates: update `drawGrid` in `CanvasRenderer.js` and invocation in `Canvas.jsx` to render custom `gridColor` and scale-divided `gridLineWidth` with default fallbacks.
- `[x]` 19.4 LeftSidebar UI updates: add Grid Line Weight slider (1-10px) with numeric display and Grid Color preset swatches, reset button, and native color picker to the Grid Overlay section in `LeftSidebar.jsx`.
- `[x]` 19.5 Unit testing: add `client/src/components/canvas/__tests__/CanvasRenderer.test.js` covering `drawGrid` custom weights, custom colors, scale division, fallbacks, and hexagon/square paths, and add server test in `server/__tests__/roomManager.test.js`.
- `[x]` 19.6 Run ESLint, client Vitest suite, server Node test suite, and Vite production build.
- `[x]` 19.7 Sync artifacts (`task.md`, `walkthrough.md`), commit, and push.

## 📦 WS20 — Collaborative Image Folder Nesting
- `[x]` 20.1 Protocol: Define `FOLDER_MOVE` and `FOLDER_MOVED` in `shared/protocol.js` with JSDoc contracts for `parentId` on folders.
- `[x]` 20.2 Pure Tree Logic: Implement `client/src/lib/folderTree.js` and `shared/folderTree.js` with pure functions (`MAX_FOLDER_DEPTH = 5`, `getFolderDepth`, `getMaxSubtreeDepthOffset`, `isDescendantFolder`, `getAncestorFolderIds`, `getDescendantFolderIds`, `canMoveFolder`, `buildFolderTree`, `flattenFolderTree`, `resolveUniqueSiblingName`, `getSubtreeAssetIds`) and unit test suite `client/src/lib/__tests/folderTree.test.js`.
- `[x]` 20.3 Server Registry: Update `server/registry.js` to support `parentId`, `moveFolder`, cycle/depth validation, backward-compatible save/load migration, and `deleteFolder` with non-cascading promotion of child folders & assets (using unique sibling name collision resolution `resolveUniqueSiblingName` upon promotion).
- `[x]` 20.4 Server Handlers: Update `server/handlers/elementHandler.js` to handle `EVENTS.FOLDER_MOVE` (with broadcast of `EVENTS.FOLDER_MOVED`), and update `FOLDER_CREATE` and `FOLDER_DELETE` (broadcasting promoted/renamed folders).
- `[x]` 20.5 Client Store: Update `client/src/state/uploadStore.js` with `handleMoveFolder`, `handleCreateFolder(name, parentId)`, sibling-scoped duplicate name validation, optimistic updates with rollback, and ancestor-aware search matching in `visibleAssets` / `hiddenAssets`.
- `[x]` 20.6 Client Event Listeners: Update `client/src/app/hooks/useElementEvents.js` to listen to `EVENTS.FOLDER_MOVED` and handle promoted child folders/assets on `EVENTS.FOLDER_DELETED`.
- `[x]` 20.7 LeftSidebar UI: Update `client/src/components/sidebar/LeftSidebar.jsx` with recursive folder tree rendering, inline subfolder creation (`📁+`), folder-on-folder and folder-to-root Drag-and-Drop, and indented hierarchical path labels in the mobile `<select>` "Move to folder" dropdown.
- `[x]` 20.8 Testing: Update `client/src/state/__tests/uploadStore.test.js` and `server/__tests__/roomManager.test.js` for nested folders, promotion name deduplication, cycle detection, and max depth 5.
- `[x]` 20.9 Verification Loop: Run ESLint, client Vitest test suite, server Node test runner, and Vite production bundle.
- `[x]` 20.10 Documentation & Git: Update `STRUCTURE.md` for `folderTree.js`, update `walkthrough.md`, sync artifacts, commit, and push.

## 📦 WS21 — Server & Cloudflare Tunnel Operationalization
- `[x]` 21.1 Soft backend server restart executed while maintaining Cloudflare tunnel.
- `[x]` 21.2 Add `.run/` directory to `.gitignore` for PID and log files.
- `[x]` 21.3 Implement operational scripts in `/scripts`:
  - `start-server.ps1` & `start-server.sh`: Start Express server in background, track PID in `.run/server.pid`, log output to `.run/server.log`, verify `/health`.
  - `start-tunnel.ps1` & `start-tunnel.sh`: Discover `cloudflared`, launch tunnel to `http://localhost:5000`, track PID in `.run/tunnel.pid`, log to `.run/tunnel.log`, capture URL in `.run/tunnel.url`.
  - `restart-server.ps1` & `restart-server.sh`: Soft server restart with optional `-Rebuild` flag, preserving tunnel, verifying health via local port and tunnel URL.
  - `stop-server.ps1` & `stop-server.sh`: Graceful shutdown of server process.
  - `stop-all.ps1` & `stop-all.sh`: Graceful turn-down of both server and tunnel.
  - `status.ps1` & `status.sh`: Display live health, PIDs, ports, and active Cloudflare tunnel URL.
- `[x]` 21.4 Author `RUNBOOK.md` with operational procedures, architecture, troubleshooting, and production guidelines.
- `[x]` 21.5 Update `STRUCTURE.md` and `README.md` to document operational scripts and `RUNBOOK.md`.
- `[x]` 21.6 Verification loop: test scripts, verify linting, Vitest tests, server syntax, and build.
- `[x]` 21.7 Sync artifacts (`task.md`, `walkthrough.md`, `implementation_plan.md`), commit, and push.

## 📦 WS22 — Automatic Token Layer Elevation on Selection
- `[x]` 22.1 Implement `adjustElementsToFront(elementIds)` in `client/src/app/hooks/useElementActions.js` with optimistic state update, `isUnchanged` no-op check, Socket.io `ELEMENTS_REORDER` emission, and history recording.
- `[x]` 22.2 Refactor `adjustElementLayer(..., 'front')` and `adjustSelectedElementsLayer('front')` in `useElementActions.js` to funnel through `adjustElementsToFront`.
- `[x]` 22.3 Pass `adjustElementsToFront` through `client/src/app/AppContent.jsx` to `<Canvas>`.
- `[x]` 22.4 Wire `adjustElementsToFront` in `client/src/components/canvas/Canvas.jsx` across single token selection (`pointerdown`), shift-click token selection, multi-selection group move, and marquee drag-box selection.
- `[x]` 22.5 Update Locate button (👁️) in `client/src/components/sidebar/RightSidebar.jsx` to elevate token to front upon locate.
- `[x]` 22.6 Add unit test suite `client/src/app/hooks/__tests__/useElementActions.test.js` covering element elevation, no-op when already at top, multi-element preservation, and delegation.
- `[x]` 22.7 Verify linting (0 errors, 0 warnings), client Vitest tests (82/82), server tests (10/10), and Vite production build.
- `[x]` 22.8 Sync artifacts (`task.md`, `walkthrough.md`), commit, and push.

## 📦 WS23 — Pinch-Controlled Token Resizing on Touchscreen
- `[x]` 23.1 Pure hit-testing & math: Implement `getPinchTargetElement` and `calculateTokenPinchResize` in `client/src/components/canvas/CanvasSelection.js`.
- `[x]` 23.2 Canvas touch integration: Update `client/src/components/canvas/Canvas.jsx` to detect 2-pointer pinch over token, isolate token resize mode (`token-pinch-resize`), retain overall viewport pinch-zoom fallback when pinching empty canvas or cross-elements, and set appropriate cursor styles.
- `[x]` 23.3 Real-time sync & history: Acquire/maintain collaborative element locks, emit `ELEMENT_UPDATE` broadcasts, release locks on pointerup/cancel, and push `'transform'` action to `historyStore` for complete Ctrl+Z undo/redo support.
- `[x]` 23.4 Unit test suite: Add comprehensive behavioral tests in `client/src/components/canvas/__tests__/CanvasSelection.test.js` covering single-token touch detection, empty-canvas fallback, cross-element fallback, locked element rejection, aspect ratio preservation, scale-up/down, midpoint translation, bounds clamping, and edge cases.
- `[x]` 23.5 Verification loop: Verify ESLint (0 errors, 0 warnings), Vitest client test suite (96/96 passing), server tests (10/10 passing), and Vite production build.
- `[x]` 23.6 Sync artifacts (`task.md`, `walkthrough.md`), commit, and push.

## 📦 WS24 — Full-App Iconography Modernization & Vector Unification
- `[x]` 24.1 Create zero-dependency unified vector icon component `client/src/components/common/Icon.jsx` and enhance `DieIcon.jsx` with subtle polyhedral inner facet lines.
- `[x]` 24.2 Overhaul primary toolbars: replace broken/strange SVGs and emojis in `CanvasDock.jsx`, `Header.jsx`, `TabButton.jsx`, and `Canvas.jsx` zoom controls.
- `[x]` 24.3 Overhaul left & right sidebars: fix malformed background SVG, replace shape emojis with vector geometric icons in `LeftSidebar.jsx`, replace emojis and arrows in `RightSidebar.jsx`, `InspectorWidget.jsx`, `TooltipInspector.jsx`, and `ActiveUsersWidget.jsx`.
- `[x]` 24.4 Overhaul modals, widgets & lobby: replace cyclone spinner, emojis, and math characters in `Lobby.jsx`, `DiceRollerWidget.jsx`, and `SavesModal.jsx`.
- `[x]` 24.5 Automated verification, test suite for `Icon.jsx`, linter check, production build, server syntax check, documentation sync (`STRUCTURE.md`, `walkthrough.md`), git commit, and push.

## 📦 WS25 — Continuous Touchscreen / Tabletop Mode
- `[x]` 25.1 Pure multi-touch hit-testing & grid snapping math: Implement `getSnappedCenter`, `canStartPointerTokenDrag`, and `calculateSnappedDragPosition` in `client/src/components/canvas/CanvasSelection.js`.
- `[x]` 25.2 UI state store: Add `isTabletopMode`, `setIsTabletopMode`, and `handleToggleTabletopMode` (persisted in `localStorage`) in `client/src/state/uiStore.js`.
- `[x]` 25.3 Iconography & toolbars: Add `'touchscreen'` icon in `client/src/components/common/Icon.jsx`, add 1-tap toggle to `client/src/components/canvas/CanvasDock.jsx`, and wire props in `client/src/app/AppContent.jsx`.
- `[x]` 25.4 Canvas multi-touch lifecycle & gesture suppression: Implement per-pointer independent token dragging (`multiTouchDragsRef`), suppress 2-finger pinch-zoom / pinch-resize / empty-canvas marquee box when `isTabletopMode` is active, and add bottom-right viewport toggle indicator in `client/src/components/canvas/Canvas.jsx`.
- `[x]` 25.5 Automated unit tests: Add tests in `CanvasSelection.test.js`, `stores.test.js`, and `Icon.test.jsx`.
- `[x]` 25.6 Verification loop: Run ESLint, client Vitest test suite, server Node test suite, and Vite production build.
- `[x]` 25.7 Documentation & Git: Update `STRUCTURE.md` and `walkthrough.md`, sync artifacts (`task.md`, `walkthrough.md`, `implementation_plan.md`), commit, and push.


## 📦 WS26 — UX Audit Remediation Pass 1: Core Foundations & Accessibility
- `[x]` 26.1 Create `client/src/state/notificationStore.js`, `ToastContainer.jsx`, `ConfirmDialog.jsx`, and `ShortcutsModal.jsx`, and wrap `AppProviders.jsx`.
- `[x]` 26.2 Add `dom.js` (`isEditableTarget`, `copyTextToClipboard`, profile storage, room code sanitization, viewport popover clamping, relative time, math helpers) and `tooltipMath.js` + unit tests.
- `[x]` 26.3 Add required status/action vector icons in `Icon.jsx` and enhance `index.css` (`:focus-visible`, Firefox `.custom-scrollbar`, `.touch-visible`, reduced-motion overrides).

## 📦 WS27 — UX Audit Remediation Pass 1: State Hygiene, Rollbacks & Server Copy
- `[x]` 27.1 Create `useRoomReset.js`, fix duplicate initial `JOIN_ROOM` in `useSocketConnection.js`, persist user profile cleanly across join/leave/rejoin in `App.jsx` & `AppContent.jsx`, and display non-blocking offline banner.
- `[x]` 27.2 Add optimistic rollback + toast feedback across `clipboardStore.js`, `historyStore.js`, `uploadStore.js`, `useSaveEvents.js`, `useTabs.js`, `useSelectionActions.js`, `useElementActions.js`, and `AppContent.jsx`.
- `[x]` 27.3 Eliminate all native `alert()` / `confirm()` browser dialogs across client hooks/components in favor of `notify()` and `confirm()`.
- `[x]` 27.4 Align server/shared user-facing copy (`server.js`, `roomManager.js`, `registry.js`, `connectionHandler.js`, `saveHandler.js`, `elementHandler.js`, `folderTree.js`) with canonical Product Glossary.

## 📦 WS28 — UX Audit Remediation Pass 1: Lobby, Header, Board Tabs & SavesModal
- `[x]` 28.1 Overhaul `Lobby.jsx` (Glossary copy, zero `Math.*`, inline validation, Retry state, Clear filters, keyboard-accessible cards, AA contrast).
- `[x]` 28.2 Overhaul `Header.jsx` (click-only Online Users popover with `Escape`/outside dismiss, async invite link toast, Shortcuts `?` button, accessible profile editor, mobile responsiveness).
- `[x]` 28.3 Overhaul `CanvasTabsBar.jsx`, `TabButton.jsx` (synced rename draft, `maxLength`, `role="tab"`, `F2` rename, `.touch-visible`), and `SavesModal.jsx` (ARIA modal, focus trap, loading/error/retry, `Auto` badge, `Overwrite` button).

## 📦 WS29 — UX Audit Remediation Pass 1: Canvas, Dock, Shortcuts & Renderer
- `[x]` 29.1 Expand `CanvasSelection.js` (point-in-element, locked hit-testing, multiplicative zoom, arrow nudging, canvas card layout helpers) + tests.
- `[x]` 29.2 Overhaul `useKeyboardShortcuts.js` (`V/H/P/E/R`, `Ctrl+A/D`, `Delete`/`Backspace`, Arrow nudging, `0`/`+`/`-`, `?`, `Escape`, `isEditableTarget`) and `useZenModeShortcut.js`.
- `[x]` 29.3 Update `uiStore.js`, `CanvasDock.jsx`, `CanvasRenderer.js` (`"{name} is editing"`, scaled fallback text, clean ruler units), and `Canvas.jsx` (per-tab viewport memory, empty-board hint, locked-item toast, failed-image retry, responsive zoom/tabletop bar, zero `Math.*` in JSX).

## 📦 WS30 — UX Audit Remediation Pass 1: Sidebars, Inspector & Info Card
- `[x]` 30.1 Update `ActiveUsersWidget.jsx`, `TooltipInspector.jsx` (Info card, quick-adjust `-1`/`+1`, draft focus/blur undo locks, zero `Math.*`), and `InspectorWidget.jsx` (shell/content split, draft dimensions, mixed multi-select ARIA, disabled locked delete, zero `Math.*`).
- `[x]` 30.2 Overhaul `RightSidebar.jsx` & `LeftSidebar.jsx` (fixed nested `<button>`, `.touch-visible`, pin/collapse accessibility, `uploadError` banner, draft Board size inputs, throttled grid sliders, Glossary copy, AA contrast).

## 📦 WS31 — UX Audit Remediation Pass 1: Dice Roller, Server Modifier, Docs & Verification
- `[x]` 31.1 Create `client/src/lib/dice.js` + unit tests; extend `shared/protocol.js`, `server/handlers/diceHandler.js` (+ `diceHandler.test.js`), `diceStore.js`, and `AppContent.jsx` with clamped `[-99, 99]` integer roll modifiers included in `totalSum`.
- `[x]` 31.2 Overhaul `DiceRollerWidget.jsx`, `ActiveRollsIndicator.jsx`, and `DieIcon.jsx` (ARIA dialog/roles, Escape & click-outside dismiss, Enter to roll, 1-click re-roll, mobile inline breakdown, dismissible roll toast, `clampPopoverPosition`, Glossary copy).
- `[x]` 31.3 Fix `useRoomReset.js` / `useKeyboardShortcuts.js` relative imports, document new modules in `STRUCTURE.md`, pass full lint/test/build/syntax checks, sync artifacts, and push Pass 1.

## 📦 WS32 — Pass 2: Server Copy, Save-Load Sync, History Safety & State Hygiene
- `[x]` 32.1 Sanitize `/api/rooms` error response in `server/server.js` and align server socket error strings (`connectionHandler.js`, `tabHandler.js`, `elementHandler.js`) with canonical glossary.
- `[x]` 32.2 Reassign stale `user.activeTabId` on `registry.loadState` (+ `roomManager.test.js` coverage), broadcast `users` in `ROOM_STATE_LOADED`, sync `users` in `useSaveEvents.js`, and update load toast wording.
- `[x]` 32.3 Sync profile edits back to Lobby inputs on `handleLeaveRoom` (`App.jsx`), reset `canvasStore` (`resetCanvasState`) & `isInspectorFocused` in `useRoomReset.js`, and clear `useDiceEvents` timers on unmount.
- `[x]` 32.4 Add `pruneTabHistory`, target-board validation, `prevActiveTabId` error restore, and full ack rollback branches in `historyStore.js` (+ `useTabEvents.js`, `useTabs.js`, `historyStore.test.js`).
- `[x]` 32.5 Add offline guards to `uploadStore.js` asset/folder mutations, persist `restoreAllHiddenAssets` to `localStorage`, and lift `useElementActions.js` side-effects out of `setElements` updaters.

## 📦 WS33 — Pass 2: Lock Enforcement, Undo Grouping, Escape Cancels & Canvas Polish
- `[x]` 33.1 Enforce `properties.locked` across `CanvasRenderer.js` (suppress handles), `Canvas.jsx` (single/group drag & resize guards), `useSelectionActions.js`, and `InspectorWidget.jsx` (banner + disabled controls).
- `[x]` 33.2 Fix `InspectorWidget` slider pointer-up lock leak, async `TooltipInspector` undo history via `elementsRef`, ack rollback on `ELEMENT_UPDATE`, Escape-blur commits (`InspectorWidget`, `TooltipInspector`, `LeftSidebar`), distance unit snapback, and `role="checkbox"` on mixed multi-select toggles.
- `[x]` 33.3 Dedupe in-flight `getOrLoadImage` loads, track eraser `elementsRef` splits for accurate `elementsAfter`, guard Space panning on ARIA controls, and fix singular/plural item messages & canonical copy.

## 📦 WS34 — Pass 2: Modal/Shortcut Isolation, Inert Hidden UI, Focus Rings & Reduced Motion
- `[x]` 34.1 Isolate `Escape` and focus traps between `ConfirmDialog` and `SavesModal`, block global shortcuts (`useKeyboardShortcuts`, `useZenModeShortcut`) when any modal is open, and remove redundant `Auto` pill beside `'Auto-save'`.
- `[x]` 34.2 Mark closed sidebars, collapsed drawer bodies, and Focus-mode Header/Tabs with `inert`, `aria-hidden`, and `invisible`.
- `[x]` 34.3 Add `focus-within` rings to all `opacity-0` color/file controls, keep `ToastContainer` `aria-live="polite"` mounted permanently, and disable 3D dice / spin / pulse motion under `prefers-reduced-motion`.

## 📦 WS35 — Pass 2: Semantic Controls, Touch Layout, Luminance Contrast & Mobile Polish
- `[x]` 35.1 Add `getContrastingTextColor` (+ tests) for user-colored badges/avatars/cursors across `Canvas`, `CanvasRenderer`, `TabButton`, and `Lobby`; fix `DieIcon` and `ShortcutsModal` contrast.
- `[x]` 35.2 Replace clickable `<div>` containers wrapping nested buttons in `Lobby`, `TabButton`/`CanvasTabsBar` (+ arrow-key tablist nav), `RightSidebar` layers (+ `F2`/Pencil rename button), `LeftSidebar` folders, and `DiceRollerWidget` roll rows, with focus restoration after inline edits.
- `[x]` 35.3 Move coarse/touch image card controls below thumbnails in `LeftSidebar`, add `"No matching images."` + `"Clear filters"` empty state, fix `< 430px` `Header` and `< 400px` `ActiveRollsIndicator` overflow, and pass clamped `modifierOverride` on `DiceRollerWidget` `Enter`/Roll.

## 📦 WS36 — Pass 2 Verification, Git Push & Pass 3 Re-Audit
- `[x]` 36.1 Pass ESLint (0 errors), Vitest (19/19 files, 126/126 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 36.2 Sync artifacts, commit & push Pass 2, and run Pass 3 3-way re-audits.

## 📦 WS37 — Pass 3: Server Copy, Offline Guards & History Sync
- `[x]` 37.1 Tag user-facing upload filter errors in `server/server.js` (hide internal multer errors behind friendly fallback copy), rename `'Main Room'` -> `'Main room'` in `server/roomManager.js`, and replace `'realm'`/`'canvas'` random room prefixes in `client/src/constants.js` with `'keep'`/`'citadel'`.
- `[x]` 37.2 Emit `ELEMENTS_REORDER` outside `setTabs` updater via `tabsRef` in `historyStore.js`, skip `ELEMENT_DELETE` when undoing full-stroke erasures (`elementsAfter: []`) + unit test in `historyStore.test.js`, sync `currentUser.activeTabId` in `AppContent.jsx`, and update `elementsRef` in `Canvas.jsx` eraser `handleMouseDown`.
- `[x]` 37.3 Add offline socket guards, URL normalization (`getFullUrl`), ack history gating (`useSelectionActions`), `defaultPrevented` shortcut guard (`useKeyboardShortcuts`), and optimistic rollback on layer rename (`RightSidebar`, `uploadStore`, `useElementActions`).

## 📦 WS38 — Pass 3: Sliders, Focus Restoration & Overlay Escape Precedence
- `[x]` 38.1 Pass `{ isSlider: true }` consistently via `onPointerDown` on all 4 sliders in `InspectorWidget.jsx`, and keep `restoreLayerFocus` on `Enter`/`Escape` only in `RightSidebar.jsx`.
- `[x]` 38.2 Add `e.stopImmediatePropagation()` and confirm/modal precedence across `ShortcutsModal.jsx`, `SavesModal.jsx`, `DiceRollerWidget.jsx`, and `Header.jsx`.
- `[x]` 38.3 Fix mobile `Header.jsx` online users popover positioning, hide `< sm` `AG` badge during profile rename, guard mobile dice breakdown divider (`DiceRollerWidget.jsx`), and enlarge compact header/dice action hit targets.

## 📦 WS39 — Pass 3: Contrast Thresholds, Tablist ARIA, Reduced Motion & LeftSidebar Polish
- `[x]` 39.1 Lower `getContrastingTextColor` luminance threshold to `0.198` (`dom.js`, `dom.test.js`) and update active/primary contrast tokens across `ConfirmDialog.jsx`, `Lobby.jsx`, and `CanvasDock.jsx`.
- `[x]` 39.2 Restructure `TabButton.jsx` & `CanvasTabsBar.jsx` so `role="tablist"` contains direct `role="tab"` buttons with sibling `role="toolbar"` actions and roving arrow `stopPropagation`.
- `[x]` 39.3 Halt dice roll animation loop (`useDiceTick.js`) and freeze `DieIcon` rolling face under `prefers-reduced-motion`; enlarge hit targets in `Lobby`, `TooltipInspector`, `ActiveRollsIndicator`, and `LeftSidebar`; gate `LeftSidebar` `commitBoardDimension` & filtered empty state when folders match.

## 📦 WS40 — Pass 3 Verification, Git Push & Pass 4 Re-Audit
- `[x]` 40.1 Pass ESLint (0 errors, 0 warnings), Vitest (19/19 files, 127/127 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 40.2 Sync artifacts, commit & push Pass 3, and run Pass 4 3-way re-audits.

## 📦 WS41 — Pass 4: Canvas Sync Protocol, Lock Lifecycle, StrictMode Purity & Eraser Layer Order
- `[x]` 41.1 Fix all 7 `ELEMENT_UPDATE` emits in `Canvas.jsx` to send `{ elementId, updates, tabId }` instead of `{ element, tabId }`, add multi-select fast-flick ack handling + lock-rejection snapshot rollbacks, fix `<StrictMode>` `setUserZoom` updater impurity (`applyStepZoom`), and preserve eraser `_layerIndex`.
- `[x]` 41.2 Store `locks`, `selectedElementIds`, `activeTabId`, `currentUser`, and `handleEndInspectorTransform` in refs in `useSelectionActions.js` so `ELEMENT_LOCK` acks never trigger premature unmount cleanup mid-drag/mid-edit; harden `handleToggleSelectionLock` with remote lock check and ack rollback.
- `[x]` 41.3 Emit `ELEMENTS_REORDER` on `'erase'` undo in `historyStore.js` (+ updated regression test in `historyStore.test.js`), purify `useTabEvents.js` & `uploadStore.js` StrictMode updaters, and add arrow-nudge ack rollback in `useKeyboardShortcuts.js`.

## 📦 WS42 — Pass 4: AI Copy Polish, Popover/Shortcut Isolation & Dice Focus Trap
- `[x]` 42.1 Align Lobby subtitle (`Lobby.jsx`), overwrite save prompt & save-loaded toast (`useSaveEvents.js`), Info card fallback (`Canvas.jsx`), and zoom shortcut label (`ShortcutsModal.jsx`) with canonical copy.
- `[x]` 42.2 Move `showUsersPopover` into `uiStore.js` (reset in `useRoomReset.js`), isolate `Header` & `DiceRollerWidget` against stacking, add `stopImmediatePropagation()` on `Escape`, focus close button & trap `Tab` in `DiceRollerWidget`, and guard global shortcuts (`useKeyboardShortcuts.js`, `useZenModeShortcut.js`).

## 📦 WS43 — Pass 4: Responsive Zoom Bar, `< 400px` Layouts, WCAG AA Contrast, Focus Restoration & Hit Targets
- `[x]` 43.1 Prevent `CanvasDock` from overlapping the floating Zoom/Tabletop bar on `640px–1170px` (`xl:top-auto xl:bottom-4 xl:right-4` in `Canvas.jsx`) and fix `< 400px` overflow/clipping across `Header.jsx`, `DiceRollerWidget.jsx`, `SavesModal.jsx`, and `TooltipInspector.jsx`.
- `[x]` 43.2 Fix WCAG AA contrast on active `"Set as board background"` / `"Restore image"` (`LeftSidebar.jsx`) and lock holder banner (`RightSidebar.jsx`), restore focus after inline asset rename and folder/subfolder forms (`LeftSidebar.jsx`), enlarge switch/button/slider hit targets (`>= 24px`), and replace `focus:outline-none` with `focus-visible:ring-2` across UI inputs.

## 📦 WS44 — Pass 4 Verification, Git Push & Pass 5 Re-Audit
- `[x]` 44.1 Pass ESLint (0 errors, 0 warnings), Vitest (19/19 files, 127/127 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 44.2 Sync artifacts, commit & push Pass 4, and run Pass 5 3-way re-audits.

## 📦 WS45 — Pass 5: Upload Copy, Dice Focus Isolation & Inspector/Layer Lock Integrity
- `[x]` 45.1 Fix `uploadStore.js` upload-limit warning copy (`"Only the first 50 files were selected."`).
- `[x]` 45.2 Isolate `DiceRollerWidget.jsx` initial close-button focus & popover close into a dedicated `[showDiceRoller, setShowUsersPopover]` effect so modifier typing and die steppers never lose focus.
- `[x]` 45.3 Track `isInspectorFocusedRef` synchronously in `useSelectionActions.js` so fast clicks / tap-to-click / native color picker events do not abort collaborative locks mid-edit, and gate `RightSidebar.jsx` layer rename (`commitLayerRename`, double-click, `F2`, button) on `!el.properties?.locked && !isLockedByOther`.

## 📦 WS46 — Pass 5: Panel Clearance, Dock/Toast Positioning & Responsive Wrapping
- `[x]` 46.1 Offset `LeftSidebar.jsx` & `RightSidebar.jsx` dynamically below `CanvasTabsBar` (`showHeader`/`showTabsBar`), clear `Canvas.jsx` zoom/tabletop bar horizontally from `RightSidebar` at `640px–1279px` (`sm:right-[21rem]`), and keep `ToastContainer.jsx` clear of `CanvasDock` below `1440px`.
- `[x]` 46.2 Wrap `TooltipInspector.jsx` bar swatches + `"Show on board"` row cleanly (`flex-wrap`), wrap `LeftSidebar.jsx` touch card `<select>` onto a full-width row without clipping, and anchor `Header.jsx` online users popover cleanly beneath wrapped mobile headers (`< 360px`).

## 📦 WS47 — Pass 5: WCAG AA Contrast Thresholds, Modal Focus Traps & Lobby Keyboard A11y
- `[x]` 47.1 Switch `getContrastingTextColor` dark ink to `'#020617'` at luminance threshold `0.182` (`dom.js`, `dom.test.js`) so `#8b5cf6` Violet and all mid-tone presets pass WCAG AA `4.5:1`.
- `[x]` 47.2 Harden `Tab` focus traps in `ConfirmDialog.jsx`, `ShortcutsModal.jsx`, and `SavesModal.jsx` to pull focus back inside the modal if focus left to `document.body`, and convert `Lobby.jsx` clickable room cards into accessible `<button>` + `Join` sibling pairs.

## 📦 WS48 — Pass 5 Verification, Git Push & Pass 6 Re-Audit
- `[x]` 48.1 Pass ESLint (0 errors, 0 warnings), Vitest (19/19 files, 127/127 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 48.2 Sync artifacts, commit & push Pass 5, and run Pass 6 3-way re-audits (`0 FINDINGS` in AI Copy!).

## 📦 WS49 — Pass 6: Canvas Partial-Lock Rollbacks, Disconnect Safety, Pinch Zoom & Spacebar Overlay Guards
- `[x]` 49.1 Guard Spacebar panning in `Canvas.jsx` against `e.defaultPrevented` and open modals/popovers (`confirmDialog`, `showShortcutsModal`, `showSavesModal`, `showDiceRoller`, `showUsersPopover`).
- `[x]` 49.2 Align two-finger pinch zoom minimum to `0.25` with a `start.distance > 0` guard; handle partial lock rejection rollbacks + Undo filtering via shared `handleGroupLockAck`, and abort mid-stroke `draw`/`erase` commits if disconnected.

## 📦 WS50 — Pass 6: Reconnect Pruning, Cut Order, Deep-Link Parity & Draft Guards
- `[x]` 50.1 Prune stale `selectedElementIds` and reset `isInspectorFocused` / `inspectorLockRef` on reconnect in `useSocketConnection.js`.
- `[x]` 50.2 Preserve `_layerIndex` on `clipboardStore.js` `handleCut` Undo without writing it to clipboard copies; add `normalizeRoomCodeForJoin` in `dom.js` (+ test in `dom.test.js`) and sanitize deep-links & join targets in `App.jsx` & `Lobby.jsx`.
- `[x]` 50.3 Inspect `SAVE_DELETE` ack in `useSaveEvents.js`, return sync boolean from `handleUpdateRoomSettings` (`AppContent.jsx`) to revert offline drafts in `LeftSidebar.jsx`, add `isSubmittingFolderRef` + `onDragEnd` cleanup in `LeftSidebar.jsx`, and gate hidden footer on `(hiddenAssets.length > 0 || showHiddenMode)`.

## 📦 WS51 — Pass 6: Popover Focus Trap, Hover Contrast, Expand Focus & Mobile Roll Clearance
- `[x]` 51.1 Add initial focus & `Tab`/`Shift+Tab` trap to `Header.jsx` `In this room` dialog, and restore focus on `Expand Library` (`LeftSidebar.jsx`) & `Expand Inspector` (`RightSidebar.jsx`).
- `[x]` 51.2 Darken primary `text-white` button stops across `ConfirmDialog.jsx`, `Lobby.jsx`, and `DiceRollerWidget.jsx` (+ reset `modifierInput` to `'0'` on Reset) for WCAG AA `>= 4.5:1` hover contrast, and shift `ActiveRollsIndicator.jsx` to `top-28 min-[400px]:top-20` below wrapped mobile headers.

## 📦 WS52 — Pass 6 Verification, Git Push & Pass 7 Re-Audit
- `[x]` 52.1 Pass ESLint (0 errors, 0 warnings), Vitest (19/19 files, 128/128 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 52.2 Sync artifacts, commit & push Pass 6 (`f836072`), and run Pass 7 3-way re-audits.

## 📦 WS53 — Pass 7 Selection, Lock & History Integrity
- `[x]` 53.1 Replace boolean `isLockPendingRef` with monotonic `lockRequestIdRef` + `hasPendingLockRef`, clean up orphaned `isInspectorFocused`/locks on remote disappearance, distinguish remote vs board lock warnings, and filter deleted IDs from undo history (`useSelectionActions.js`, `useSaveEvents.js`).
- `[x]` 53.2 Suppress locked group selection handles/cursors (`CanvasRenderer.js`), update `elementsRef.current` synchronously during drags, gate group `ELEMENT_UPDATE` emits strictly on `drag.lockedIds`, and defer fast-flick `pushHistoryAction` until `ELEMENT_LOCK` ack (`Canvas.jsx`).

## 📦 WS54 — Pass 7 Copy, Room Normalization & Shortcut Precision
- `[x]` 54.1 Filter batch delete/update undo records by server ack results (`deletedIds`/`elements`), distinguish remote-lock vs board-lock copy, report partial-lock deletions accurately, and branch singular/plural lock, nudge, and upload disconnect copy (`useKeyboardShortcuts.js`, `clipboardStore.js`, `historyStore.js`, `InspectorWidget.jsx`, `uploadStore.js`, `Canvas.jsx`).
- `[x]` 54.2 Align `normalizeRoomCodeForJoin` regex/slice order with server `sanitizeRoomId` (`dom.js`, `dom.test.js`), await `handleJoin` Promise cleanly in `Lobby.jsx`, add 500ms/`disconnect` fallback in `handleLeaveRoom` (`App.jsx`), and make Lobby invite banner & filter row responsive (`Lobby.jsx`).

## 📦 WS55 — Pass 7 Responsive UI, Accessibility & Input Polish
- `[x]` 55.1 Allow responsive `<header>` wrapping (`min-h-16 sm:py-2`) with secondary label breakpoints (`Header.jsx`), darken `SavesModal` Save CTA gradient, add `tabIndex={0}` to `ShortcutsModal` scroll container, enlarge `DiceRollerWidget` history toggle, and restore focus to sidebar triggers (`CanvasDock.jsx`).
- `[x]` 55.2 Clear `pendingSliderTimeoutRef` and revert offline slider drafts (`LeftSidebar.jsx`), and convert `gridScaleNumber` to drafted `scaleNumberDraft` with `Enter`/`Escape`/offline revert (`RightSidebar.jsx`).

## 📦 WS56 — Pass 7 Verification, Git Push & Pass 8 Re-Audit
- `[x]` 56.1 Pass ESLint (0 errors, 0 warnings), Vitest (19/19 files, 128/128 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 56.2 Sync artifacts, commit & push Pass 7 (`cc89c1d`), and run Pass 8 3-way re-audits.

## 📦 WS57 — Pass 8 Copy Accuracy, Stacking Context & Gesture/Drag Sync
- `[x]` 57.1 Branch arrow-nudge and group drag/resize/rotate lock denial copy between board-locked vs collaborator-held items (`useKeyboardShortcuts.js`, `Canvas.jsx`).
- `[x]` 57.2 Flush final group `ELEMENT_UPDATE` transforms on late `ELEMENT_LOCK` ack and before `ELEMENT_UNLOCK`, subtract canvas rect offsets for two-finger pinch-zoom focal midpoints, and isolate `Canvas` stacking context (`isolate z-0`) beneath workspace sidebars/dock/dice widget (`Canvas.jsx`).

## 📦 WS58 — Pass 8 Saves Disconnect Recovery & Remote-Lock Inspector Handling
- `[x]` 58.1 Clear stuck `isLoadingSaves`, `isSaving`, and `pendingSaveId` states on `EVENTS.DISCONNECT`, request timeouts (10s), and unmount cleanup in `useSaveEvents.js`.
- `[x]` 58.2 Disable Inspector/Tooltip controls and show collaborator name notice when all selected items are locked remotely, return `false` on rejected `handleInspectorChange`, and revert rejected local drafts (`useSelectionActions.js`, `RightSidebar.jsx`, `InspectorWidget.jsx`, `TooltipInspector.jsx`).

## 📦 WS59 — Pass 8 Verification, Git Push & Pass 9 Re-Audit
- `[x]` 59.1 Pass ESLint (0 errors, 0 warnings), Vitest (19/19 files, 128/128 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 59.2 Sync artifacts, commit & push Pass 8 (`f9f2bac`), and run Pass 9 3-way re-audits (AI Copy returned `0 FINDINGS`).

## 📦 WS60 — Pass 9 History Lock Filtering & Responsive Layout Fixes
- `[x]` 60.1 Filter Undo/Redo batch deletions and selection cleanup by `res.deletedIds` and notify when collaborator locks skip items (`historyStore.js`).
- `[x]` 60.2 Allow wrapping/truncation of `#room.id` badges in narrow Lobby cards (`Lobby.jsx`), add `w-max max-w-[calc(100vw-1.5rem)]` to offline banner (`AppContent.jsx`), position sidebars dynamically below `<Header>` with `absolute` (`LeftSidebar.jsx`, `RightSidebar.jsx`), and raise roll popover / inline breakdown breakpoint to `min-[1120px]` (`ActiveRollsIndicator.jsx`, `DiceRollerWidget.jsx`).

## 📦 WS61 — Pass 9 Canvas Draft Blur, Offline Navigation & Lock Handle Fixes
- `[x]` 61.1 Blur external active inputs/textareas synchronously on canvas pointerdown before selection changes or touch `preventDefault()` (`Canvas.jsx`).
- `[x]` 61.2 Enable viewport pan, two-finger pinch-zoom, and local ruler measurement offline while ignoring horizontal-only wheel swipes (`Canvas.jsx`), and suppress single/group selection resize/rotate handles and cursors on collaborator-locked elements (`CanvasRenderer.js`, `Canvas.jsx`).

## 📦 WS62–63 — Pass 9 Verification, Git Push & Pass 10 Re-Audit
- `[x]` 62.1 Pass ESLint (`--max-warnings=0`), Vitest (19/19 files, 128/128 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 63.2 Sync artifacts, commit & push Pass 9 (`7b5d4bc`), and run Pass 10 3-way re-audits (AI Copy and UX Usability both returned `0 FINDINGS`).

## 📦 WS64 — Pass 10 Property Replacement, Dock Expand & Board Size Controls
- `[x]` 64.1 Support `replaceProperties` full replacement in `server/registry.js` & `client/src/lib/mergeElement.js`, emit `replaceProperties: true` for transform Undo/Redo in `historyStore.js`, and add `mergeElement` & `historyStore` unit tests (`mergeElement.test.js`, `historyStore.test.js`).
- `[x]` 64.2 Expand collapsed sidebars on first dock toggle click instead of closing them (`CanvasDock.jsx`), and keep Board size controls accessible in `LeftSidebar.jsx` even when `showBackground` is disabled.

## 📦 WS65 — Pass 10 Interrupted Canvas Cleanups & Inspector History Safety
- `[x]` 65.1 Finish active multi-touch drags, single-pointer drags/pans/draws, and collaborative locks cleanly on `window` `blur` and `onLostPointerCapture` (`Canvas.jsx`).
- `[x]` 65.2 Track `inspectorLockTabIdRef` and filter out vanished items before computing `'transform'` Undo diffs when items/tabs disappear remotely (`useSelectionActions.js`).

## 📦 WS66 — Pass 10 Verification, Git Push & Pass 11 Re-Audit
- `[x]` 66.1 Pass ESLint (`--max-warnings=0`), Vitest (19/19 files, 129/129 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 66.2 Sync artifacts, commit & push Pass 10 (`a98d558`), and run Pass 11 3-way re-audits (AI Copy and UX Usability both returned `0 FINDINGS`).

## 📦 WS67 — Pass 11 Mixed Selection Style Scoping
- `[x]` 67.1 Add optional `targetIds` scoping to `handleStartInspectorTransform` and `handleInspectorChange` (`useSelectionActions.js`).
- `[x]` 67.2 Restrict Inspector Shape & Style controls to selected shape IDs with shape-level lock disabling and mixed-selection heading (`InspectorWidget.jsx`).

## 📦 WS68 — Pass 11 Offline Canvas Selection, Lock Copy & Eraser Redraw
- `[x]` 68.1 Support read-only single/marquee/Tabletop selection offline with clear offline warning on drawing/erasing/handle drags, sync group-move remote-lock copy, and redraw when hovering pointer exits with eraser (`Canvas.jsx`).

## 📦 WS69 — Pass 11 Verification, Git Push & Pass 12 Re-Audit
- `[x]` 69.1 Pass ESLint (`--max-warnings=0`), Vitest (19/19 files, 129/129 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 69.2 Sync artifacts, commit & push Pass 11 (`b87620a`), and run Pass 12 3-way re-audits (AI Copy returned `0 FINDINGS`).

## 📦 WS70 — Pass 12 Layer Lock Enforcement, Folder Drafts & Focus Rings
- `[x]` 70.1 Enforce board and collaborator lock checks across `adjustElementsToFront`, `adjustElementLayer`, `adjustSelectedElementsLayer`, and `handleDrop` (`useElementActions.js`, `useElementActions.test.js`).
- `[x]` 70.2 Stop `Locate on board` from reordering layers, disable drag/Order buttons on locked layers in `RightSidebar.jsx`, replace `focus:outline-none` with `focus-visible:ring-2 focus-visible:ring-sky-400` on Board/Layer inline rename inputs (`CanvasTabsBar.jsx`, `RightSidebar.jsx`), and preserve typed folder drafts when offline or validation blocks creation (`uploadStore.js`, `LeftSidebar.jsx`).

## 📦 WS71 — Pass 12 Partial Batch Reconciliation, Tabletop Locked Taps & Feedback
- `[x]` 71.1 Reconcile partial-lock rejections and partial-lock acquisitions in `useSelectionActions.js` (rollback rejected IDs, filter Undo history to accepted IDs, and notify cleanly).
- `[x]` 71.2 Select and notify when tapping board-locked or collaborator-held items in online Tabletop Mode (`Canvas.jsx`), add throttled lock warnings on Eraser strokes over locked drawings (`Canvas.jsx`), and notify on `JOIN_ROOM` disconnect/timeout (`App.jsx`).

## 📦 WS72–73 — Pass 12 Verification, Git Push & Pass 13 Re-Audit
- `[x]` 72.1 Pass ESLint (`--max-warnings=0`), Vitest (19/19 files, 130/130 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 73.2 Sync artifacts, commit & push Pass 12 (`2be1ad6`), and run Pass 13 3-way re-audits (AI Copy returned `0 FINDINGS`).

## 📦 WS74 — Pass 13 Stale Undo/Redo Unjamming, Join Guard & Reorder Rollback
- `[x]` 74.1 Prune/skip stale vanished-element entries cleanly in `handleUndo` & `handleRedo` (`historyStore.js`, `historyStore.test.js`) so remote deletions never jam the Undo/Redo stack.
- `[x]` 74.2 Guard `JOIN_ROOM` ack against timed-out/disconnected sessions (`if (settled) return;` in `App.jsx`), and extract `commitLayerOrder` with optimistic rollback & error feedback on `ELEMENTS_REORDER` rejection (`useElementActions.js`, `useElementActions.test.js`).

## 📦 WS75 — Pass 13 Touch Drag Sync, Pen Ack Rollback & UI Polish
- `[x]` 75.1 Flush pending transforms & Undo history via `commitAndUnlockActiveDrag` when adding a second finger mid-drag, and add `ELEMENT_CREATE` ack rollback & error notification for Pen strokes (`Canvas.jsx`).
- `[x]` 75.2 Bound `DiceRollerWidget` height dynamically below `Header`, wrap nested touch asset card buttons in `LeftSidebar.jsx`, disable parent `draggable` during inline asset/folder/layer renaming (`LeftSidebar.jsx`, `RightSidebar.jsx`), and restore high-contrast `focus-visible:ring-2` outlines on `Lobby.jsx` inputs.

## 📦 WS76–77 — Pass 13 Verification, Git Push & Pass 14 Re-Audit
- `[x]` 76.1 Pass ESLint (`--max-warnings=0`), Vitest (19/19 files, 132/132 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 77.2 Sync artifacts, commit & push Pass 13 (`852cfb3`), and run Pass 14 3-way re-audits.

## 📦 WS78 — Pass 14 Hidden Empty State & Tabletop Handle Fixes
- `[x]` 78.1 Distinguish filtered vs empty states in `showHiddenMode` inside `LeftSidebar.jsx` with a `"Clear filters"` reset button (`"No matching hidden images."` vs `"No hidden images."`).
- `[x]` 78.2 Support online group resize/rotate handles in Tabletop Mode (`getGroupHandleAtCoords`), and guard offline Tabletop handle taps with `"Offline — waiting to reconnect."` warnings without clearing selection (`Canvas.jsx`).

## 📦 WS79 — Pass 14 Eraser Server Ack Reconciliation & Rollback
- `[x]` 79.1 Replace inline Eraser emit paths with serialized `runEraserStep` using ack-checked `ELEMENT_DELETE` and `ELEMENT_CREATE` (with disconnect/timeout guards, locked/failed path restoration, split fragment cleanup, and ack-confirmed `'erase'` Undo history in `Canvas.jsx`).

## 📦 WS80 — Pass 14 Verification, Git Push & Pass 15 Re-Audit
- `[x]` 80.1 Pass ESLint (`--max-warnings=0`), Vitest (19/19 files, 132/132 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 80.2 Sync artifacts, commit & push Pass 14 (`19b8060`), and run Pass 15 3-way re-audits (AI Copy returned `0 FINDINGS`).

## 📦 WS81 — Pass 15 Eraser Fragment Cleanup, Pending Drag Disconnects & UI Edge Cases
- `[x]` 81.1 Strip upstream aborted split fragments (`droppedEntries`) cleanly in `runEraserStep`, guard secondary touches during active Tabletop handle/pan drags, and roll back/warn on mid-drag pending-lock disconnects (`Canvas.jsx`).
- `[x]` 81.2 Clear `hoveredRoll` whenever `!showDiceRoller` in `DiceRollerWidget.jsx` so Dock/Header closes never orphan the detail card, and notify on mid-edit collaborator/board locks in `RightSidebar.jsx` `commitLayerRename`.

## 📦 WS82 — Pass 15 Grouped Inspector Undo Deferral & Undo/Redo Disconnect Recovery
- `[x]` 82.1 Guard `handleInspectorChange` emits with disconnect/timeout rollback and defer `handleEndInspectorTransform` unlock + `'transform'` Undo history until pending grouped updates settle (`useSelectionActions.js`).
- `[x]` 82.2 Route `handleUndo` and `handleRedo` socket emits through `emitWithRecovery` (disconnect + 8s timeout restoration & tailored notices in `historyStore.js`, covered by `historyStore.test.js`).

## 📦 WS83–84 — Pass 15 Verification, Git Push & Pass 16 Re-Audit
- `[x]` 83.1 Pass ESLint (`--max-warnings=0`), Vitest (19/19 files, 133/133 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 84.2 Sync artifacts, commit & push Pass 15, and run Pass 16 3-way re-audits (AI Copy = `0 FINDINGS`, UX Friction = `0 FINDINGS`, UX Usability = 2 findings).

## 🔧 WS85–86 — Pass 16 Remediation (UX Usability Findings 1–2)
- `[x]` 85.1 Fix mid-drag disconnect & offline drop handling in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx) (`finishMultiTouchDrag`, `commitAndUnlockActiveDrag`, `handleMouseUp`, and `handleDisconnectPendingRef`) so locked and pending transforms abort/roll back with an offline toast on disconnect/offline drop and never push un-synced `'transform'` entries to `historyStore`.
- `[x]` 86.1 Re-check `socket.connected` after confirmation dialog in `handleDeleteTab` and add `emitTabRequest` disconnect/timeout recovery + unit tests in [useTabs.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useTabs.js) and [useTabs.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useTabs.test.js).

## 📦 WS87 — Pass 16 Verification, Git Push & Pass 17 Re-Audit
- `[x]` 87.1 Pass ESLint (`--max-warnings=0`), Vitest (20/20 files, 137/137 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 87.2 Sync artifacts, commit & push Pass 16, and run Pass 17 3-way re-audits (AI Copy = `0 FINDINGS`, UX Usability = 1 finding, UX Friction = 2 findings).

## 🔧 WS88–89 — Pass 17 Remediation (UX Usability Finding 1 & UX Friction Findings 1–2)
- `[x]` 88.1 Fix Inspector / Info-card focus transition & input-to-slider lock/undo races in [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js), [InspectorWidget.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/InspectorWidget.jsx), and [TooltipInspector.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/TooltipInspector.jsx), with regression tests in [useSelectionActions.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useSelectionActions.test.js).
- `[x]` 89.1 Keep matching empty nested subfolders visible during Library search in [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx).

## 📦 WS90 — Pass 17 Verification, Git Push & Pass 18 Re-Audit
- `[x]` 90.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 140/140 tests), Server tests (2/2 suites, 14/14 tests), Vite build, and `node --check server/server.js`.
- `[x]` 90.2 Sync artifacts, commit & push Pass 17, and run Pass 18 3-way re-audits (AI Copy = `0 FINDINGS`, UX Friction = 2 findings, UX Usability = 3 findings).

## 🔧 WS91–95 — Pass 18 Remediation (UX Friction Findings 1–2 & UX Usability Findings 1–3)
- `[x]` 91.1 Optimistically update `currentUser`, `users`, `rollHistory`, and `activeRolls` in `handleRenameUser` with disconnect/10s-timeout rollback in [AppContent.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/AppContent.jsx).
- `[x]` 92.1 Guard `attemptJoin` and `handle1ClickJoin` with `isJoining || isJoiningRef.current || !connected` in [Lobby.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/lobby/Lobby.jsx).
- `[x]` 93.1 Sanitize dangling asset `folderId` references in [registry.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/registry.js) (`createAsset`, `moveAsset`, `loadState`) and [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx) (`rootAssets`), with server tests in [roomManager.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/__tests__/roomManager.test.js).
- `[x]` 94.1 Scope `rollbackBatchIds` inside `handleInspectorChange` to originating `activeTabId` in [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js), with cross-tab rollback test in [useSelectionActions.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useSelectionActions.test.js).
- `[x]` 95.1 Abort active canvas drag/draw/multi-touch/measure state on `EVENTS.ROOM_STATE_LOADED` in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).

## 📦 WS96 — Pass 18 Verification, Git Push & Pass 19 Re-Audit
- `[x]` 96.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 141/141 tests), Server tests (2/2 suites, 15/15 tests), Vite build, and `node --check server/server.js`.
- `[x]` 96.2 Sync artifacts, commit & push Pass 18, and run Pass 19 3-way re-audits (AI Copy = `0 FINDINGS`, UX Friction = 5 findings, UX Usability = 2 findings).

## 🔧 WS97–103 — Pass 19 Remediation (UX Friction Findings 1–5 & UX Usability Findings 1–2)
- `[x]` 97.1 Eliminate stuck offline state (`reconnectionAttempts: Infinity`, `reconnect_failed`/`reconnect_attempt` tracking, manual Reconnect/Retry controls, and Lobby `ROOMS_LIST` disconnect/8s timeout guard) across [socket.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/lib/socket.js), [App.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/App.jsx), [AppContent.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/AppContent.jsx), and [Lobby.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/lobby/Lobby.jsx).
- `[x]` 98.1 Add disconnect/10s-timeout settlement and concurrent `colorRef` rollback guard to `handleRecolorUser` in [AppContent.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/AppContent.jsx).
- `[x]` 99.1 Scope `commitLayerRename` and `handleDeleteSingleLayer` mutations/rollbacks to originating `targetTabId` via `setTabs` with disconnect/10s-timeout recovery in [RightSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/RightSidebar.jsx).
- `[x]` 100.1 Replace full-array rollbacks with surgical item/ID rollbacks and add disconnect/10s-timeout settlement across all 7 handlers in [uploadStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/uploadStore.js) and [uploadStore.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/__tests/uploadStore.test.js).
- `[x]` 101.1 Ignore secondary/right mouse buttons (`e.button !== 0/1/4`) in `handlePointerDown` in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 102.1 Enforce board-locked (`properties.locked`) protection in Undo/Redo and server `updateElement`/`deleteElement` in [historyStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/historyStore.js), [registry.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/registry.js), [historyStore.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/__tests/historyStore.test.js), and [roomManager.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/__tests__/roomManager.test.js).
- `[x]` 103.1 Scope `Snap to grid` / `Outline` / shape style state readbacks to editable items in mixed locked/unlocked selections in [InspectorWidget.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/InspectorWidget.jsx) and [InspectorWidget.test.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/__tests__/InspectorWidget.test.jsx).

## 📦 WS104 — Pass 19 Verification, Git Push & Pass 20 Re-Audit
- `[x]` 104.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 144/144 tests), Server tests (2/2 suites, 16/16 tests), Vite build, and `node --check server/server.js`.
- `[x]` 104.2 Sync artifacts, commit & push Pass 19, and run Pass 20 3-way re-audits (AI Copy = `0 FINDINGS`, UX Usability = 1 finding, UX Friction = 1 finding).

## 🔧 WS105–106 — Pass 20 Remediation (UX Usability Finding 1 & UX Friction Finding 1)
- `[x]` 105.1 Add `w-full min-w-0` to the nested folder inline rename `<input>` in [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx) so it shrinks below `120px` cleanly without overlapping sibling action buttons.
- `[x]` 106.1 Sequence per-tab `ROOM_SETTINGS_UPDATE` requests (`roomSettingsSeqRef`, `roomSettingsAckSeqRef`, `roomSettingsInFlightRef`, `roomSettingsConfirmedRef`) with disconnect & 10s-timeout recovery in [AppContent.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/AppContent.jsx) to prevent stale acks/rollbacks from snapping sliders backward.

## 📦 WS107 — Pass 20 Verification, Git Push & Pass 21 Re-Audit
- `[x]` 107.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 144/144 tests), Server tests (2/2 suites, 16/16 tests), Vite build, and `node --check server/server.js`.
- `[x]` 107.2 Sync artifacts, commit & push Pass 20, and run Pass 21 3-way re-audits (AI Copy = 3 findings, UX Friction = 9 findings, UX Usability = 4 findings).

## 🔧 WS108–119 — Pass 21 Remediation (4 UX Usability, 9 UX Friction, 3 AI Copy)
- `[x]` 108.1 Add [socketRequest.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/lib/socketRequest.js) (`emitSocketRequest`) and update `reconnectSocket()` in [socket.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/lib/socket.js) to call `s.disconnect()` before `s.connect()` so manual Retry clears active backoff timers.
- `[x]` 109.1 Reset Inspector session refs cleanly on `DISCONNECT` & `ROOM_STATE_LOADED` and clear `isSliderDragRef` on focus starts in [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js) and [useSelectionActions.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useSelectionActions.test.js).
- `[x]` 110.1 Add `min-w-0` and hide active Rename button on layer inline rename + split **Shapes** and **Drawings** filter chips in [RightSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/RightSidebar.jsx).
- `[x]` 111.1 Switch depth 3+ asset cards to 1-column with responsive folder selector bounds and check full folder assets before showing `"Delete empty folder"` in [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx).
- `[x]` 112.1 Clarify Inspector `"Snap to grid"` subtitle (`Snap to grid cells when board grid snapping is on`) in [InspectorWidget.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/InspectorWidget.jsx).
- `[x]` 113.1 Await `ASSET_CREATE` acks before showing `"Uploaded"` success toast in [uploadStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/uploadStore.js) and [uploadStore.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/__tests/uploadStore.test.js).
- `[x]` 114.1 Scope `handleSpawnShape`, `handleSpawnImage`, and `commitLayerOrder` to originating `targetTabId` with `emitSocketRequest` recovery + fix layer row child `dragleave` flicker in [useElementActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useElementActions.js) and [useElementActions.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useElementActions.test.js).
- `[x]` 115.1 Preserve clipboard until Cut succeeds, scope Cut/Paste to originating `targetTabId`, and add `emitSocketRequest` recovery in [clipboardStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/clipboardStore.js) and [stores.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/__tests/stores.test.js).
- `[x]` 116.1 Route Pen `ELEMENT_CREATE` and rollback through `emitSocketRequest` scoped to `targetTabId` in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 117.1 Add `emitSocketRequest` disconnect/timeout recovery to lock toggles, deletes, clear drawings, and Arrow-key nudging in [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js) and [useKeyboardShortcuts.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useKeyboardShortcuts.js).
- `[x]` 118.1 Ignore redundant clicks on the already-active tab and double-clicks during `TAB_CREATE` in [useTabs.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useTabs.js) and [useTabs.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useTabs.test.js).
- `[x]` 119.1 Sequence profile rename/recolor baselines, skip self-echo flicker in `useUserEvents.js`, and fix 3D `d100` roll `100` face alignment (`% 10`) in [AppContent.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/AppContent.jsx), [useUserEvents.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useUserEvents.js), [DiceMath.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/dice/DiceMath.js), [DiceEffects.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/dice/DiceEffects.jsx), and [DiceMath.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/dice/__tests__/DiceMath.test.js).

## 📦 WS120 — Pass 21 Verification, Git Push & Pass 22 Re-Audit
- `[x]` 120.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 151/151 tests), Server tests (2/2 suites, 16/16 tests), Vite build, and `node --check server/server.js`.
- `[x]` 120.2 Sync artifacts, commit & push Pass 21, and run Pass 22 3-way re-audits (AI Copy = `0 FINDINGS`, UX Friction = `0 FINDINGS`, UX Usability = 1 finding).

## 🔧 WS121–122 — Pass 22 Remediation, Verification & Pass 23 Re-Audit
- `[x]` 121.1 Cap & truncate multi-dice formula badges in [ActiveRollsIndicator.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/dice/ActiveRollsIndicator.jsx) (`min-w-0`, `max-w-[65%]`, `truncate`, `shrink-0` on Dismiss) so long formulas never push the Dismiss button off-card on mobile/narrow viewports.
- `[x]` 122.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 151/151 tests), Server tests (2/2 suites, 16/16 tests), Vite build, and `node --check server/server.js`.
- `[x]` 122.2 Sync artifacts, commit & push Pass 22, and run Pass 23 3-way re-audits (AI Copy = `0 FINDINGS`, UX Friction = `0 FINDINGS`, UX Usability = 1 finding).

## 🔧 WS123–124 — Pass 23 Remediation, Verification & Pass 24 Re-Audit
- `[x]` 123.1 Scope async Eraser dropped/rejected/create-failed rollbacks, `emitWithTimeout` payloads, and `handleMouseUp` erase history reconciliation to the originating `targetTabId` via `tabsRef`/`tabIdRef` in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 124.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 151/151 tests), Server tests (2/2 suites, 16/16 tests), Vite build (1.98s), and `node --check server/server.js`.
- `[x]` 124.2 Sync artifacts, commit & push Pass 23 (`de1fb34`), and run Pass 24 3-way re-audits (UX Usability = 1 finding, UX Friction = 5 findings, AI Copy = 2 findings).

## 🔧 WS125–128 — Pass 24 Remediation, Verification & Pass 25 Re-Audit
- `[x]` 125.1 Guard server [registry.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/registry.js) `createElement` against overwriting existing element IDs, and filter already-existing elements in [historyStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/historyStore.js) redo `'create'`/`'erase'` and undo `'delete'`/`'erase'` (+ skip/pop pre-checks).
- `[x]` 125.2 Add dedicated `handleDuplicate` in [clipboardStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/clipboardStore.js) and route `Ctrl+D`/`Cmd+D` in [useKeyboardShortcuts.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useKeyboardShortcuts.js) to it without clobbering the clipboard or firing `"Copied"` / duplicate offline toasts.
- `[x]` 125.3 Export `calculateViewportCenter` in [CanvasSelection.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/CanvasSelection.js), expose `viewportCenterRef` via [uiStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/uiStore.js), sync it from [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx), and target visible viewport center when spawning shapes/images in [useElementActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useElementActions.js).
- `[x]` 125.4 Auto-close the `RightSidebar` drawer on narrow/mobile viewports when tapping `"Locate on board"` in [RightSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/RightSidebar.jsx).
- `[x]` 125.5 Serialize save mutations (`isActionPendingRef`) in [useSaveEvents.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSaveEvents.js) and lock `"New save"` + row action buttons in [SavesModal.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/saves/SavesModal.jsx) while any save action is pending.
- `[x]` 125.6 Expand ancestor folder paths (`expandFolderPath`) on `<select>` / drag-drop moves in [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx) and emit destination confirmation in [uploadStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/uploadStore.js) `handleMoveAsset`.
- `[x]` 125.7 Align empty-state copy in [Lobby.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/lobby/Lobby.jsx) (`"Try another search or filter, or create a new room with any room code."`) and [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx) (`"No visible images. Upload images below or restore hidden ones."`).
- `[x]` 126.1 Add regression tests across server/client suites and pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 155/155 tests), Server tests (2/2 suites, 17/17 tests), Vite build (1.99s), and `node --check server/server.js`.
- `[x]` 127.1 Sync artifacts, commit & push Pass 24 (`1293d15`), and run Pass 25 3-way re-audits (AI Copy = `0 FINDINGS`, UX Usability = 2 findings, UX Friction = 4 findings).

## 🔧 WS129–132 — Pass 25 Remediation, Verification & Pass 26 Re-Audit
- `[x]` 129.1 Abort/invalidate in-flight uploads on `clearUploadState()` ([uploadStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/uploadStore.js)), abort stale async image spawns across room changes ([useElementActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useElementActions.js)), and reject unroomed sockets across server handlers ([elementHandler.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/handlers/elementHandler.js), [tabHandler.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/handlers/tabHandler.js), [saveHandler.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/handlers/saveHandler.js), [diceHandler.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/handlers/diceHandler.js)).
- `[x]` 129.2 Prevent Tabletop Mode fast-flick re-grab lock acks from releasing active locks held by another touch/drag session in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 129.3 Preserve vertical scroll offset (`layersScrollAnchorRef` + `useLayoutEffect`) in [RightSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/RightSidebar.jsx) when selecting, locking, or deleting layers.
- `[x]` 129.4 Allow workspace shortcuts while focused on non-text `<input>` controls (`range`, `checkbox`, `color`, `file`, etc.) in [dom.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/lib/dom.js) while preserving native slider/radio arrows in [useKeyboardShortcuts.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useKeyboardShortcuts.js) and Space/blur behavior in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 129.5 Fail fast with `'Offline — waiting to reconnect.'` before opening confirmation dialogs in [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx), [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js), and [useSaveEvents.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSaveEvents.js).
- `[x]` 129.6 Show per-action pending indicators (`Loading…` / `Saving…` / spinner) via `pendingSaveAction` across [useSaveEvents.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSaveEvents.js), [AppContent.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/AppContent.jsx), and [SavesModal.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/saves/SavesModal.jsx), and guard blur-to-canvas drag locks via `canvasActiveLockIdsRef` in [selectionStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/selectionStore.js), [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx), and [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js).
- `[x]` 130.1 Add regression tests across client & server suites and pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 158/158 tests), Server tests (2/2 suites, 18/18 tests), Vite build (1.98s), and `node --check server/server.js`.
- `[x]` 131.1 Sync artifacts, commit & push Pass 25 (`12153bd`), and run Pass 26 3-way re-audits (AI Copy = `0 FINDINGS`, UX Friction = 1 finding, UX Usability = 2 findings).

## 🔧 WS133–135 — Pass 26 Remediation, Verification & Pass 27 Re-Audit
- `[x]` 133.1 Call `captureLayersScrollAnchor()` on `"Locate on board"` in [RightSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/RightSidebar.jsx) so desktop Layer scroll stays anchored when `InspectorWidget` mounts.
- `[x]` 133.2 Extract `finishPointerDragSession` and guard `multi-touch-move` teardown on `Object.keys(multiTouchDragsRef.current).length === 0` in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 133.3 Tag Pen strokes with `originTabId` and cleanly commit/unlock or restore active Pen strokes, Tabletop drags, and transforms on `tabId` change while resetting `isDragging`/`activeDragMode`/`hoverCursor` in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 134.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 158/158 tests), Server tests (2/2 suites, 18/18 tests), Vite build (2.01s), and `node --check server/server.js`.
- `[x]` 135.1 Sync artifacts, commit & push Pass 26 (`0722636`), and run Pass 27 3-way re-audits (AI Copy = `0 FINDINGS`, UX Friction = 1 finding, UX Usability = 3 findings).

## 🔧 WS136–138 — Pass 27 Remediation, Verification & Pass 28 Re-Audit
- `[x]` 136.1 Track `draggingPresetRef` to suppress folder/root dropzone highlights on preset drags and emit `"Preset images stay in the main library."` on drop in [LeftSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/LeftSidebar.jsx).
- `[x]` 136.2 Clear `hoveredElementId` when switching tools away from `'select'` / `'pan'` or switching tabs in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 136.3 Scope `restoreElementsSnapshot`, `finishFastFlickSingleElement`, `handleGroupLockAck`, and all 6 `ELEMENT_LOCK` ack callbacks to `originTabId` via `getTabElements` and `setTabsRef` in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 136.4 Extract idempotent `finalizeEraseSession` and invoke it across `handleMouseUp`, `commitAndUnlockActiveDrag` (2-finger pinch), and `[tabId]` cleanup in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx).
- `[x]` 137.1 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 158/158 tests), Server tests (2/2 suites, 18/18 tests), Vite build (2.02s), and `node --check server/server.js`.
- `[x]` 138.1 Sync artifacts, commit & push Pass 27 (`f73d5ed`), and run Pass 28 3-way re-audits (UX Usability = `0 FINDINGS`, UX Friction = `0 FINDINGS`, AI Copy = 3 findings).

## 🔧 WS139–140 — Pass 28 AI Copy Polish, Verification & Pass 29 Re-Audit
- `[x]` 139.1 Display `'Disconnected'` on the [Lobby.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/lobby/Lobby.jsx) submit button when `!connected && reconnectFailed`, fix singular upload skip grammar (`"1 file was skipped (must be an image under 20 MB)."`) in [uploadStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/uploadStore.js), and pluralize paste/duplicate failure messages in [clipboardStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/clipboardStore.js).
- `[x]` 139.2 Pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 158/158 tests), Server tests (2/2 suites, 18/18 tests), Vite build (1.94s), and `node --check server/server.js`.
- `[x]` 140.1 Sync artifacts, commit & push Pass 28 (`b921357`), and run Pass 29 3-way re-audits (UX Usability = `0 FINDINGS`, AI Copy = `0 FINDINGS`, UX Friction = 2 findings).

## 🔧 WS141–143 — Pass 29 Remediation, Verification & Pass 30 Re-Audit
- `[x]` 141.1 Convert `TooltipInspector` `updateTooltip` and all tracker/stat/toggle handlers to functional `(el) => ...` updaters reading fresh `elementsRef.current`, and filter null/empty updater patches in [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js).
- `[x]` 141.2 Read fresh `elementsRef.current` in `handleToggleSelectionLock` ([useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js)) sending minimal `{ properties: { locked } }` deltas, and update `commitLayerRename` ([RightSidebar.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/sidebar/RightSidebar.jsx)) to send minimal `{ properties: { tooltip } }` deltas.
- `[x]` 142.1 Add regression tests in [useSelectionActions.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useSelectionActions.test.js) and pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 159/159 tests), Server tests (2/2 suites, 18/18 tests), Vite build (1.94s), and `node --check server/server.js`.
- `[x]` 143.1 Sync artifacts, commit & push Pass 29 (`3ef9c17`), and run Pass 30 3-way re-audits (UX Usability = `0 FINDINGS`, AI Copy = 1 finding, UX Friction = 2 findings).

## 🔧 WS144–146 — Pass 30 Remediation, Verification & Pass 31 Re-Audit
- `[x]` 144.1 Pass `reconnectFailed` from [AppContent.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/AppContent.jsx) to [Header.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/header/Header.jsx) so the header status badge renders `'Disconnected'` instead of `'Reconnecting…'` after reconnection fails.
- `[x]` 144.2 Gate floating Info card display in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx) on `activeTool === 'select' || activeTool === 'pan'` so drawing, erasing, and measuring stay unobstructed.
- `[x]` 144.3 Maintain synchronous `tabsRef` in [canvasStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/canvasStore.js) and read `getCurrentElements` in [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js) so cross-section layer rename-to-inspector focus captures fresh elements.
- `[x]` 145.1 Add regression test in [useSelectionActions.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/__tests__/useSelectionActions.test.js) and pass ESLint (`--max-warnings=0`), Vitest (21/21 files, 160/160 tests), Server tests (2/2 suites, 18/18 tests), Vite build (1.99s), and `node --check server/server.js`.
- `[x]` 146.1 Sync artifacts, commit & push Pass 30 (`79dc783`), and run Pass 31 3-way re-audits (**UX Usability = `0 FINDINGS`**, **UX Friction = `0 FINDINGS`**, **AI Copy = `0 FINDINGS`** — **TRIPLE ZERO CONVERGENCE**).

## 🛠️ WS147 — Post-Audit Regression Fixes (Image Cache, Synchronous Refs & Pen/Eraser Serialization)
- `[x]` 147.1 Extract explicit-status image cache in [imageCache.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/lib/imageCache.js) and attach `onload`/`onerror` before `src` with `.complete` fast-path and reconnect recovery across [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx) and [useElementActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useElementActions.js).
- `[x]` 147.2 Fix initial tab factory and remove post-render `tabsRef`/`activeTabIdRef` `useEffect` overwrites in [canvasStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/canvasStore.js).
- `[x]` 147.3 Return `deletedIds`, `lockedByOtherIds`, `boardLockedIds`, and `missingIds` from [registry.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/registry.js) & [elementHandler.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/handlers/elementHandler.js); serialize Pen/Eraser mutations via `canvasMutationChainRef`, eliminate missing-ID ghost resurrection & false lock toasts in [Canvas.jsx](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/components/canvas/Canvas.jsx), [useSelectionActions.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useSelectionActions.js), [useKeyboardShortcuts.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/app/hooks/useKeyboardShortcuts.js), and [clipboardStore.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/clipboardStore.js).
- `[x]` 147.4 Add regression tests ([imageCache.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/lib/__tests/imageCache.test.js), [stores.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/client/src/state/__tests/stores.test.js), [roomManager.test.js](file:///c:/Users/Scott%20Simenel/.gemini/antigravity/scratch/realtime-canvas/server/__tests__/roomManager.test.js)), pass full lint/test/build checks, verify live at `http://localhost:5000`, and push to `origin/main`.
