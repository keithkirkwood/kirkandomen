import { html } from "lit-html";
import {
    playerColorHex,
    renderBlackMeepleIcon,
    renderTileGraphic,
} from "./tileSvg.js";

const RESOURCE_ORDER = ["lumber", "brick", "wool", "grain", "ore"];
const DIE_RESOURCE_MAP = {
    1: "lumber",
    2: "brick",
    3: "wool",
    4: "grain",
    5: "ore",
    6: null,
};

const capitalize = (text) =>
    text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : "";

const resourceLabel = (key, theme) => theme?.resources?.[key] ?? capitalize(key);

const hexLabel = (key, theme) => theme?.hexes?.[key] ?? capitalize(key);

const countByValue = (items) =>
    items.reduce((acc, item) => ({ ...acc, [item]: (acc[item] ?? 0) + 1 }), {});

const offerSlotLabel = (idx, total, terms) => {
    if (idx === 0) {
        return terms?.newest_slot ?? "Newest";
    }
    if (idx === total - 1) {
        return terms?.oldest_slot ?? "Oldest";
    }
    return "";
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

const renderRobberRollPill = (state, theme) => {
    const roll = state.last_robber_roll;
    if (!roll) {
        return null;
    }
    const dieLabel = theme?.terms?.robber_die ?? "Robber Die";
    const actionLabel = theme?.robber_actions?.[roll.action] ?? capitalize(roll.action);
    return html`
        <span class="meta-pill">
            ${dieLabel}: ${roll.die_value} (${actionLabel})
        </span>
    `;
};

const renderStartOfRoundSection = (state, theme, onAction) => {
    const terms = theme?.terms ?? {};
    const firstPlayer = state.players[state.first_player_index];
    return html`
        <section class="panel-section">
            <div class="section-header">
                <h2 class="section-title">
                    ${theme?.phases?.start_of_round ?? "Start of Round"}
                </h2>
                <span class="meta-pill">Round ${state.round_number}</span>
            </div>
            <p class="panel-copy">
                ${terms.first_player ?? "First"}:
                <strong>${firstPlayer?.name ?? "Player 1"}</strong>
            </p>
            <button
                type="button"
                class="btn-primary full-width"
                @click=${() => onAction("start_round")}
            >
                ${terms.start_round_button ?? "Roll Round Dice"}
            </button>
        </section>
    `;
};

const renderHazardSection = ({
    state,
    theme,
    legalActions,
    ui,
    onToggleDiscard,
    onAction,
}) => {
    const hazard = legalActions?.pending_hazard;
    if (!hazard) {
        return null;
    }
    const player = state.players[hazard.player_index];
    const terms = theme?.terms ?? {};

    if (hazard.pending_exhaustion_discard) {
        const needed = hazard.exhaustion_discard_count;
        const selected = ui.discardIndices;
        const canConfirm = selected.length === needed;
        const handleConfirm = () => {
            const resources = selected.map((idx) => player.resources[idx]);
            onAction("resolve_exhaustion_discard", {
                player_index: hazard.player_index,
                resources,
            });
        };
        return html`
            <section class="panel-section panel-section--warn">
                <div class="section-header">
                    <h2 class="section-title">${terms.exhausted ?? "Exhausted"}</h2>
                    ${renderRobberRollPill(state, theme)}
                </div>
                <p class="panel-copy">
                    <strong>${player.name}</strong> must discard ${needed}
                    card${needed === 1 ? "" : "s"} (${selected.length}/${needed}).
                </p>
                <div class="action-grid">
                    ${player.resources.map((res, idx) => {
                        const isPicked = selected.includes(idx);
                        return html`
                            <button
                                type="button"
                                class=${isPicked ? "btn-chip btn-chip--active" : "btn-chip"}
                                @click=${() => onToggleDiscard(idx, needed)}
                            >
                                ${resourceLabel(res, theme)}
                            </button>
                        `;
                    })}
                </div>
                <button
                    type="button"
                    class="btn-primary full-width"
                    ?disabled=${!canConfirm}
                    @click=${handleConfirm}
                >
                    Confirm Discard
                </button>
            </section>
        `;
    }

    return html`
        <section class="panel-section panel-section--warn">
            <div class="section-header">
                <h2 class="section-title">
                    ${theme?.phases?.robber_hazard ?? "Hazard"}
                </h2>
                ${renderRobberRollPill(state, theme)}
            </div>
            <p class="panel-copy">
                <strong>${player.name}</strong> is near the
                ${terms.robber ?? "Robber"} — discard 1 resource or take 1
                ${terms.fatigue ?? "Fatigue"}.
            </p>
            ${
                hazard.can_discard_resources.length > 0
                    ? html`
                          <div class="sub-label">Discard 1 Resource</div>
                          <div class="action-grid">
                              ${hazard.can_discard_resources.map(
                                  (res) => html`
                                      <button
                                          type="button"
                                          @click=${() =>
                                              onAction("resolve_hazard", {
                                                  player_index: hazard.player_index,
                                                  choice: "discard",
                                                  resource: res,
                                              })}
                                      >
                                          ${resourceLabel(res, theme)}
                                      </button>
                                  `,
                              )}
                          </div>
                      `
                    : null
            }
            <div class="sub-label">Take 1 ${terms.fatigue ?? "Fatigue"}</div>
            <div class="action-grid">
                ${hazard.fatigue_hexes.map(
                    (hexKey) => html`
                        <button
                            type="button"
                            @click=${() =>
                                onAction("resolve_hazard", {
                                    player_index: hazard.player_index,
                                    choice: "fatigue",
                                    hex_type: hexKey,
                                })}
                        >
                            ${hexLabel(hexKey, theme)}
                        </button>
                    `,
                )}
            </div>
        </section>
    `;
};

const renderRoundDiceSection = ({
    state,
    theme,
    legalActions,
    ui,
    onUi,
    onAction,
}) => {
    const dice = state.resource_dice ?? [];
    if (state.phase === "start_of_round" || (!dice.length && !state.last_robber_roll)) {
        return null;
    }
    const claimable = new Set(legalActions?.claimable_dice ?? []);
    const terms = theme?.terms ?? {};
    const inTurn = state.phase === "player_turns";
    const activePlayer = state.players[state.active_player_index];
    const hintText = !inTurn
        ? "Claim 1 free die during your turn"
        : claimable.size > 0
          ? "Click 1 to claim (free action)"
          : activePlayer?.claimed_resource_die_this_round
            ? "Claimed this round"
            : null;

    return html`
        <section class="panel-section">
            <div class="section-header">
                <h2 class="section-title">
                    ${terms.resource_dice ?? "Resource Dice"}
                </h2>
                ${renderRobberRollPill(state, theme)}
            </div>
            ${
                dice.length > 0
                    ? html`
                          <div class="dice-row">
                              ${dice.map((die) => {
                                  const isClaimed = die.claimed_by !== null;
                                  const canClick = claimable.has(die.die_id);
                                  const mapped = DIE_RESOURCE_MAP[die.value];
                                  const label = mapped
                                      ? resourceLabel(mapped, theme)
                                      : (terms.any_resource ?? "Any");
                                  const isWildOpen = ui.wildDieId === die.die_id;
                                  const chipClass = isClaimed
                                      ? "die-chip die-chip--claimed"
                                      : !inTurn
                                        ? "die-chip die-chip--preview"
                                        : isWildOpen
                                          ? "die-chip die-chip--selected"
                                          : "die-chip";
                                  const handleClick = () => {
                                      if (!canClick) {
                                          return;
                                      }
                                      if (mapped === null) {
                                          onUi({
                                              wildDieId: isWildOpen ? null : die.die_id,
                                          });
                                      } else {
                                          onAction("claim_die", { die_id: die.die_id });
                                      }
                                  };
                                  return html`
                                      <button
                                          type="button"
                                          class=${chipClass}
                                          ?disabled=${!canClick}
                                          @click=${handleClick}
                                      >
                                          <span class="die-face">${die.value}</span>
                                          <span class="die-label">${label}</span>
                                      </button>
                                  `;
                              })}
                          </div>
                          ${hintText ? html`<div class="dice-hint">${hintText}</div>` : null}
                      `
                    : null
            }
            ${
                ui.wildDieId
                    ? html`
                          <div class="action-grid wild-picker">
                              ${RESOURCE_ORDER.map(
                                  (res) => html`
                                      <button
                                          type="button"
                                          @click=${() =>
                                              onAction("claim_die", {
                                                  die_id: ui.wildDieId,
                                                  resource: res,
                                              })}
                                      >
                                          ${resourceLabel(res, theme)}
                                      </button>
                                  `,
                              )}
                          </div>
                      `
                    : null
            }
        </section>
    `;
};

const renderTurnSection = ({
    state,
    theme,
    legalActions,
    ui,
    onUi,
    onToggleDiscard,
    onAction,
}) => {
    const activePlayer = state.players[state.active_player_index];
    const terms = theme?.terms ?? {};
    const actions = legalActions ?? {};

    if (activePlayer.is_exhausted) {
        return html`
            <section class="panel-section panel-section--warn">
                <div class="section-header">
                    <h2 class="section-title">${activePlayer.name}</h2>
                    <span class="meta-pill">${terms.exhausted ?? "Exhausted"}</span>
                </div>
                <p class="panel-copy">
                    Spend your full turn to
                    ${terms.action_recover ?? "Recover"} 1 fallen meeple:
                </p>
                <div class="action-grid">
                    ${(actions.recover_hexes ?? []).map(
                        (hexKey) => html`
                            <button
                                type="button"
                                class="btn-primary"
                                @click=${() => onAction("recover", { hex_type: hexKey })}
                            >
                                ${hexLabel(hexKey, theme)}
                            </button>
                        `,
                    )}
                </div>
            </section>
        `;
    }

    const moveCount = actions.moves?.length ?? 0;
    const fastCount = actions.fast_travel?.length ?? 0;
    const excessRes = actions.excess_resources ?? 0;
    const canEndTurn =
        actions.can_end_turn && ui.discardIndices.length === excessRes;
    const handleEndTurn = () => {
        const discardResources = ui.discardIndices.map(
            (idx) => activePlayer.resources[idx],
        );
        onAction("end_turn", { discard_resources: discardResources });
    };
    const yieldCounts = countByValue(actions.channel_yield ?? []);
    const yieldSummary = Object.entries(yieldCounts)
        .map(([res, count]) => `${resourceLabel(res, theme)} ×${count}`)
        .join(", ");

    return html`
        <section class="panel-section">
            <div class="section-header">
                <h2 class="section-title">${activePlayer.name}</h2>
                <span class="meta-pill meta-pill--accent">
                    Actions: ${state.actions_remaining} / 2
                </span>
            </div>
            <div class="sub-block">
                <div class="sub-label">Actions</div>
                <div class="action-grid">
                    <button
                        type="button"
                        class=${ui.boardMode === "move" ? "btn-chip--active" : ""}
                        ?disabled=${moveCount === 0}
                        @click=${() =>
                            onUi({
                                boardMode: ui.boardMode === "move" ? "none" : "move",
                            })}
                    >
                        ${terms.action_move ?? "Move"} (${moveCount})
                    </button>
                    ${
                        fastCount > 0
                            ? html`
                                  <button
                                      type="button"
                                      class=${ui.boardMode === "fast_travel"
                                          ? "btn-chip--active"
                                          : ""}
                                      @click=${() =>
                                          onUi({
                                              boardMode:
                                                  ui.boardMode === "fast_travel"
                                                      ? "none"
                                                      : "fast_travel",
                                          })}
                                  >
                                      ${terms.action_fast_travel ?? "Fast Travel"}
                                      (${fastCount})
                                  </button>
                              `
                            : null
                    }
                    ${
                        actions.can_channel
                            ? html`
                                  <button
                                      type="button"
                                      title=${yieldSummary}
                                      @click=${() => onAction("channel")}
                                  >
                                      ${terms.action_channel ?? "Channel"}
                                      ${yieldSummary ? `(+${yieldSummary})` : ""}
                                  </button>
                              `
                            : null
                    }
                </div>
                ${
                    (actions.forage_options ?? []).length > 0
                        ? html`
                              <div class="sub-label">
                                  ${terms.action_forage ?? "Forage"}
                              </div>
                              <div class="action-grid">
                                  ${actions.forage_options.map(
                                      (res) => html`
                                          <button
                                              type="button"
                                              @click=${() =>
                                                  onAction("forage", { resource: res })}
                                          >
                                              +${resourceLabel(res, theme)}
                                          </button>
                                      `,
                                  )}
                              </div>
                          `
                        : null
                }
                ${
                    (actions.mend_hexes ?? []).length > 0
                        ? html`
                              <div class="sub-label">
                                  ${terms.action_mend ?? "Mend"}
                              </div>
                              <div class="action-grid">
                                  ${actions.mend_hexes.map(
                                      (hexKey) => html`
                                          <button
                                              type="button"
                                              @click=${() =>
                                                  onAction("mend", { hex_type: hexKey })}
                                          >
                                              ${hexLabel(hexKey, theme)}
                                          </button>
                                      `,
                                  )}
                              </div>
                          `
                        : null
                }
                ${
                    (actions.trade_allies ?? []).length > 0
                        ? html`
                              <div class="sub-label">
                                  ${terms.action_trade ?? "Trade"}
                              </div>
                              <button
                                  type="button"
                                  class=${ui.tradeOpen ? "btn-chip--active" : ""}
                                  @click=${() => onUi({ tradeOpen: !ui.tradeOpen })}
                              >
                                  ${ui.tradeOpen ? "Close Trade" : "Give 1 Resource"}
                              </button>
                              ${
                                  ui.tradeOpen
                                      ? html`
                                            <div class="action-grid wild-picker">
                                                ${actions.trade_allies.flatMap(
                                                    (allyIdx) =>
                                                        [...new Set(activePlayer.resources)].map(
                                                            (res) => html`
                                                                <button
                                                                    type="button"
                                                                    @click=${() =>
                                                                        onAction("trade", {
                                                                            target_player_index:
                                                                                allyIdx,
                                                                            resource: res,
                                                                            direction:
                                                                                "give",
                                                                        })}
                                                                >
                                                                    ${resourceLabel(res, theme)}
                                                                    →
                                                                    ${state.players[allyIdx].name}
                                                                </button>
                                                            `,
                                                        ),
                                                )}
                                            </div>
                                        `
                                      : null
                              }
                          `
                        : null
                }
            </div>
            ${
                excessRes > 0
                    ? html`
                          <div class="sub-block">
                              <div class="sub-label">
                                  Discard ${excessRes} to meet hand limit
                                  (${ui.discardIndices.length}/${excessRes})
                              </div>
                              <div class="action-grid">
                                  ${activePlayer.resources.map((res, idx) => {
                                      const isPicked = ui.discardIndices.includes(idx);
                                      return html`
                                          <button
                                              type="button"
                                              class=${isPicked
                                                  ? "btn-chip btn-chip--active"
                                                  : "btn-chip"}
                                              @click=${() =>
                                                  onToggleDiscard(idx, excessRes)}
                                          >
                                              ${resourceLabel(res, theme)}
                                          </button>
                                      `;
                                  })}
                              </div>
                          </div>
                      `
                    : null
            }
            <button
                type="button"
                class="btn-primary full-width end-turn-btn"
                ?disabled=${!canEndTurn}
                @click=${handleEndTurn}
            >
                ${terms.action_end_turn ?? "End Turn"}
            </button>
        </section>
    `;
};

const renderGameOverSection = (state, theme, onNewGame) => {
    const terms = theme?.terms ?? {};
    const title =
        state.outcome === "victory"
            ? (terms.victory_title ?? "Victory")
            : (terms.defeat_title ?? "Defeat");
    return html`
        <section class="panel-section panel-section--warn">
            <h2 class="section-title">${title}</h2>
            <button type="button" class="btn-primary full-width" @click=${onNewGame}>
                Start New Game
            </button>
        </section>
    `;
};

const renderOfferCard = ({
    tileId,
    idx,
    total,
    catalog,
    theme,
    isExploring,
    selectedIndex,
    tileRotation,
    legalOptions,
    onSelect,
}) => {
    const isSelected = isExploring && idx === selectedIndex;
    const tileDef = catalog[tileId];
    const spotCount = countUniqueCoords(legalOptions);
    const slotLabel = offerSlotLabel(idx, total, theme?.terms);
    const handleClick = () => {
        if (isExploring) {
            onSelect(idx);
        }
    };
    return html`
        <button
            type="button"
            class=${isSelected ? "horizon-card horizon-card--selected" : "horizon-card"}
            ?disabled=${!isExploring}
            @click=${handleClick}
        >
            <span
                class="horizon-label"
                aria-hidden=${slotLabel === "" ? "true" : "false"}
            >
                ${slotLabel || "\u00a0"}
            </span>
            <svg class="horizon-svg" viewBox="0 0 100 100">
                ${renderTileGraphic(tileDef, tileRotation, theme)}
            </svg>
            ${
                isExploring
                    ? html`<span class="horizon-meta">${spotCount} spots</span>`
                    : null
            }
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
    const isExploring = state.phase === "exploration";
    const activePlayer = state.players[state.active_player_index];
    const selectedTileId = isExploring ? state.tile_offer[ui.selectedOfferIndex] : null;
    const selectedTileDef = selectedTileId ? catalog[selectedTileId] : null;
    const selectedOptions = isExploring
        ? (legalByOffer[ui.selectedOfferIndex] ?? [])
        : [];
    const selectedRotation =
        ui.offerRotations?.[ui.selectedOfferIndex] ?? ui.rotation ?? 0;
    const currentRotationCount = selectedOptions.filter(
        (opt) => opt.rotation === selectedRotation,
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
            ${
                isExploring
                    ? html`
                          <p class="panel-copy">
                              <strong>${activePlayer.name}</strong> places 1 tile
                              (${state.exploration_placed_count}/${state.players.length})
                          </p>
                      `
                    : null
            }
            <div class="horizon-grid">
                ${state.tile_offer.map((tileId, idx) =>
                    renderOfferCard({
                        tileId,
                        idx,
                        total: state.tile_offer.length,
                        catalog,
                        theme,
                        isExploring,
                        selectedIndex: ui.selectedOfferIndex,
                        tileRotation:
                            ui.offerRotations?.[idx] ??
                            (idx === ui.selectedOfferIndex ? (ui.rotation ?? 0) : 0),
                        legalOptions: legalByOffer[idx] ?? [],
                        onSelect: onSelectOffer,
                    }),
                )}
            </div>
            ${
                isExploring
                    ? html`
                          <div class="horizon-controls">
                              <button type="button" @click=${onRotate}>
                                  Rotate (R)
                              </button>
                          </div>
                          ${
                              selectedTileDef
                                  ? html`
                                        <div class="selected-summary">
                                            <strong>${selectedTileDef.name}</strong>
                                            <span>
                                                ${currentRotationCount} legal
                                                ${currentRotationCount === 1
                                                    ? "spot"
                                                    : "spots"}
                                            </span>
                                            ${
                                                triggerLabel
                                                    ? html`
                                                          <span class="omen-tag">
                                                              ${terms.spawns_encounter_prefix ??
                                                              "Spawns"}
                                                              ${terms.encounter ??
                                                              "Encounter"}
                                                              (${triggerLabel})
                                                          </span>
                                                      `
                                                    : null
                                            }
                                        </div>
                                    `
                                  : null
                          }
                      `
                    : null
            }
        </section>
    `;
};

const renderObjectiveSection = (state, theme) => {
    const terms = theme?.terms ?? {};
    const count = state.objective_tokens.length;
    const unitLabel =
        count === 1
            ? (terms.objective_unit ?? "Token")
            : (terms.objective_units_plural ?? "Tokens");
    return html`
        <section class="panel-section">
            <div class="section-header">
                <h2 class="section-title">
                    ${terms.objective_display ?? "Objective Display"}
                </h2>
                <span class="meta-pill">${count} ${unitLabel}</span>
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

const renderPlayerCard = (player, idx, state, theme) => {
    const isActive = idx === state.active_player_index;
    const isFirst = idx === state.first_player_index;
    const dotColor = playerColorHex(player.color, theme);
    const vpInfo = theme?.vp_cards?.[player.vp_card] ?? {};
    const roleName = vpInfo.role ?? capitalize(player.vp_card);
    const homeName = vpInfo.home ?? "Home";
    const terms = theme?.terms ?? {};
    const resCounts = countByValue(player.resources);
    const resEntries = Object.entries(resCounts);

    return html`
        <div class=${isActive ? "player-card player-card--active" : "player-card"}>
            <div class="player-header">
                <span class="color-dot" style="background: ${dotColor};"></span>
                <span class="player-name">${player.name}</span>
                ${isFirst
                    ? html`<span class="meta-pill">${terms.first_player ?? "First"}</span>`
                    : null}
                ${player.is_exhausted
                    ? html`<span class="meta-pill meta-pill--warn">
                          ${terms.exhausted ?? "Exhausted"}
                      </span>`
                    : null}
                ${isActive ? html`<span class="meta-pill meta-pill--accent">Turn</span>` : null}
            </div>
            <div class="player-role">
                ${roleName} — <em>${homeName}</em> ·
                ${terms.reserve_label ?? "Reserve"}: ${player.reserve_meeples}
            </div>
            <div class="holdings-list">
                ${player.hexes.map(
                    (hexState) => html`
                        <span class="holding-chip">
                            ${hexLabel(hexState.hex_type, theme)}:
                            ${hexState.standing_meeples}↑
                            ${hexState.fatigued_meeples > 0
                                ? ` ${hexState.fatigued_meeples}↓`
                                : ""}
                        </span>
                    `,
                )}
            </div>
            ${
                resEntries.length > 0
                    ? html`
                          <div class="holdings-list">
                              ${resEntries.map(
                                  ([res, count]) => html`
                                      <span class="resource-chip">
                                          ${resourceLabel(res, theme)} ×${count}
                                      </span>
                                  `,
                              )}
                          </div>
                      `
                    : null
            }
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
 * Render the right-hand game sidebar with phase actions, dice, offer, and players.
 * @param {object} props View properties and event callbacks.
 * @param {object} props.game Current game store snapshot.
 * @param {Record<string, object>} props.catalog Tile definitions keyed by tile_id.
 * @param {object|null} props.theme Active theme definition.
 * @param {object} props.ui Current UI store snapshot.
 * @param {() => void} props.onRetry Retry callback after an error.
 * @param {(index: number) => void} props.onSelectOffer Offer tile selection callback.
 * @param {() => void} props.onRotate Rotate selected tile callback.
 * @param {(action: string, params?: object) => void} props.onAction Generic game action callback.
 * @param {(patch: object) => void} props.onUi Partial UI update callback.
 * @param {(index: number, maxCount: number) => void} props.onToggleDiscard Toggle discard index callback.
 * @param {() => void} props.onNewGame Start new game callback.
 * @param {() => void} [props.onOpenConfig] Open New Game setup panel callback.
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
    onAction,
    onUi,
    onToggleDiscard,
    onNewGame,
    onOpenConfig,
}) => {
    const state = game.state;
    const terms = theme?.terms ?? {};
    return html`
        <aside class="sidebar">
            ${renderStatusBanner(game, onRetry)}
            ${
                state
                    ? html`
                          ${state.phase === "start_of_round"
                              ? renderStartOfRoundSection(state, theme, onAction)
                              : null}
                          ${state.phase === "robber_hazard"
                              ? renderHazardSection({
                                    state,
                                    theme,
                                    legalActions: game.legalActions,
                                    ui,
                                    onToggleDiscard,
                                    onAction,
                                })
                              : null}
                          ${state.phase === "player_turns"
                              ? renderTurnSection({
                                    state,
                                    theme,
                                    legalActions: game.legalActions,
                                    ui,
                                    onUi,
                                    onToggleDiscard,
                                    onAction,
                                })
                              : null}
                          ${state.phase === "game_over"
                              ? renderGameOverSection(state, theme, onNewGame)
                              : null}
                          ${renderRoundDiceSection({
                              state,
                              theme,
                              legalActions: game.legalActions,
                              ui,
                              onUi,
                              onAction,
                          })}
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
                                      renderPlayerCard(player, idx, state, theme),
                                  )}
                              </div>
                          </section>
                      `
                    : game.status !== "loading" && game.status !== "error"
                      ? html`
                            <section class="panel-section">
                                <h2 class="section-title">No Active Game</h2>
                                <p class="panel-copy">
                                    Click New Game to pick player count and difficulty
                                    options.
                                </p>
                                <button
                                    type="button"
                                    class="btn-primary full-width"
                                    @click=${onOpenConfig}
                                >
                                    New Game
                                </button>
                            </section>
                        `
                      : null
            }
        </aside>
    `;
};
