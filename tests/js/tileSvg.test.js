import { html, render } from "lit-html";
import { describe, expect, it } from "vitest";
import {
    playerColorHex,
    renderTileGraphic,
    renderTileOverlays,
} from "../../frontend/js/views/tileSvg.js";

const renderIntoSvg = (template) => {
    const container = document.createElement("div");
    render(html`<svg>${template}</svg>`, container);
    return container;
};

const sampleTheme = {
    terms: {
        river_spring: "Wellspring",
        river_lake: "Loch",
    },
    palette: {
        players: {
            red: "#aa1122",
        },
    },
};

const riverStraightDef = {
    tile_id: "river_straight_1",
    name: "River Straight",
    is_river: true,
    river_segments: [["N", "S"]],
    city_groups: [],
    road_segments: [],
};

describe("tileSvg", () => {
    it("playerColorHex resolves theme override, default, and fallback", () => {
        expect(playerColorHex("red", sampleTheme)).toBe("#aa1122");
        expect(playerColorHex("blue", sampleTheme)).toBe("#3b7ec2");
        expect(playerColorHex("unknown", null)).toBe("#d6a84f");
    });

    it("renderTileGraphic clips tiles square and uses butt linecaps on rivers", () => {
        const container = renderIntoSvg(
            renderTileGraphic(riverStraightDef, 90, sampleTheme),
        );
        const nestedSvg = container.querySelector("svg > svg");
        expect(nestedSvg).not.toBeNull();
        expect(nestedSvg.getAttribute("width")).toBe("100");
        expect(nestedSvg.getAttribute("height")).toBe("100");
        expect(nestedSvg.getAttribute("viewBox")).toBe("0 0 100 100");
        expect(nestedSvg.getAttribute("overflow")).toBe("hidden");

        const riverPaths = [...nestedSvg.querySelectorAll("path")];
        expect(riverPaths.length).toBeGreaterThan(0);
        for (const path of riverPaths) {
            expect(path.getAttribute("stroke-linecap")).toBe("butt");
        }
    });

    it("renderTileOverlays renders themed spring/lake badges and fallbacks", () => {
        const springTile = {
            river_index: 1,
            has_bridge: false,
            is_depleted: false,
            home_owner: null,
            settlement_owner: null,
            encounter_token: null,
            encounter_revealed: false,
        };
        const lakeTile = { ...springTile, river_index: 12 };

        expect(
            renderIntoSvg(renderTileOverlays(springTile, [], false, sampleTheme))
                .textContent,
        ).toContain("Wellspring");
        expect(
            renderIntoSvg(renderTileOverlays(springTile, [], false, null)).textContent,
        ).toContain("Spring");
        expect(
            renderIntoSvg(renderTileOverlays(lakeTile, [], false, sampleTheme))
                .textContent,
        ).toContain("Loch");
        expect(
            renderIntoSvg(renderTileOverlays(lakeTile, [], false, null)).textContent,
        ).toContain("Lake");
    });

    it("renderTileOverlays renders bridge planks, depleted bar, and revealed tokens", () => {
        const tile = {
            river_index: 4,
            has_bridge: true,
            is_depleted: true,
            home_owner: null,
            settlement_owner: null,
            encounter_token: 6,
            encounter_revealed: true,
        };
        const container = renderIntoSvg(
            renderTileOverlays(tile, [], false, sampleTheme),
        );
        expect(container.querySelectorAll("line").length).toBeGreaterThanOrEqual(6);
        expect(container.textContent).toContain("6");

        const hiddenContainer = renderIntoSvg(
            renderTileOverlays(
                { ...tile, encounter_revealed: false },
                [],
                false,
                sampleTheme,
            ),
        );
        expect(hiddenContainer.textContent).not.toContain("6");
    });
});
