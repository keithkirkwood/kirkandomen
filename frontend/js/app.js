import { html, render } from "lit-html";
import {
    createNewGame,
    fetchTheme,
    fetchTileCatalog,
    placeOfferTile,
    sendGameAction,
} from "./api.js";
import {
    $catalog,
    $game,
    $history,
    $theme,
    $ui,
    abandonGame,
    applyMoveResponse,
    applyNewGameResponse,
    loadSavedGame,
    resetViewport,
    restoreSavedGame,
    rotateSelectedClockwise,
    selectOfferIndex,
    setCatalog,
    setGameError,
    setGameIdle,
    setGameLoading,
    setTheme,
    toggleDiscardIndex,
    toNewGamePayload,
    undoLastMove,
    updateDraftConfig,
    updateUi,
} from "./store.js";
import { renderBoardView } from "./views/boardView.js";
import { renderHeaderView } from "./views/headerView.js";
import { renderSidebarView } from "./views/sidebarView.js";

const rootElement = document.getElementById("app");
const dragState = {
    active: false,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const handleStartNewGame = async () => {
    setGameLoading();
    try {
        const payload = toNewGamePayload($ui.get().draftConfig);
        const response = await createNewGame(payload);
        applyNewGameResponse(response);
    } catch (error) {
        setGameError(error.message);
    }
};

const handleAction = async (action, params = {}) => {
    const current = $game.get();
    if (!current.state || current.status === "loading") {
        return;
    }
    setGameLoading();
    try {
        const response = await sendGameAction({
            state: current.state,
            action,
            params,
        });
        applyMoveResponse(response);
    } catch (error) {
        setGameError(error.message);
    }
};

const handlePlaceTile = async (x, y, rotation) => {
    const current = $game.get();
    if (!current.state || current.status === "loading") {
        return;
    }
    const offerIndex = $ui.get().selectedOfferIndex;
    setGameLoading();
    try {
        const response = await placeOfferTile({
            state: current.state,
            offerIndex,
            x,
            y,
            rotation,
        });
        applyMoveResponse(response, { placedOfferIndex: offerIndex });
    } catch (error) {
        setGameError(error.message);
    }
};

const loadAssets = async () => {
    const [tileCatalog, theme] = await Promise.all([
        fetchTileCatalog(),
        fetchTheme(),
    ]);
    setCatalog(tileCatalog.tiles);
    setTheme(theme);
    if (theme?.title) {
        document.title = theme.title;
    }
};

const handleRetry = async () => {
    if (Object.keys($catalog.get()).length === 0 || !$theme.get()) {
        try {
            await loadAssets();
        } catch (error) {
            setGameError(error.message);
            return;
        }
    }
    if (!$game.get().state) {
        setGameIdle();
    } else {
        $game.set({ ...$game.get(), status: "success", error: null });
    }
};

const handleZoomDelta = (factor) => {
    const ui = $ui.get();
    updateUi({ zoom: clamp(ui.zoom * factor, 0.45, 3.0) });
};

const handleWheel = (event) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    handleZoomDelta(factor);
};

const handlePointerMove = (event) => {
    if (!dragState.active) {
        return;
    }
    const ui = $ui.get();
    const dx = (event.clientX - dragState.startX) / ui.zoom;
    const dy = (event.clientY - dragState.startY) / ui.zoom;
    updateUi({
        panX: dragState.startPanX + dx * 1.4,
        panY: dragState.startPanY + dy * 1.4,
    });
};

const handlePointerUp = () => {
    if (!dragState.active) {
        return;
    }
    dragState.active = false;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    renderApp();
};

const handlePointerDown = (event) => {
    if (event.button !== 0) {
        return;
    }
    const ui = $ui.get();
    dragState.active = true;
    dragState.startX = event.clientX;
    dragState.startY = event.clientY;
    dragState.startPanX = ui.panX;
    dragState.startPanY = ui.panY;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    renderApp();
};

const handleKeyDown = (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === "input" || tag === "select" || tag === "textarea") {
        return;
    }
    const state = $game.get().state;
    if (state?.phase !== "exploration") {
        return;
    }
    switch (event.key.toLowerCase()) {
        case "r":
            rotateSelectedClockwise();
            break;
        case "1":
        case "2":
        case "3": {
            const idx = Number(event.key) - 1;
            const offerLength = state.tile_offer?.length ?? 0;
            if (idx < offerLength) {
                selectOfferIndex(idx);
            }
            break;
        }
        default:
            break;
    }
};

const renderApp = () => {
    const game = $game.get();
    const catalog = $catalog.get();
    const theme = $theme.get();
    const ui = $ui.get();
    const canUndo = $history.get().length > 0;

    render(
        html`
            <div class="app-shell">
                ${renderHeaderView({
                    game,
                    theme,
                    ui,
                    canUndo,
                    onToggleConfig: () => updateUi({ configOpen: !ui.configOpen }),
                    onUndo: undoLastMove,
                    onUpdateDraft: updateDraftConfig,
                    onStartGame: handleStartNewGame,
                    onAbandonGame: abandonGame,
                })}
                ${renderBoardView({
                    game,
                    catalog,
                    theme,
                    ui,
                    isDragging: dragState.active,
                    onPointerDown: handlePointerDown,
                    onWheel: handleWheel,
                    onZoomIn: () => handleZoomDelta(1.2),
                    onZoomOut: () => handleZoomDelta(1 / 1.2),
                    onResetView: resetViewport,
                    onHoverCoord: (coord) => updateUi({ hoveredCoord: coord }),
                    onPlaceTile: handlePlaceTile,
                    onMovePlayer: (x, y) => handleAction("move", { x, y }),
                    onFastTravel: (x, y) => handleAction("fast_travel", { x, y }),
                    onOpenConfig: () => updateUi({ configOpen: true }),
                })}
                ${renderSidebarView({
                    game,
                    catalog,
                    theme,
                    ui,
                    onRetry: handleRetry,
                    onSelectOffer: (idx) => selectOfferIndex(idx),
                    onRotate: rotateSelectedClockwise,
                    onAction: handleAction,
                    onUi: updateUi,
                    onToggleDiscard: toggleDiscardIndex,
                    onNewGame: handleStartNewGame,
                    onOpenConfig: () => updateUi({ configOpen: true }),
                })}
            </div>
        `,
        rootElement,
    );
};

const bootstrap = async () => {
    $catalog.subscribe(renderApp);
    $theme.subscribe(renderApp);
    $game.subscribe(renderApp);
    $history.subscribe(renderApp);
    $ui.subscribe(renderApp);
    window.addEventListener("keydown", handleKeyDown);
    renderApp();

    setGameLoading();
    try {
        await loadAssets();
    } catch (error) {
        setGameError(error.message);
        return;
    }

    const saved = loadSavedGame();
    if (saved) {
        restoreSavedGame(saved);
        return;
    }
    setGameIdle();
};

bootstrap();
