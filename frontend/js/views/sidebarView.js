import { html } from "lit-html";
import {
    playerColorHex,
    renderBlackMeepleIcon,
    renderTileGraphic,
} from "./tileSvg.js";

const capitalize = (text) =>
    text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : "";

const offerSlotLabel = (idx, total, terms) => {
    if (idx === 0) {
        return terms?.newest_slot ?? "Newest";
    }
    if (idx === total - 1) {
        return terms?.oldest_slot ?? "Oldest";
    }
    return terms?.middle_slot ?? "Middle";
};

const countUniqueCoords = (options) =>
    new Set(options.map((item) => `${item.x},${item.y}`)).size;

const renderStatusBanner = (game, onRetry) => {
    if (game.status === "loading") {
        return html`
            <div class="status-banner status-banner--loading">
                <span>Syncing game state…</span>
            </div>
        `;
    }
    if (game.status === "error") {
        return html`
            <div class="status-banner status-banner--error">
                <span>${game.error}</span>
                <button type="button" @click=${onRetry}>Retry</button>
            </div>
        `;
    }
    return null;
};

const renderOfferCard = ({
    tileId,
    idx,
    total,
    catalog,
    theme,
    selectedIndex,
    rotation,
    legalOptions,
    onSelect,
}) => {
    const isSelected = idx === selectedIndex;
    const tileDef = catalog[tileId];
    const displayRotation = isSelected ? rotation : 0;
    const spotCount = countUniqueCoords(legalOptions);
    const handleClick = () => onSelect(idx);
    return html`
        <button
            type="button"
            class=${isSelected ? "horizon-card horizon-card--selected" : "horizon-card"}
            @click=${handleClick}
        >
            <span class="horizon-label">${offerSlotLabel(idx, total, theme?.terms)}</span>
            <svg class="horizon-svg" viewBox="0 0 100 100">
                ${renderTileGraphic(tileDef, displayRotation, theme)}
            </svg>
            <span class="horizon-meta">${spotCount} spots</span>
        </button>
    `;
};

const renderOfferSection = ({
    state,
    catalog,
    theme,
    legalByOffer,
    ui,
    onSelectOffer,
    onRotate,
}) => {
    const terms = theme?.terms ?? {};
    const selectedTileId = state.tile_offer[ui.selectedOfferIndex];
    const selectedTileDef = selectedTileId ? catalog[selectedTileId] : null;
    const selectedOptions = legalByOffer[ui.selectedOfferIndex] ?? [];
    const currentRotationCount = selectedOptions.filter(
        (opt) => opt.rotation === ui.rotation,
    ).length;
    const triggerKey = selectedTileDef?.encounter_trigger;
    const triggerLabel = triggerKey
        ? (theme?.encounter_triggers?.[triggerKey] ?? capitalize(triggerKey))
        : null;

    return html`
        <section class="panel-section">
            <div class="section-header">
                <h2 class="section-title">${terms.tile_offer ?? "Tile Offer"}</h2>
                <span class="meta-pill">
                    ${terms.tile_stack_short ?? "Stack"}: ${state.tile_stack.length}
                </span>
            </div>
            <div class="horizon-grid">
                ${state.tile_offer.map((tileId, idx) =>
                    renderOfferCard({
                        tileId,
                        idx,
                        total: state.tile_offer.length,
                        catalog,
                        theme,
                        selectedIndex: ui.selectedOfferIndex,
                        rotation: ui.rotation,
                        legalOptions: legalByOffer[idx] ?? [],
                        onSelect: onSelectOffer,
                    }),
                )}
            </div>
            <div class="horizon-controls">
                <button type="button" @click=${onRotate}>Rotate 90° (R)</button>
                <span class="meta-pill">${ui.rotation}°</span>
            </div>
            ${
                selectedTileDef
                    ? html`
                          <div class="selected-summary">
                              <strong>${selectedTileDef.name}</strong>
                              <span>
                                  ${currentRotationCount} legal spots at
                                  ${ui.rotation}°
                              </span>
                              ${
                                  triggerLabel
                                      ? html`
                                            <span class="omen-tag">
                                                ${terms.spawns_encounter_prefix ?? "Spawns"}
                                                ${terms.encounter ?? "Encounter"}
                                                (${triggerLabel})
                                            </span>
                                        `
                                      : null
                              }
                          </div>
                      `
                    : null
            }
        </section>
    `;
};

const renderObjectiveSection = (state, theme) => {
    const terms = theme?.terms ?? {};
    return html`
        <section class="panel-section">
            <div class="section-header">
                <h2 class="section-title">
                    ${terms.objective_display ?? "Objective Display"}
                </h2>
                <span class="meta-pill">
                    ${state.objective_tokens.length} ${terms.objective_unit ?? "Tokens"}
                </span>
            </div>
            <div class="loch-row">
                ${state.objective_tokens.map(
                    () => html`
                        <div
                            class="host-token"
                            title=${terms.objective_sealed_tooltip ?? "Sealed token"}
                        >
                            ${renderBlackMeepleIcon()}
                            <span>${terms.objective_sealed ?? "Sealed"}</span>
                        </div>
                    `,
                )}
            </div>
        </section>
    `;
};

const renderPlayerCard = (player, idx, activePlayerIndex, theme) => {
    const isActive = idx === activePlayerIndex;
    const dotColor = playerColorHex(player.color, theme);
    const vpInfo = theme?.vp_cards?.[player.vp_card] ?? {};
    const roleName = vpInfo.role ?? capitalize(player.vp_card);
    const homeName = vpInfo.home ?? "Home";
    const terms = theme?.terms ?? {};
    return html`
        <div class=${isActive ? "player-card player-card--active" : "player-card"}>
            <div class="player-header">
                <span class="color-dot" style="background: ${dotColor};"></span>
                <span class="player-name">${player.name}</span>
                ${isActive ? html`<span class="meta-pill">Turn</span>` : null}
            </div>
            <div class="player-role">
                ${roleName} — <em>${homeName}</em> ·
                ${terms.reserve_label ?? "Reserve"}: ${player.reserve_meeples}
            </div>
            <div class="holdings-list">
                ${player.hexes.map(
                    (hexState) => html`
                        <span class="holding-chip">
                            ${theme?.hexes?.[hexState.hex_type] ?? capitalize(hexState.hex_type)}:
                            ${hexState.standing_meeples}↑
                        </span>
                    `,
                )}
            </div>
            ${
                player.dev_cards.length > 0
                    ? html`
                          <div class="charm-row">
                              ${terms.dev_cards_plural ?? "Dev Cards"}:
                              ${player.dev_cards
                                  .map(
                                      (card) =>
                                          theme?.dev_cards?.[card] ?? capitalize(card),
                                  )
                                  .join(", ")}
                          </div>
                      `
                    : null
            }
        </div>
    `;
};

/**
 * Render the sidebar with status banners, offer row, objectives, and players.
 * @param {object} options - Sidebar view rendering props.
 * @param {object} options.game - Game store snapshot.
 * @param {object} options.catalog - Tile metadata map keyed by tile_id.
 * @param {object|null} options.theme - Active theme definition.
 * @param {object} options.ui - UI state snapshot.
 * @param {function(): void} options.onRetry - Retry button handler for error state.
 * @param {function(number): void} options.onSelectOffer - Offer tile selection handler.
 * @param {function(): void} options.onRotate - Rotate button handler.
 * @returns {object} lit-html template result.
 */
export const renderSidebarView = ({
    game,
    catalog,
    theme,
    ui,
    onRetry,
    onSelectOffer,
    onRotate,
}) => {
    const state = game.state;
    const terms = theme?.terms ?? {};
    return html`
        <aside class="sidebar">
            ${renderStatusBanner(game, onRetry)}
            ${
                state
                    ? html`
                          ${renderOfferSection({
                              state,
                              catalog,
                              theme,
                              legalByOffer: game.legalPlacementsByOffer,
                              ui,
                              onSelectOffer,
                              onRotate,
                          })}
                          ${renderObjectiveSection(state, theme)}
                          <section class="panel-section">
                              <div class="section-header">
                                  <h2 class="section-title">
                                      ${terms.players_section ?? "Players"}
                                  </h2>
                                  <span class="meta-pill">
                                      ${terms.encounters_plural ?? "Tokens"} left:
                                      ${state.encounter_pool.length}
                                  </span>
                              </div>
                              <div class="players-list">
                                  ${state.players.map((player, idx) =>
                                      renderPlayerCard(
                                          player,
                                          idx,
                                          state.active_player_index,
                                          theme,
                                      ),
                                  )}
                              </div>
                          </section>
                      `
                    : null
            }
        </aside>
    `;
};
