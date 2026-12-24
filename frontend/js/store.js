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
    rotation: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    configOpen: false,
    draftConfig: { ...DEFAULT_DRAFT_CONFIG },
    ...TRANSIENT_UI_RESET,
});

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

const toSnapshot = (response) => ({
    state: response.state,
    legalPlacementsByOffer: response.legal_placements_by_offer ?? [],
    legalActions: response.legal_actions ?? null,
});

export const loadSavedGame = () => readSavedSnapshot();

export const setCatalog = (tiles) => {
    $catalog.set(tiles ?? {});
};

export const setTheme = (theme) => {
    $theme.set(theme ?? null);
};

export const setGameLoading = () => {
    $game.set({ ...$game.get(), status: "loading", error: null });
};

export const setGameError = (message) => {
    $game.set({
        ...$game.get(),
        status: "error",
        error: message ?? "Unexpected error",
    });
};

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
        rotation: 0,
        zoom: 1,
        panX: 0,
        panY: 0,
        configOpen: false,
        ...TRANSIENT_UI_RESET,
    });
    writeSavedSnapshot(snapshot);
};

export const applyMoveResponse = (response) => {
    const current = $game.get();
    if (current.state) {
        const previousSnapshot = {
            state: current.state,
            legalPlacementsByOffer: current.legalPlacementsByOffer,
            legalActions: current.legalActions,
        };
        $history.set([...$history.get(), previousSnapshot]);
    }
    const nextSnapshot = toSnapshot(response);
    $game.set({
        status: "success",
        ...nextSnapshot,
        error: null,
    });
    const ui = $ui.get();
    const offerLength = nextSnapshot.state?.tile_offer?.length ?? 0;
    const clampedIndex =
        offerLength > 0 ? Math.min(ui.selectedOfferIndex, offerLength - 1) : 0;
    $ui.set({
        ...ui,
        selectedOfferIndex: clampedIndex,
        ...TRANSIENT_UI_RESET,
    });
    writeSavedSnapshot(nextSnapshot);
};

export const restoreSavedGame = (snapshot) => {
    $history.set([]);
    $game.set({
        status: "success",
        state: snapshot.state,
        legalPlacementsByOffer: snapshot.legalPlacementsByOffer,
        legalActions: snapshot.legalActions,
        error: null,
    });
};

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
    $ui.set({ ...$ui.get(), ...TRANSIENT_UI_RESET });
    writeSavedSnapshot(previousSnapshot);
};

export const updateUi = (patch) => {
    $ui.set({ ...$ui.get(), ...patch });
};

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

export const updateDraftConfig = (patch) => {
    const ui = $ui.get();
    $ui.set({
        ...ui,
        draftConfig: { ...ui.draftConfig, ...patch },
    });
};

export const rotateSelectedClockwise = () => {
    const ui = $ui.get();
    updateUi({ rotation: (ui.rotation + 90) % 360 });
};

export const resetViewport = () => {
    updateUi({ zoom: 1, panX: 0, panY: 0 });
};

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
