import { html } from "lit-html";

const DIFFICULTY_KNOB_KEYS = [
    "easy_mode",
    "extra_objective_token",
    "small_tile_stack",
    "tight_hand_limit",
    "starting_dev_card",
    "faster_clock",
];

const DEFAULT_KNOB_LABELS = {
    easy_mode: "Easy Mode",
    extra_objective_token: "Extra objective token",
    small_tile_stack: "Smaller tile stack (-6)",
    tight_hand_limit: "Tight hand limit",
    starting_dev_card: "Start with 1 dev card",
    faster_clock: "Faster clock (discard 2/round)",
};

const renderKnob = (key, draftConfig, theme, onUpdateDraft) => {
    const label = theme?.difficulty_knobs?.[key] ?? DEFAULT_KNOB_LABELS[key] ?? key;
    const handleChange = (event) => {
        onUpdateDraft({ [key]: event.target.checked });
    };
    return html`
        <label class="knob-label">
            <input
                type="checkbox"
                .checked=${Boolean(draftConfig[key])}
                @change=${handleChange}
            />
            <span>${label}</span>
        </label>
    `;
};

const renderConfigPanel = (draftConfig, theme, onUpdateDraft, onStartGame) => {
    const handlePlayerCount = (event) => {
        onUpdateDraft({ player_count: Number(event.target.value) });
    };
    const handleSeed = (event) => {
        onUpdateDraft({ seed: event.target.value });
    };
    const handleSubmit = (event) => {
        event.preventDefault();
        onStartGame();
    };
    return html`
        <div class="config-panel">
            <form class="config-form" @submit=${handleSubmit}>
                <div class="config-row">
                    <label class="config-field">
                        <span>Players</span>
                        <select
                            .value=${String(draftConfig.player_count)}
                            @change=${handlePlayerCount}
                        >
                            <option value="2">2 players</option>
                            <option value="3">3 players</option>
                            <option value="4">4 players</option>
                        </select>
                    </label>
                    <label class="config-field">
                        <span>Seed (optional)</span>
                        <input
                            type="text"
                            placeholder="Random"
                            .value=${draftConfig.seed}
                            @input=${handleSeed}
                        />
                    </label>
                    <button type="submit" class="btn-primary">Start New Game</button>
                </div>
                <div class="knobs-grid">
                    ${DIFFICULTY_KNOB_KEYS.map((key) =>
                        renderKnob(key, draftConfig, theme, onUpdateDraft),
                    )}
                </div>
            </form>
        </div>
    `;
};

/**
 * Render the top header bar and collapsible new-game configuration panel.
 * @param {object} options - Header view rendering props.
 * @param {object} options.game - Game store snapshot.
 * @param {object|null} options.theme - Active theme definition.
 * @param {object} options.ui - UI state snapshot.
 * @param {boolean} options.canUndo - Whether the undo stack is non-empty.
 * @param {function(): void} options.onToggleConfig - Config panel toggle handler.
 * @param {function(): void} options.onUndo - Undo button handler.
 * @param {function(object): void} options.onUpdateDraft - Draft config patch handler.
 * @param {function(): void} options.onStartGame - New-game submission handler.
 * @param {function(): void} [options.onAbandonGame] - Abandon current game handler.
 * @returns {object} lit-html template result.
 */
export const renderHeaderView = ({
    game,
    theme,
    ui,
    canUndo,
    onToggleConfig,
    onUndo,
    onUpdateDraft,
    onStartGame,
    onAbandonGame,
}) => {
    const state = game.state;
    const title = theme?.title ?? "Game";
    const isInProgress = Boolean(state) && state.phase !== "game_over";
    return html`
        <header class="app-header">
            <div class="header-bar">
                <div class="brand-group">
                    <h1 class="brand-title">${title}</h1>
                    ${
                        state
                            ? html`
                                  <span class="meta-pill">
                                      Round ${state.round_number}
                                  </span>
                                  <span class="meta-pill meta-pill--accent">
                                      ${theme?.phases?.[state.phase] ?? state.phase}
                                  </span>
                                  <span class="meta-pill">
                                      Tiles: ${state.board.length}
                                  </span>
                              `
                            : null
                    }
                </div>
                <div class="header-actions">
                    <button
                        type="button"
                        ?disabled=${!canUndo}
                        @click=${onUndo}
                        title="Undo last tile placement"
                    >
                        Undo
                    </button>
                    ${
                        isInProgress
                            ? html`
                                  <button
                                      type="button"
                                      class="btn-danger"
                                      @click=${onAbandonGame}
                                  >
                                      Abandon Game
                                  </button>
                              `
                            : html`
                                  <button type="button" @click=${onToggleConfig}>
                                      ${ui.configOpen ? "Close Setup" : "New Game"}
                                  </button>
                              `
                    }
                </div>
            </div>
            ${
                ui.configOpen
                    ? renderConfigPanel(ui.draftConfig, theme, onUpdateDraft, onStartGame)
                    : null
            }
        </header>
    `;
};
