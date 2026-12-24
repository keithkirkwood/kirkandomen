import { atom } from "nanostores";

const STORAGE_KEY = "boardgame_state_v4";

const DEFAULT_DRAFT_CONFIG = {
    player_count: 2,
    seed: "",
    easy_mode: false,
    extra_objective_token: false,
    small_tile_stack: false,
    tight_hand_limit: false,
    starting_dev_card: false,
    faster_clock: false,
};

const TRANSIENT_UI_RESET = {
    boardMode: "none",
    wildDieId: null,
    tradeOpen: false,
    discardIndices: [],
    hoveredCoord: null,
};

export const $catalog = atom({});

export const $theme = atom(null);

export const $game = atom({
    status: "idle",
    state: null,
    legalPlacementsByOffer: [],
    legalActions: null,
    error: null,
});

export const $history = atom([]);

export const $ui = atom({
    selectedOfferIndex: 0,
    offerRotations: [0, 0, 0],
    rotation: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    configOpen: false,
    draftConfig: { ...DEFAULT_DRAFT_CONFIG },
    ...TRANSIENT_UI_RESET,
});

const getOfferRotation = (ui, index) =>
    ui.offerRotations?.[index] ??
    (index === ui.selectedOfferIndex ? (ui.rotation ?? 0) : 0);

const computeNextOfferRotations = ({ prevState, nextState, ui, options }) => {
    const prevOffer = prevState?.tile_offer ?? [];
    const nextOffer = nextState?.tile_offer ?? [];
    const current = Array.from({ length: prevOffer.length }, (_, idx) =>
        getOfferRotation(ui, idx),
    );
    if (options.placedOfferIndex !== undefined) {
        const remaining = current.filter((_, idx) => idx !== options.placedOfferIndex);
        if (nextOffer.length === prevOffer.length) {
            return [0, ...remaining];
        }
        return remaining.slice(0, nextOffer.length);
    }
    if (
        prevState?.phase === "player_turns" &&
        nextState?.phase === "start_of_round"
    ) {
        const discardCount = prevState?.config?.faster_clock ? 2 : 1;
        const kept =
            discardCount < current.length
                ? current.slice(0, current.length - discardCount)
                : [];
        const drawnCount = Math.max(0, nextOffer.length - kept.length);
        return [...Array(drawnCount).fill(0), ...kept].slice(0, nextOffer.length);
    }
    if (current.length === nextOffer.length) {
        return current;
    }
    return Array.from({ length: nextOffer.length }, (_, idx) => current[idx] ?? 0);
};

const readSavedSnapshot = () => {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return null;
        }
        const parsed = JSON.parse(raw);
        if (
            !parsed?.state?.board ||
            !Array.isArray(parsed?.legalPlacementsByOffer) ||
            !parsed?.legalActions
        ) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
};

const writeSavedSnapshot = (snapshot) => {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
        // Ignore storage quota or private-mode errors.
    }
};

const clearSavedSnapshot = () => {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        // Ignore storage quota or private-mode errors.
    }
};

const toSnapshot = (response) => ({
    state: response.state,
    legalPlacementsByOffer: response.legal_placements_by_offer ?? [],
    legalActions: response.legal_actions ?? null,
});

/**
 * Load a previously saved game snapshot from localStorage, if valid.
 * @returns {object|null} Saved snapshot or null when unavailable/invalid.
 */
export const loadSavedGame = () => readSavedSnapshot();

/**
 * Store the tile catalog map in the `$catalog` atom.
 * @param {Record<string, object>} tiles Tile definitions keyed by tile_id.
 */
export const setCatalog = (tiles) => {
    $catalog.set(tiles ?? {});
};

/**
 * Store the active theme definition in the `$theme` atom.
 * @param {object|null} theme Theme pack object or null.
 */
export const setTheme = (theme) => {
    $theme.set(theme ?? null);
};

/**
 * Mark the `$game` store as loading while preserving existing state.
 */
export const setGameLoading = () => {
    $game.set({ ...$game.get(), status: "loading", error: null });
};

/**
 * Mark the `$game` store as idle while preserving existing state.
 */
export const setGameIdle = () => {
    $game.set({ ...$game.get(), status: "idle", error: null });
};

/**
 * Clear the saved game from storage and return to the idle welcome screen.
 */
export const abandonGame = () => {
    clearSavedSnapshot();
    $history.set([]);
    $game.set({
        status: "idle",
        state: null,
        legalPlacementsByOffer: [],
        legalActions: null,
        error: null,
    });
    const ui = $ui.get();
    $ui.set({
        ...ui,
        selectedOfferIndex: 0,
        offerRotations: [0, 0, 0],
        rotation: 0,
        zoom: 1,
        panX: 0,
        panY: 0,
        configOpen: false,
        ...TRANSIENT_UI_RESET,
    });
};

/**
 * Record an error message in the `$game` store.
 * @param {string} message Human-readable error message.
 */
export const setGameError = (message) => {
    $game.set({
        ...$game.get(),
        status: "error",
        error: message ?? "Unexpected error",
    });
};

/**
 * Replace current game state with a new game response and reset UI/history.
 * @param {object} response API response from `/api/game/new`.
 */
export const applyNewGameResponse = (response) => {
    const snapshot = toSnapshot(response);
    $history.set([]);
    $game.set({
        status: "success",
        ...snapshot,
        error: null,
    });
    const ui = $ui.get();
    $ui.set({
        ...ui,
        selectedOfferIndex: 0,
        offerRotations: [0, 0, 0],
        rotation: 0,
        zoom: 1,
        panX: 0,
        panY: 0,
        configOpen: false,
        ...TRANSIENT_UI_RESET,
    });
    writeSavedSnapshot({ ...snapshot, offerRotations: [0, 0, 0] });
};

/**
 * Push the current snapshot onto undo history and apply an action response.
 * @param {object} response API response containing updated state and legal actions.
 * @param {object} [options] Optional transition context.
 * @param {number} [options.placedOfferIndex] Offer index placed, if any.
 */
export const applyMoveResponse = (response, options = {}) => {
    const current = $game.get();
    const ui = $ui.get();
    const prevOfferRotations = [...(ui.offerRotations ?? [0, 0, 0])];
    if (current.state) {
        const previousSnapshot = {
            state: current.state,
            legalPlacementsByOffer: current.legalPlacementsByOffer,
            legalActions: current.legalActions,
            offerRotations: prevOfferRotations,
        };
        $history.set([...$history.get(), previousSnapshot]);
    }
    const nextSnapshot = toSnapshot(response);
    $game.set({
        status: "success",
        ...nextSnapshot,
        error: null,
    });
    const offerLength = nextSnapshot.state?.tile_offer?.length ?? 0;
    const clampedIndex =
        offerLength > 0 ? Math.min(ui.selectedOfferIndex, offerLength - 1) : 0;
    const nextOfferRotations = computeNextOfferRotations({
        prevState: current.state,
        nextState: nextSnapshot.state,
        ui,
        options,
    });
    $ui.set({
        ...ui,
        selectedOfferIndex: clampedIndex,
        offerRotations: nextOfferRotations,
        rotation: nextOfferRotations[clampedIndex] ?? 0,
        ...TRANSIENT_UI_RESET,
    });
    writeSavedSnapshot({ ...nextSnapshot, offerRotations: nextOfferRotations });
};

/**
 * Restore a saved game snapshot into the `$game` store.
 * @param {object} snapshot Saved snapshot loaded from localStorage.
 */
export const restoreSavedGame = (snapshot) => {
    $history.set([]);
    $game.set({
        status: "success",
        state: snapshot.state,
        legalPlacementsByOffer: snapshot.legalPlacementsByOffer,
        legalActions: snapshot.legalActions,
        error: null,
    });
    const offerRotations = Array.isArray(snapshot.offerRotations)
        ? snapshot.offerRotations
        : [0, 0, 0];
    const ui = $ui.get();
    $ui.set({
        ...ui,
        offerRotations,
        rotation: offerRotations[ui.selectedOfferIndex] ?? 0,
    });
};

/**
 * Pop the most recent snapshot from history and restore it as active state.
 */
export const undoLastMove = () => {
    const history = $history.get();
    if (history.length === 0) {
        return;
    }
    const previousSnapshot = history[history.length - 1];
    $history.set(history.slice(0, -1));
    $game.set({
        status: "success",
        state: previousSnapshot.state,
        legalPlacementsByOffer: previousSnapshot.legalPlacementsByOffer,
        legalActions: previousSnapshot.legalActions,
        error: null,
    });
    const ui = $ui.get();
    const offerRotations = Array.isArray(previousSnapshot.offerRotations)
        ? previousSnapshot.offerRotations
        : [0, 0, 0];
    const offerLength = previousSnapshot.state?.tile_offer?.length ?? 0;
    const clampedIndex =
        offerLength > 0 ? Math.min(ui.selectedOfferIndex, offerLength - 1) : 0;
    $ui.set({
        ...ui,
        selectedOfferIndex: clampedIndex,
        offerRotations,
        rotation: offerRotations[clampedIndex] ?? 0,
        ...TRANSIENT_UI_RESET,
    });
    writeSavedSnapshot({ ...previousSnapshot, offerRotations });
};

/**
 * Merge a partial update into the `$ui` store.
 * @param {object} patch Partial UI state fields to update.
 */
export const updateUi = (patch) => {
    $ui.set({ ...$ui.get(), ...patch });
};

/**
 * Toggle a card index inside the active discard selection.
 * @param {number} index Hand array index to toggle.
 * @param {number} maxCount Maximum number of cards allowed in the selection.
 */
export const toggleDiscardIndex = (index, maxCount) => {
    const current = $ui.get().discardIndices;
    if (current.includes(index)) {
        updateUi({ discardIndices: current.filter((item) => item !== index) });
        return;
    }
    if (current.length >= maxCount) {
        return;
    }
    updateUi({ discardIndices: [...current, index] });
};

/**
 * Merge a partial update into the New Game draft configuration.
 * @param {object} patch Draft config fields to update.
 */
export const updateDraftConfig = (patch) => {
    const ui = $ui.get();
    $ui.set({
        ...ui,
        draftConfig: { ...ui.draftConfig, ...patch },
    });
};

/**
 * Select an offer tile slot and sync `rotation` to that slot's saved orientation.
 * @param {number} index Offer row index to select.
 */
export const selectOfferIndex = (index) => {
    const ui = $ui.get();
    updateUi({
        selectedOfferIndex: index,
        rotation: getOfferRotation(ui, index),
        hoveredCoord: null,
    });
};

/**
 * Rotate the currently selected offer tile 90 degrees clockwise.
 */
export const rotateSelectedClockwise = () => {
    const ui = $ui.get();
    const idx = ui.selectedOfferIndex;
    const nextRotation = (getOfferRotation(ui, idx) + 90) % 360;
    const currentRotations = ui.offerRotations ?? [0, 0, 0];
    const length = Math.max(currentRotations.length, idx + 1);
    const nextOfferRotations = Array.from({ length }, (_, i) =>
        i === idx ? nextRotation : getOfferRotation(ui, i),
    );
    updateUi({
        offerRotations: nextOfferRotations,
        rotation: nextRotation,
    });
};

/**
 * Reset the board viewport pan and zoom back to defaults.
 */
export const resetViewport = () => {
    updateUi({ zoom: 1, panX: 0, panY: 0 });
};

/**
 * Convert the form draft configuration into a `/api/game/new` payload.
 * @param {object} draftConfig Draft configuration from `$ui`.
 * @returns {object} Normalized API request payload.
 */
export const toNewGamePayload = (draftConfig) => {
    const trimmedSeed = String(draftConfig.seed ?? "").trim();
    const parsedSeed = trimmedSeed === "" ? null : Number.parseInt(trimmedSeed, 10);
    return {
        player_count: Number(draftConfig.player_count) || 2,
        seed: Number.isNaN(parsedSeed) ? null : parsedSeed,
        easy_mode: Boolean(draftConfig.easy_mode),
        extra_objective_token: Boolean(draftConfig.extra_objective_token),
        small_tile_stack: Boolean(draftConfig.small_tile_stack),
        tight_hand_limit: Boolean(draftConfig.tight_hand_limit),
        starting_dev_card: Boolean(draftConfig.starting_dev_card),
        faster_clock: Boolean(draftConfig.faster_clock),
    };
};
