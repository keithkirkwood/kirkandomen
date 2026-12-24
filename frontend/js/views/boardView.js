import { html, svg } from "lit-html";
import { renderTileGraphic, renderTileOverlays } from "./tileSvg.js";

const TILE_SIZE = 100;

const computeBounds = (board, legalCoords) => {
    const allCoords = [
        ...board.map((tile) => tile.coord),
        ...legalCoords.map((item) => ({ x: item.x, y: item.y })),
    ];
    if (allCoords.length === 0) {
        return { minX: -2, maxX: 6, minY: -2, maxY: 2 };
    }
    const xs = allCoords.map((c) => c.x);
    const ys = allCoords.map((c) => c.y);
    return {
        minX: Math.min(...xs) - 1,
        maxX: Math.max(...xs) + 1,
        minY: Math.min(...ys) - 1,
        maxY: Math.max(...ys) + 1,
    };
};

const groupPlayersByCoord = (players) =>
    players.reduce((acc, player) => {
        const key = `${player.coord.x},${player.coord.y}`;
        const existing = acc[key] ?? [];
        return { ...acc, [key]: [...existing, player] };
    }, {});

const uniqueCoordsForRotation = (options, rotation) => {
    const filtered = options.filter((opt) => opt.rotation === rotation);
    const seen = new Set();
    return filtered.filter((opt) => {
        const key = `${opt.x},${opt.y}`;
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });
};

const renderPlacedTile = (tile, catalog, playersByCoord, robberCoord, theme) => {
    const key = `${tile.coord.x},${tile.coord.y}`;
    const playersOnTile = playersByCoord[key] ?? [];
    const hasRobber =
        robberCoord?.x === tile.coord.x && robberCoord?.y === tile.coord.y;
    const tileDef = catalog[tile.tile_id];
    const tx = tile.coord.x * TILE_SIZE;
    const ty = tile.coord.y * TILE_SIZE;
    return svg`
        <g transform="translate(${tx} ${ty})">
            ${renderTileGraphic(tileDef, tile.rotation, theme)}
            ${renderTileOverlays(tile, playersOnTile, hasRobber, theme)}
        </g>
    `;
};

const renderLegalSlot = ({
    option,
    selectedTileDef,
    rotation,
    hoveredCoord,
    theme,
    onHover,
    onPlace,
}) => {
    const isHovered = hoveredCoord?.x === option.x && hoveredCoord?.y === option.y;
    const tx = option.x * TILE_SIZE;
    const ty = option.y * TILE_SIZE;
    const handleEnter = () => onHover({ x: option.x, y: option.y });
    const handleLeave = () => onHover(null);
    const handleClick = (event) => {
        event.stopPropagation();
        onPlace(option.x, option.y, rotation);
    };
    return svg`
        <g
            class="legal-slot"
            transform="translate(${tx} ${ty})"
            @mouseenter=${handleEnter}
            @mouseleave=${handleLeave}
            @click=${handleClick}
        >
            ${
                isHovered && selectedTileDef
                    ? svg`
                        <g opacity="0.68" pointer-events="none">
                            ${renderTileGraphic(selectedTileDef, rotation, theme)}
                        </g>
                    `
                    : null
            }
            <rect class="legal-slot-rect" x="2" y="2" width="96" height="96" rx="4" />
        </g>
    `;
};

const renderMoveDestination = (dest, theme, onSelect) => {
    const tx = dest.x * TILE_SIZE;
    const ty = dest.y * TILE_SIZE;
    const lumberCost = dest.lumber_cost ?? 0;
    const lumberLabel = theme?.resources?.lumber ?? "Lumber";
    const handleClick = (event) => {
        event.stopPropagation();
        onSelect(dest.x, dest.y);
    };
    return svg`
        <g
            class="move-slot"
            transform="translate(${tx} ${ty})"
            @click=${handleClick}
        >
            <rect class="move-slot-rect" x="3" y="3" width="94" height="94" rx="5" />
            ${
                lumberCost > 0
                    ? svg`
                        <g transform="translate(50 86)" pointer-events="none">
                            <rect x="-28" y="-9" width="56" height="18" rx="9" fill="rgba(20, 25, 24, 0.88)" stroke="#7dc1e8" stroke-width="1.2" />
                            <text x="0" y="3.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#eef1ec">
                                ${lumberCost} ${lumberLabel}
                            </text>
                        </g>
                    `
                    : null
            }
        </g>
    `;
};

const buildHint = ({
    state,
    selectedTileDef,
    currentRotationSpots,
    otherOrientationCount,
    boardMode,
    theme,
}) => {
    const terms = theme?.terms ?? {};
    switch (state.phase) {
        case "start_of_round":
            return {
                text: `Round ${state.round_number} — roll the round dice to begin`,
                warn: false,
            };
        case "robber_hazard":
            return {
                text: `Resolve ${terms.robber ?? "Robber"} hazard in the sidebar`,
                warn: true,
            };
        case "exploration": {
            if (selectedTileDef && currentRotationSpots.length === 0 && otherOrientationCount > 0) {
                return {
                    text: `Press R to rotate — ${otherOrientationCount} spots in other orientations`,
                    warn: true,
                };
            }
            return {
                text: selectedTileDef
                    ? "Drag to pan · Scroll to zoom · R to rotate"
                    : `All ${terms.tile_offer ?? "Offer"} tiles placed`,
                warn: false,
            };
        }
        case "player_turns":
            if (boardMode === "move") {
                return { text: "Click a highlighted tile to move there", warn: false };
            }
            if (boardMode === "fast_travel") {
                return {
                    text: `Click a highlighted ${terms.settlement ?? "settlement"} to fast travel`,
                    warn: false,
                };
            }
            return { text: "Drag to pan · Scroll to zoom", warn: false };
        case "game_over":
            return {
                text:
                    state.outcome === "victory"
                        ? (terms.victory_title ?? "Victory")
                        : (terms.defeat_title ?? "Defeat"),
                warn: state.outcome !== "victory",
            };
        default:
            return { text: "Drag to pan · Scroll to zoom", warn: false };
    }
};

/**
 * Render the interactive pan/zoom SVG board viewport.
 * @param {object} props View properties and event callbacks.
 * @param {object} props.game Current game store snapshot.
 * @param {Record<string, object>} props.catalog Tile definitions keyed by tile_id.
 * @param {object|null} props.theme Active theme definition.
 * @param {object} props.ui Current UI store snapshot.
 * @param {boolean} props.isDragging Whether the user is currently panning.
 * @param {(event: PointerEvent) => void} props.onPointerDown Pointer-down handler for panning.
 * @param {(event: WheelEvent) => void} props.onWheel Wheel handler for zooming.
 * @param {() => void} props.onZoomIn Zoom-in button callback.
 * @param {() => void} props.onZoomOut Zoom-out button callback.
 * @param {() => void} props.onResetView Reset pan/zoom callback.
 * @param {(coord: {x: number, y: number}|null) => void} props.onHoverCoord Hover coordinate callback.
 * @param {(x: number, y: number, rotation: number) => void} props.onPlaceTile Tile placement callback.
 * @param {(x: number, y: number) => void} props.onMovePlayer Move destination callback.
 * @param {(x: number, y: number) => void} props.onFastTravel Fast travel destination callback.
 * @param {() => void} [props.onOpenConfig] Open New Game setup panel callback.
 * @returns {object} lit-html template result.
 */
export const renderBoardView = ({
    game,
    catalog,
    theme,
    ui,
    isDragging,
    onPointerDown,
    onWheel,
    onZoomIn,
    onZoomOut,
    onResetView,
    onHoverCoord,
    onPlaceTile,
    onMovePlayer,
    onFastTravel,
    onOpenConfig,
}) => {
    const state = game.state;
    const title = theme?.title ?? "Board";
    if (!state) {
        if (game.status === "loading") {
            return html`
                <main class="board-viewport">
                    <div class="board-hint">Loading ${title}…</div>
                </main>
            `;
        }
        return html`
            <main class="board-viewport board-viewport--empty">
                <div class="board-empty">
                    <h2 class="board-empty-title">${title}</h2>
                    <p class="panel-copy">
                        Choose players and options to begin a new game.
                    </p>
                    <button
                        type="button"
                        class="btn-primary"
                        @click=${onOpenConfig}
                    >
                        New Game
                    </button>
                </div>
            </main>
        `;
    }

    const isExploring = state.phase === "exploration";
    const selectedRotation =
        ui.offerRotations?.[ui.selectedOfferIndex] ?? ui.rotation ?? 0;
    const offerOptions = isExploring
        ? (game.legalPlacementsByOffer[ui.selectedOfferIndex] ?? [])
        : [];
    const currentRotationSpots = uniqueCoordsForRotation(
        offerOptions,
        selectedRotation,
    );
    const selectedTileId = isExploring ? state.tile_offer[ui.selectedOfferIndex] : null;
    const selectedTileDef = selectedTileId ? catalog[selectedTileId] : null;
    const moveTargets =
        state.phase === "player_turns" && ui.boardMode === "move"
            ? (game.legalActions?.moves ?? [])
            : [];
    const fastTravelTargets =
        state.phase === "player_turns" && ui.boardMode === "fast_travel"
            ? (game.legalActions?.fast_travel ?? [])
            : [];

    const bounds = computeBounds(state.board, offerOptions);
    const worldWidth = (bounds.maxX - bounds.minX + 1) * TILE_SIZE;
    const worldHeight = (bounds.maxY - bounds.minY + 1) * TILE_SIZE;
    const viewWidth = worldWidth / ui.zoom;
    const viewHeight = worldHeight / ui.zoom;
    const centerX = bounds.minX * TILE_SIZE + worldWidth / 2;
    const centerY = bounds.minY * TILE_SIZE + worldHeight / 2;
    const viewBox = `${centerX - viewWidth / 2 - ui.panX} ${centerY - viewHeight / 2 - ui.panY} ${viewWidth} ${viewHeight}`;

    const playersByCoord = groupPlayersByCoord(state.players);
    const otherOrientationCount = offerOptions.length - currentRotationSpots.length;
    const hint = buildHint({
        state,
        selectedTileDef,
        currentRotationSpots,
        otherOrientationCount,
        boardMode: ui.boardMode,
        theme,
    });

    return html`
        <main
            class=${isDragging ? "board-viewport dragging" : "board-viewport"}
            @pointerdown=${onPointerDown}
            @wheel=${onWheel}
        >
            <svg
                class="board-svg"
                viewBox=${viewBox}
                preserveAspectRatio="xMidYMid meet"
            >
                ${state.board.map((tile) =>
                    renderPlacedTile(
                        tile,
                        catalog,
                        playersByCoord,
                        state.robber_coord,
                        theme,
                    ),
                )}
                ${currentRotationSpots.map((option) =>
                    renderLegalSlot({
                        option,
                        selectedTileDef,
                        rotation: selectedRotation,
                        hoveredCoord: ui.hoveredCoord,
                        theme,
                        onHover: onHoverCoord,
                        onPlace: onPlaceTile,
                    }),
                )}
                ${moveTargets.map((dest) =>
                    renderMoveDestination(dest, theme, onMovePlayer),
                )}
                ${fastTravelTargets.map((dest) =>
                    renderMoveDestination(dest, theme, onFastTravel),
                )}
            </svg>
            <div class=${hint.warn ? "board-hint board-hint--warn" : "board-hint"}>
                ${hint.text}
            </div>
            <div class="board-controls" @pointerdown=${(e) => e.stopPropagation()}>
                <button type="button" @click=${onZoomOut} title="Zoom out">−</button>
                <span class="meta-pill">${Math.round(ui.zoom * 100)}%</span>
                <button type="button" @click=${onZoomIn} title="Zoom in">+</button>
                <button type="button" @click=${onResetView}>Reset View</button>
            </div>
        </main>
    `;
};
