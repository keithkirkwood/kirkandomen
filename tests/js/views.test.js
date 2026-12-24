import { render } from "lit-html";
import { describe, expect, it, vi } from "vitest";
import { renderBoardView } from "../../frontend/js/views/boardView.js";
import { renderHeaderView } from "../../frontend/js/views/headerView.js";
import { renderSidebarView } from "../../frontend/js/views/sidebarView.js";

const theme = {
    title: "Kirk & Omen",
    terms: {
        river_spring: "Wellspring",
        river_lake: "Loch",
        tile_offer: "Horizon",
        tile_stack_short: "Stack",
        newest_slot: "Newest",
        oldest_slot: "Oldest",
        objective_display: "Loch Display",
        objective_unit: "Host",
        objective_units_plural: "Hosts",
        objective_sealed: "Sealed",
        encounter: "Omen",
        encounters_plural: "Omens",
        players_section: "Players & Halls",
        reserve_label: "Reserve",
        start_round_button: "Roll Round Dice",
        first_player: "First",
        action_move: "Move",
        action_forage: "Forage",
        action_channel: "Channel",
        action_end_turn: "End Turn",
    },
    phases: {
        start_of_round: "Start of Round",
        exploration: "Exploration",
        player_turns: "Player Turns",
    },
    vp_cards: {
        chapel: { role: "Infirmarer", home: "Kirk" },
    },
    hexes: {
        mountains: "Crags",
        fields: "Carses",
    },
    resources: {
        lumber: "Wood",
        wool: "Sheep",
        grain: "Wheat",
    },
    difficulty_knobs: {
        easy_mode: "Easy Mode (Host +2 per card)",
    },
};

const catalog = {
    river_spring: {
        tile_id: "river_spring",
        name: "River Spring",
        is_river: true,
        river_segments: [["S", "CENTER"]],
        city_groups: [],
        road_segments: [],
    },
    base_a: {
        tile_id: "base_a",
        name: "Monastery with Road",
        is_river: false,
        has_monastery: true,
        encounter_trigger: "monastery",
        city_groups: [],
        road_segments: [["S", "CENTER"]],
    },
    base_u: {
        tile_id: "base_u",
        name: "Straight Road",
        is_river: false,
        city_groups: [],
        road_segments: [["N", "S"]],
    },
    base_v: {
        tile_id: "base_v",
        name: "Curved Road",
        is_river: false,
        city_groups: [],
        road_segments: [["S", "W"]],
    },
};

const makeState = (overrides = {}) => ({
    round_number: 1,
    phase: "exploration",
    outcome: "none",
    seed: 123,
    board: [
        {
            coord: { x: 0, y: 0 },
            tile_id: "river_spring",
            rotation: 270,
            river_index: 1,
            home_owner: null,
            settlement_owner: null,
            has_bridge: false,
            is_depleted: false,
            encounter_token: null,
            encounter_revealed: false,
        },
    ],
    players: [
        {
            name: "Player 1",
            color: "red",
            vp_card: "chapel",
            coord: { x: 0, y: 0 },
            hexes: [
                { hex_type: "mountains", standing_meeples: 1, fatigued_meeples: 0 },
                { hex_type: "fields", standing_meeples: 1, fatigued_meeples: 0 },
            ],
            reserve_meeples: 5,
            resources: ["lumber"],
            dev_cards: [],
            is_exhausted: false,
        },
    ],
    robber_coord: null,
    tile_offer: ["base_a", "base_u", "base_v"],
    tile_stack: ["base_u"],
    objective_tokens: [{ token_id: "obj_1", value: 9, is_sealed: true }],
    encounter_pool: [3, 4],
    resource_dice: [],
    last_robber_roll: null,
    first_player_index: 0,
    active_player_index: 0,
    actions_remaining: 2,
    ...overrides,
});

const baseUi = (overrides = {}) => ({
    selectedOfferIndex: 0,
    rotation: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    configOpen: false,
    draftConfig: { player_count: 2, seed: "" },
    boardMode: "none",
    wildDieId: null,
    tradeOpen: false,
    discardIndices: [],
    hoveredCoord: null,
    ...overrides,
});

describe("views", () => {
    it("renderHeaderView displays title, phase pill, undo state, and knobs", () => {
        const container = document.createElement("div");
        render(
            renderHeaderView({
                game: { state: makeState() },
                theme,
                ui: baseUi({ configOpen: true }),
                canUndo: false,
                onToggleConfig: vi.fn(),
                onUndo: vi.fn(),
                onUpdateDraft: vi.fn(),
                onStartGame: vi.fn(),
            }),
            container,
        );

        expect(container.textContent).toContain("Kirk & Omen");
        expect(container.textContent).toContain("Exploration");
        expect(container.textContent).toContain("Easy Mode (Host +2 per card)");
        const undoBtn = [...container.querySelectorAll("button")].find(
            (btn) => btn.textContent.trim() === "Undo",
        );
        expect(undoBtn.disabled).toBe(true);
    });

    it("renderSidebarView pluralizes Hosts and omits Middle and degrees", () => {
        const container = document.createElement("div");
        render(
            renderSidebarView({
                game: {
                    state: makeState(),
                    legalPlacementsByOffer: [[{ x: 0, y: -1, rotation: 0 }], [], []],
                    legalActions: {},
                    status: "success",
                    error: null,
                },
                catalog,
                theme,
                ui: baseUi(),
                onRetry: vi.fn(),
                onSelectOffer: vi.fn(),
                onRotate: vi.fn(),
                onAction: vi.fn(),
                onUi: vi.fn(),
                onToggleDiscard: vi.fn(),
                onNewGame: vi.fn(),
            }),
            container,
        );

        expect(container.textContent).toContain("1 Host");
        expect(container.textContent).not.toContain("Middle");
        expect(container.textContent).not.toContain("°");

        render(
            renderSidebarView({
                game: {
                    state: makeState({
                        objective_tokens: [
                            { token_id: "obj_1", value: 9, is_sealed: true },
                            { token_id: "obj_2", value: 10, is_sealed: true },
                        ],
                    }),
                    legalPlacementsByOffer: [[], [], []],
                    legalActions: {},
                    status: "success",
                    error: null,
                },
                catalog,
                theme,
                ui: baseUi(),
                onRetry: vi.fn(),
                onSelectOffer: vi.fn(),
                onRotate: vi.fn(),
                onAction: vi.fn(),
                onUi: vi.fn(),
                onToggleDiscard: vi.fn(),
                onNewGame: vi.fn(),
            }),
            container,
        );
        expect(container.textContent).toContain("2 Hosts");
    });

    it("renderSidebarView triggers start_round and turn actions", () => {
        const onAction = vi.fn();
        const container = document.createElement("div");
        render(
            renderSidebarView({
                game: {
                    state: makeState({ phase: "start_of_round" }),
                    legalPlacementsByOffer: [],
                    legalActions: { can_start_round: true },
                    status: "success",
                    error: null,
                },
                catalog,
                theme,
                ui: baseUi(),
                onRetry: vi.fn(),
                onSelectOffer: vi.fn(),
                onRotate: vi.fn(),
                onAction,
                onUi: vi.fn(),
                onToggleDiscard: vi.fn(),
                onNewGame: vi.fn(),
            }),
            container,
        );
        const startBtn = [...container.querySelectorAll("button")].find((btn) =>
            btn.textContent.includes("Roll Round Dice"),
        );
        startBtn.click();
        expect(onAction).toHaveBeenCalledWith("start_round");

        render(
            renderSidebarView({
                game: {
                    state: makeState({ phase: "player_turns" }),
                    legalPlacementsByOffer: [],
                    legalActions: {
                        moves: [{ x: 1, y: 0, lumber_cost: 0 }],
                        fast_travel: [],
                        forage_options: ["wool"],
                        can_channel: true,
                        channel_yield: ["ore", "grain"],
                        mend_hexes: [],
                        recover_hexes: [],
                        claimable_dice: [],
                        trade_allies: [],
                        can_end_turn: true,
                        excess_resources: 0,
                        excess_dev_cards: 0,
                        resource_hand_limit: 7,
                    },
                    status: "success",
                    error: null,
                },
                catalog,
                theme,
                ui: baseUi(),
                onRetry: vi.fn(),
                onSelectOffer: vi.fn(),
                onRotate: vi.fn(),
                onAction,
                onUi: vi.fn(),
                onToggleDiscard: vi.fn(),
                onNewGame: vi.fn(),
            }),
            container,
        );

        const forageBtn = [...container.querySelectorAll("button")].find((btn) =>
            btn.textContent.includes("Sheep"),
        );
        const channelBtn = [...container.querySelectorAll("button")].find((btn) =>
            btn.textContent.includes("Channel"),
        );
        forageBtn.click();
        channelBtn.click();
        expect(onAction).toHaveBeenCalledWith("forage", { resource: "wool" });
        expect(onAction).toHaveBeenCalledWith("channel");
    });

    it("renderBoardView handles exploration placement and move destination clicks", () => {
        const onPlaceTile = vi.fn();
        const onMovePlayer = vi.fn();
        const container = document.createElement("div");

        render(
            renderBoardView({
                game: {
                    state: makeState({ phase: "exploration" }),
                    legalPlacementsByOffer: [[{ x: 0, y: -1, rotation: 0 }], [], []],
                    legalActions: {},
                },
                catalog,
                theme,
                ui: baseUi(),
                isDragging: false,
                onPointerDown: vi.fn(),
                onWheel: vi.fn(),
                onZoomIn: vi.fn(),
                onZoomOut: vi.fn(),
                onResetView: vi.fn(),
                onHoverCoord: vi.fn(),
                onPlaceTile,
                onMovePlayer,
                onFastTravel: vi.fn(),
            }),
            container,
        );

        expect(container.textContent).not.toContain("°");
        const slot = container.querySelector(".legal-slot");
        slot.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(onPlaceTile).toHaveBeenCalledWith(0, -1, 0);

        render(
            renderBoardView({
                game: {
                    state: makeState({ phase: "player_turns" }),
                    legalPlacementsByOffer: [],
                    legalActions: {
                        moves: [{ x: 1, y: 0, lumber_cost: 1 }],
                        fast_travel: [],
                    },
                },
                catalog,
                theme,
                ui: baseUi({ boardMode: "move" }),
                isDragging: false,
                onPointerDown: vi.fn(),
                onWheel: vi.fn(),
                onZoomIn: vi.fn(),
                onZoomOut: vi.fn(),
                onResetView: vi.fn(),
                onHoverCoord: vi.fn(),
                onPlaceTile,
                onMovePlayer,
                onFastTravel: vi.fn(),
            }),
            container,
        );

        expect(container.textContent).toContain("1 Wood");
        const moveSlot = container.querySelector(".move-slot");
        moveSlot.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(onMovePlayer).toHaveBeenCalledWith(1, 0);
    });

    it("renderSidebarView shows rolled round dice during exploration and allows claiming on player turns", () => {
        const onAction = vi.fn();
        const container = document.createElement("div");
        const dice = [
            { die_id: "die_1", value: 1, claimed_by: null },
            { die_id: "die_2", value: 6, claimed_by: null },
        ];
        const robberRoll = {
            die_value: 2,
            action: "east",
            from_coord: { x: 0, y: 0 },
            to_coord: { x: 1, y: 0 },
        };

        render(
            renderSidebarView({
                game: {
                    state: makeState({
                        phase: "exploration",
                        resource_dice: dice,
                        last_robber_roll: robberRoll,
                    }),
                    legalPlacementsByOffer: [[], [], []],
                    legalActions: { claimable_dice: [] },
                    status: "success",
                    error: null,
                },
                catalog,
                theme,
                ui: baseUi(),
                onRetry: vi.fn(),
                onSelectOffer: vi.fn(),
                onRotate: vi.fn(),
                onAction,
                onUi: vi.fn(),
                onToggleDiscard: vi.fn(),
                onNewGame: vi.fn(),
            }),
            container,
        );

        expect(container.textContent).toContain("Claim 1 free die during your turn");
        const previewDice = container.querySelectorAll(".die-chip");
        expect(previewDice).toHaveLength(2);
        expect(previewDice[0].disabled).toBe(true);

        render(
            renderSidebarView({
                game: {
                    state: makeState({
                        phase: "player_turns",
                        resource_dice: dice,
                        last_robber_roll: robberRoll,
                    }),
                    legalPlacementsByOffer: [],
                    legalActions: {
                        moves: [],
                        fast_travel: [],
                        forage_options: [],
                        can_channel: false,
                        channel_yield: [],
                        mend_hexes: [],
                        recover_hexes: [],
                        claimable_dice: ["die_1", "die_2"],
                        trade_allies: [],
                        can_end_turn: true,
                        excess_resources: 0,
                        excess_dev_cards: 0,
                        resource_hand_limit: 7,
                    },
                    status: "success",
                    error: null,
                },
                catalog,
                theme,
                ui: baseUi(),
                onRetry: vi.fn(),
                onSelectOffer: vi.fn(),
                onRotate: vi.fn(),
                onAction,
                onUi: vi.fn(),
                onToggleDiscard: vi.fn(),
                onNewGame: vi.fn(),
            }),
            container,
        );

        const activeDice = container.querySelectorAll(".die-chip");
        expect(activeDice[0].disabled).toBe(false);
        activeDice[0].click();
        expect(onAction).toHaveBeenCalledWith("claim_die", { die_id: "die_1" });
    });

    it("renderSidebarView preserves each offer tile rotation when unselected", () => {
        const container = document.createElement("div");
        render(
            renderSidebarView({
                game: {
                    state: makeState({ phase: "exploration" }),
                    legalPlacementsByOffer: [[], [], []],
                    legalActions: {},
                    status: "success",
                    error: null,
                },
                catalog,
                theme,
                ui: baseUi({
                    selectedOfferIndex: 1,
                    offerRotations: [90, 180, 270],
                    rotation: 180,
                }),
                onRetry: vi.fn(),
                onSelectOffer: vi.fn(),
                onRotate: vi.fn(),
                onAction: vi.fn(),
                onUi: vi.fn(),
                onToggleDiscard: vi.fn(),
                onNewGame: vi.fn(),
            }),
            container,
        );

        const transforms = [
            ...container.querySelectorAll('.horizon-svg g[transform^="rotate"]'),
        ].map((el) => el.getAttribute("transform"));
        expect(transforms).toEqual([
            "rotate(90 50 50)",
            "rotate(180 50 50)",
            "rotate(270 50 50)",
        ]);
    });

    it("renderBoardView prompts for New Game when idle with no active state", () => {
        const onOpenConfig = vi.fn();
        const container = document.createElement("div");

        render(
            renderBoardView({
                game: { state: null, status: "idle", error: null },
                catalog,
                theme,
                ui: baseUi(),
                isDragging: false,
                onPointerDown: vi.fn(),
                onWheel: vi.fn(),
                onZoomIn: vi.fn(),
                onZoomOut: vi.fn(),
                onResetView: vi.fn(),
                onHoverCoord: vi.fn(),
                onPlaceTile: vi.fn(),
                onMovePlayer: vi.fn(),
                onFastTravel: vi.fn(),
                onOpenConfig,
            }),
            container,
        );

        expect(container.textContent).not.toContain("Loading");
        expect(container.textContent).toContain("New Game");
        const button = container.querySelector("button");
        button.click();
        expect(onOpenConfig).toHaveBeenCalledTimes(1);
    });

    it("renderHeaderView swaps New Game for Abandon Game while in progress", () => {
        const onAbandonGame = vi.fn();
        const container = document.createElement("div");

        render(
            renderHeaderView({
                game: { state: null },
                theme,
                ui: baseUi(),
                canUndo: false,
                onToggleConfig: vi.fn(),
                onUndo: vi.fn(),
                onUpdateDraft: vi.fn(),
                onStartGame: vi.fn(),
                onAbandonGame,
            }),
            container,
        );
        expect(container.textContent).toContain("New Game");
        expect(container.textContent).not.toContain("New Game / Config");
        expect(container.textContent).not.toContain("Abandon Game");

        render(
            renderHeaderView({
                game: { state: makeState({ phase: "exploration" }) },
                theme,
                ui: baseUi(),
                canUndo: false,
                onToggleConfig: vi.fn(),
                onUndo: vi.fn(),
                onUpdateDraft: vi.fn(),
                onStartGame: vi.fn(),
                onAbandonGame,
            }),
            container,
        );
        expect(container.textContent).not.toContain("New Game");
        const abandonBtn = [...container.querySelectorAll("button")].find(
            (btn) => btn.textContent.trim() === "Abandon Game",
        );
        expect(abandonBtn).toBeTruthy();
        abandonBtn.click();
        expect(onAbandonGame).toHaveBeenCalledTimes(1);
    });
});
