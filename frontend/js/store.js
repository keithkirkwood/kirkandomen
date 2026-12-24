import { atom } from "nanostores";

const STORAGE_KEY = "boardgame_state_v3";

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

export const $catalog = atom({});

export const $theme = atom(null);

export const $game = atom({
    status: "idle",
    state: null,
    legalPlacementsByOffer: [],
    error: null,
});

export const $history = atom([]);

export const $ui = atom({
    selectedOfferIndex: 0,
    rotation: 0,
    hoveredCoord: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    configOpen: false,
    draftConfig: { ...DEFAULT_DRAFT_CONFIG },
});

const readSavedSnapshot = () => {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return null;
        }
        const parsed = JSON.parse(raw);
        if (!parsed?.state?.board || !Array.isArray(parsed?.legalPlacementsByOffer)) {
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

/**
 * Load the last saved game snapshot from localStorage, if valid.
 * @returns {object|null} Saved snapshot or null when unavailable or invalid.
 */
export const loadSavedGame = () => readSavedSnapshot();

/**
 * Store the loaded tile catalog map.
 * @param {object} tiles - Mapping from tile_id to tile metadata.
 */
export const setCatalog = (tiles) => {
    $catalog.set(tiles ?? {});
};

/**
 * Store the active theme pack definition.
 * @param {object|null} theme - Theme definition payload or null.
 */
export const setTheme = (theme) => {
    $theme.set(theme ?? null);
};

/**
 * Transition game status into the loading state while clearing errors.
 */
export const setGameLoading = () => {
    $game.set({ ...$game.get(), status: "loading", error: null });
};

/**
 * Transition game status into the error state with a display message.
 * @param {string} message - Error message to show in the status banner.
 */
export const setGameError = (message) => {
    $game.set({
        ...$game.get(),
        status: "error",
        error: message ?? "Unexpected error",
    });
};

/**
 * Replace current state and reset history and viewport for a new game.
 * @param {object} response - API response from createNewGame.
 */
export const applyNewGameResponse = (response) => {
    const snapshot = {
        state: response.state,
        legalPlacementsByOffer: response.legal_placements_by_offer ?? [],
    };
    $history.set([]);
    $game.set({
        status: "success",
        state: snapshot.state,
        legalPlacementsByOffer: snapshot.legalPlacementsByOffer,
        error: null,
    });
    const ui = $ui.get();
    $ui.set({
        ...ui,
        selectedOfferIndex: 0,
        rotation: 0,
        hoveredCoord: null,
        zoom: 1,
        panX: 0,
        panY: 0,
        configOpen: false,
    });
    writeSavedSnapshot(snapshot);
};

/**
 * Push the previous state onto the undo stack and apply a move response.
 * @param {object} response - API response from placeOfferTile.
 */
export const applyMoveResponse = (response) => {
    const current = $game.get();
    if (current.state) {
        const previousSnapshot = {
            state: current.state,
            legalPlacementsByOffer: current.legalPlacementsByOffer,
        };
        $history.set([...$history.get(), previousSnapshot]);
    }
    const nextSnapshot = {
        state: response.state,
        legalPlacementsByOffer: response.legal_placements_by_offer ?? [],
    };
    $game.set({
        status: "success",
        state: nextSnapshot.state,
        legalPlacementsByOffer: nextSnapshot.legalPlacementsByOffer,
        error: null,
    });
    const ui = $ui.get();
    const offerLength = nextSnapshot.state?.tile_offer?.length ?? 0;
    const clampedIndex =
        offerLength > 0 ? Math.min(ui.selectedOfferIndex, offerLength - 1) : 0;
    $ui.set({
        ...ui,
        selectedOfferIndex: clampedIndex,
        hoveredCoord: null,
    });
    writeSavedSnapshot(nextSnapshot);
};

/**
 * Restore a previously saved game snapshot into the store.
 * @param {object} snapshot - Snapshot loaded from localStorage.
 */
export const restoreSavedGame = (snapshot) => {
    $history.set([]);
    $game.set({
        status: "success",
        state: snapshot.state,
        legalPlacementsByOffer: snapshot.legalPlacementsByOffer,
        error: null,
    });
};

/**
 * Revert the game state to the most recent entry on the undo stack.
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
        error: null,
    });
    const ui = $ui.get();
    $ui.set({ ...ui, hoveredCoord: null });
    writeSavedSnapshot(previousSnapshot);
};

/**
 * Merge a partial patch into the UI state atom.
 * @param {object} patch - UI state properties to update.
 */
export const updateUi = (patch) => {
    $ui.set({ ...$ui.get(), ...patch });
};

/**
 * Merge a partial patch into the draft new-game configuration.
 * @param {object} patch - Configuration fields to update.
 */
export const updateDraftConfig = (patch) => {
    const ui = $ui.get();
    $ui.set({
        ...ui,
        draftConfig: { ...ui.draftConfig, ...patch },
    });
};

/**
 * Rotate the currently selected offer tile 90 degrees clockwise.
 */
export const rotateSelectedClockwise = () => {
    const ui = $ui.get();
    updateUi({ rotation: (ui.rotation + 90) % 360 });
};

/**
 * Reset the board viewport zoom and pan offsets to defaults.
 */
export const resetViewport = () => {
    updateUi({ zoom: 1, panX: 0, panY: 0 });
};

/**
 * Normalize draft UI configuration into the /api/game/new request payload.
 * @param {object} draftConfig - Raw draft configuration from UI inputs.
 * @returns {object} Request payload matching NewGameRequest.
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
