import { beforeEach, describe, expect, it } from "vitest";
import {
    $catalog,
    $game,
    $history,
    $theme,
    $ui,
    applyMoveResponse,
    applyNewGameResponse,
    loadSavedGame,
    resetViewport,
    rotateSelectedClockwise,
    toggleDiscardIndex,
    toNewGamePayload,
    undoLastMove,
    updateUi,
} from "../../frontend/js/store.js";

const sampleResponse = (overrides = {}) => ({
    state: {
        board: [{ coord: { x: 0, y: 0 }, tile_id: "river_spring" }],
        tile_offer: ["base_a", "base_b", "base_c"],
        ...(overrides.state ?? {}),
    },
    legal_placements_by_offer: overrides.legal_placements_by_offer ?? [[], [], []],
    legal_actions: overrides.legal_actions ?? { phase: "exploration" },
});

const resetStores = () => {
    window.localStorage.clear();
    $catalog.set({});
    $theme.set(null);
    $game.set({
        status: "idle",
        state: null,
        legalPlacementsByOffer: [],
        legalActions: null,
        error: null,
    });
    $history.set([]);
    $ui.set({
        selectedOfferIndex: 0,
        rotation: 0,
        zoom: 1,
        panX: 0,
        panY: 0,
        configOpen: false,
        draftConfig: {
            player_count: 2,
            seed: "",
            easy_mode: false,
            extra_objective_token: false,
            small_tile_stack: false,
            tight_hand_limit: false,
            starting_dev_card: false,
            faster_clock: false,
        },
        boardMode: "none",
        wildDieId: null,
        tradeOpen: false,
        discardIndices: [],
        hoveredCoord: null,
    });
};

describe("store", () => {
    beforeEach(resetStores);

    it("toNewGamePayload normalizes seed and difficulty flags", () => {
        expect(
            toNewGamePayload({
                player_count: 3,
                seed: "   ",
                easy_mode: true,
                extra_objective_token: false,
                small_tile_stack: true,
                tight_hand_limit: false,
                starting_dev_card: true,
                faster_clock: false,
            }),
        ).toEqual({
            player_count: 3,
            seed: null,
            easy_mode: true,
            extra_objective_token: false,
            small_tile_stack: true,
            tight_hand_limit: false,
            starting_dev_card: true,
            faster_clock: false,
        });

        expect(toNewGamePayload({ player_count: 2, seed: "42" }).seed).toBe(42);
        expect(toNewGamePayload({ player_count: 2, seed: "abc" }).seed).toBeNull();
    });

    it("applies moves, clamps selectedOfferIndex, resets transient UI, and undoes", () => {
        applyNewGameResponse(sampleResponse());
        updateUi({
            selectedOfferIndex: 2,
            boardMode: "move",
            discardIndices: [0],
            hoveredCoord: { x: 1, y: 0 },
        });

        const nextResp = sampleResponse({
            state: { tile_offer: ["base_a"] },
            legal_actions: { phase: "player_turns" },
        });
        applyMoveResponse(nextResp);

        expect($history.get()).toHaveLength(1);
        expect($game.get().legalActions).toEqual({ phase: "player_turns" });
        expect($ui.get().selectedOfferIndex).toBe(0);
        expect($ui.get().boardMode).toBe("none");
        expect($ui.get().discardIndices).toEqual([]);
        expect($ui.get().hoveredCoord).toBeNull();
        expect(loadSavedGame()?.legalActions).toEqual({ phase: "player_turns" });

        undoLastMove();

        expect($history.get()).toHaveLength(0);
        expect($game.get().legalActions).toEqual({ phase: "exploration" });
        expect(loadSavedGame()?.legalActions).toEqual({ phase: "exploration" });
    });

    it("loadSavedGame returns null for empty, corrupt, or incomplete storage", () => {
        expect(loadSavedGame()).toBeNull();

        window.localStorage.setItem("boardgame_state_v4", "{not json");
        expect(loadSavedGame()).toBeNull();

        window.localStorage.setItem(
            "boardgame_state_v4",
            JSON.stringify({ state: { board: [] }, legalPlacementsByOffer: [] }),
        );
        expect(loadSavedGame()).toBeNull();
    });

    it("rotateSelectedClockwise wraps every 90 degrees", () => {
        rotateSelectedClockwise();
        expect($ui.get().rotation).toBe(90);
        rotateSelectedClockwise();
        expect($ui.get().rotation).toBe(180);
        rotateSelectedClockwise();
        expect($ui.get().rotation).toBe(270);
        rotateSelectedClockwise();
        expect($ui.get().rotation).toBe(0);
    });

    it("resetViewport restores zoom and pan", () => {
        updateUi({ zoom: 2.2, panX: 40, panY: -25 });
        resetViewport();
        expect($ui.get().zoom).toBe(1);
        expect($ui.get().panX).toBe(0);
        expect($ui.get().panY).toBe(0);
    });

    it("toggleDiscardIndex respects maxCount and toggles off on repeat click", () => {
        toggleDiscardIndex(0, 2);
        toggleDiscardIndex(2, 2);
        toggleDiscardIndex(3, 2);
        expect($ui.get().discardIndices).toEqual([0, 2]);

        toggleDiscardIndex(0, 2);
        expect($ui.get().discardIndices).toEqual([2]);
    });
});
