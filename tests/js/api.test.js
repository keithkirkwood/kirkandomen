import { afterEach, describe, expect, it, vi } from "vitest";
import {
    createNewGame,
    fetchTheme,
    fetchTileCatalog,
    placeOfferTile,
    sendGameAction,
} from "../../frontend/js/api.js";

const mockJsonResponse = (body, { ok = true, status = 200 } = {}) =>
    Promise.resolve({
        ok,
        status,
        json: () => Promise.resolve(body),
    });

describe("api client", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("fetchTileCatalog requests /api/tiles with same-origin credentials", async () => {
        const mockFetch = vi.fn(() => mockJsonResponse({ tiles: { base_a: {} } }));
        vi.stubGlobal("fetch", mockFetch);

        const data = await fetchTileCatalog();

        expect(data).toEqual({ tiles: { base_a: {} } });
        expect(mockFetch).toHaveBeenCalledWith(
            "/api/tiles",
            expect.objectContaining({ credentials: "same-origin" }),
        );
    });

    it("fetchTheme omits query param by default and URL-encodes themeId", async () => {
        const mockFetch = vi.fn(() => mockJsonResponse({ title: "Test" }));
        vi.stubGlobal("fetch", mockFetch);

        await fetchTheme();
        await fetchTheme("custom theme");

        expect(mockFetch).toHaveBeenNthCalledWith(
            1,
            "/api/theme",
            expect.anything(),
        );
        expect(mockFetch).toHaveBeenNthCalledWith(
            2,
            "/api/theme?theme_id=custom%20theme",
            expect.anything(),
        );
    });

    it("createNewGame posts config JSON", async () => {
        const mockFetch = vi.fn(() => mockJsonResponse({ state: {} }));
        vi.stubGlobal("fetch", mockFetch);

        await createNewGame({ player_count: 3, seed: 42 });

        expect(mockFetch).toHaveBeenCalledWith(
            "/api/game/new",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({ player_count: 3, seed: 42 }),
            }),
        );
    });

    it("placeOfferTile posts snake_case offer_index", async () => {
        const mockFetch = vi.fn(() => mockJsonResponse({ state: {} }));
        vi.stubGlobal("fetch", mockFetch);
        const state = { round_number: 1 };

        await placeOfferTile({ state, offerIndex: 2, x: 1, y: -1, rotation: 90 });

        expect(mockFetch).toHaveBeenCalledWith(
            "/api/game/place-tile",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({
                    state,
                    offer_index: 2,
                    x: 1,
                    y: -1,
                    rotation: 90,
                }),
            }),
        );
    });

    it("sendGameAction posts state, action, and params", async () => {
        const mockFetch = vi.fn(() => mockJsonResponse({ state: {} }));
        vi.stubGlobal("fetch", mockFetch);
        const state = { phase: "start_of_round" };

        await sendGameAction({ state, action: "start_round" });

        expect(mockFetch).toHaveBeenCalledWith(
            "/api/game/action",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({
                    state,
                    action: "start_round",
                    params: {},
                }),
            }),
        );
    });

    it("extracts FastAPI detail message on non-OK JSON responses", async () => {
        const mockFetch = vi.fn(() =>
            mockJsonResponse(
                { detail: "Illegal placement" },
                { ok: false, status: 400 },
            ),
        );
        vi.stubGlobal("fetch", mockFetch);

        await expect(fetchTileCatalog()).rejects.toThrow("Illegal placement");
    });

    it("falls back to status message when error body is not JSON", async () => {
        const mockFetch = vi.fn(() =>
            Promise.resolve({
                ok: false,
                status: 500,
                json: () => Promise.reject(new Error("bad json")),
            }),
        );
        vi.stubGlobal("fetch", mockFetch);

        await expect(fetchTileCatalog()).rejects.toThrow("Request failed (500)");
    });

    it("returns null for 204 No Content responses", async () => {
        const mockFetch = vi.fn(() =>
            Promise.resolve({
                ok: true,
                status: 204,
                json: () => Promise.reject(new Error("should not be called")),
            }),
        );
        vi.stubGlobal("fetch", mockFetch);

        await expect(fetchTileCatalog()).resolves.toBeNull();
    });
});
