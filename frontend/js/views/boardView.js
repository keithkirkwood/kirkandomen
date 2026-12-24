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

/**
 * Render the interactive pan/zoom SVG board viewport and legal placement slots.
 * @param {object} options - Board view rendering props.
 * @param {object} options.game - Game store snapshot.
 * @param {object} options.catalog - Tile metadata map keyed by tile_id.
 * @param {object|null} options.theme - Active theme definition.
 * @param {object} options.ui - UI state snapshot (selection, rotation, pan, zoom).
 * @param {boolean} options.isDragging - Whether the user is actively panning.
 * @param {function(PointerEvent): void} options.onPointerDown - Pan start handler.
 * @param {function(WheelEvent): void} options.onWheel - Scroll zoom handler.
 * @param {function(): void} options.onZoomIn - Zoom-in button handler.
 * @param {function(): void} options.onZoomOut - Zoom-out button handler.
 * @param {function(): void} options.onResetView - Viewport reset button handler.
 * @param {function((object|null)): void} options.onHoverCoord - Slot hover handler.
 * @param {function(number, number, number): void} options.onPlaceTile - Tile placement handler.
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
}) => {
    const state = game.state;
    const title = theme?.title ?? "Board";
    const offerLabel = theme?.terms?.tile_offer ?? "Offer";
    if (!state) {
        return html`
            <main class="board-viewport">
                <div class="board-hint">Loading ${title} board…</div>
            </main>
        `;
    }

    const offerOptions = game.legalPlacementsByOffer[ui.selectedOfferIndex] ?? [];
    const currentRotationSpots = uniqueCoordsForRotation(offerOptions, ui.rotation);
    const selectedTileId = state.tile_offer[ui.selectedOfferIndex];
    const selectedTileDef = selectedTileId ? catalog[selectedTileId] : null;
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

    const hintText =
        selectedTileDef && currentRotationSpots.length === 0 && otherOrientationCount > 0
            ? `Press R to rotate — ${otherOrientationCount} spots in other orientations`
            : selectedTileDef
              ? `Drag to pan · Scroll to zoom · R to rotate (${ui.rotation}°)`
              : `All ${offerLabel} tiles placed`;
    const hintClass =
        currentRotationSpots.length === 0 && otherOrientationCount > 0
            ? "board-hint board-hint--warn"
            : "board-hint";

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
                        rotation: ui.rotation,
                        hoveredCoord: ui.hoveredCoord,
                        theme,
                        onHover: onHoverCoord,
                        onPlace: onPlaceTile,
                    }),
                )}
            </svg>
            <div class=${hintClass}>${hintText}</div>
            <div class="board-controls" @pointerdown=${(e) => e.stopPropagation()}>
                <button type="button" @click=${onZoomOut} title="Zoom out">−</button>
                <span class="meta-pill">${Math.round(ui.zoom * 100)}%</span>
                <button type="button" @click=${onZoomIn} title="Zoom in">+</button>
                <button type="button" @click=${onResetView}>Reset View</button>
            </div>
        </main>
    `;
};
