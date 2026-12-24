import { svg } from "lit-html";

const DEFAULT_PLAYER_COLORS = {
    red: "#c8463e",
    blue: "#3b7ec2",
    yellow: "#d9a938",
    green: "#4b9e63",
};

const DEFAULT_PALETTE = {
    field_land: "#5c7c4a",
    field_river: "#496953",
    river_outer: "#1d496a",
    river_main: "#2f6f9f",
    river_highlight: "#5aa3d6",
    city_fill: "#b8905e",
    city_stroke: "#5b4328",
    road_fill: "#dbc99f",
    road_stroke: "#6d5c3e",
};

/**
 * Resolve the display hex colour for a player colour key.
 * @param {string} color - Internal player colour identifier.
 * @param {object|null} theme - Active theme definition.
 * @returns {string} CSS hex colour string.
 */
export const playerColorHex = (color, theme) =>
    theme?.palette?.players?.[color] ?? DEFAULT_PLAYER_COLORS[color] ?? "#d6a84f";

const paletteValue = (key, theme) =>
    theme?.palette?.[key] ?? DEFAULT_PALETTE[key];

const EDGE_POINTS = {
    N: [50, 0],
    E: [100, 50],
    S: [50, 100],
    W: [0, 50],
    CENTER: [50, 50],
};

const cityCapPath = (dir) => {
    switch (dir) {
        case "N":
            return "M 0 0 L 100 0 L 100 8 Q 50 38 0 8 Z";
        case "E":
            return "M 100 0 L 100 100 L 92 100 Q 62 50 92 0 Z";
        case "S":
            return "M 0 100 L 100 100 L 100 92 Q 50 62 0 92 Z";
        case "W":
            return "M 0 0 L 0 100 L 8 100 Q 38 50 8 0 Z";
        default:
            return "";
    }
};

const cityCornerPath = (key) => {
    switch (key) {
        case "N+E":
            return "M 0 0 L 100 0 L 100 100 Q 52 48 0 0 Z";
        case "E+S":
            return "M 100 0 L 100 100 L 0 100 Q 52 52 100 0 Z";
        case "S+W":
            return "M 0 0 Q 48 52 100 100 L 0 100 Z";
        case "N+W":
            return "M 0 0 L 100 0 Q 48 48 0 100 Z";
        case "E+W":
            return "M 0 0 L 8 0 Q 50 28 92 0 L 100 0 L 100 100 L 92 100 Q 50 72 8 100 L 0 100 Z";
        case "N+S":
            return "M 0 0 L 100 0 L 100 8 Q 72 50 100 92 L 100 100 L 0 100 L 0 92 Q 28 50 0 8 Z";
        default:
            return "";
    }
};

const cityThreeSidedPath = (openDir) => {
    switch (openDir) {
        case "S":
            return "M 0 0 L 100 0 L 100 100 Q 50 62 0 100 Z";
        case "W":
            return "M 0 0 L 100 0 L 100 100 L 0 100 Q 38 50 0 0 Z";
        case "N":
            return "M 0 100 L 100 100 L 100 0 Q 50 38 0 0 Z";
        case "E":
            return "M 0 0 L 100 0 Q 62 50 100 100 L 0 100 Z";
        default:
            return "M 0 0 H 100 V 100 H 0 Z";
    }
};

const cityGroupPath = (group) => {
    const dirs = [...group].sort();
    switch (dirs.length) {
        case 1:
            return cityCapPath(dirs[0]);
        case 2:
            return cityCornerPath(dirs.join("+"));
        case 3: {
            const openDir = ["N", "E", "S", "W"].find((d) => !dirs.includes(d));
            return cityThreeSidedPath(openDir);
        }
        case 4:
            return "M 0 0 H 100 V 100 H 0 Z";
        default:
            return "";
    }
};

const renderCityGroup = (group, theme) => {
    const d = cityGroupPath(group);
    return svg`
        <path d=${d} fill=${paletteValue("city_fill", theme)} stroke=${paletteValue("city_stroke", theme)} stroke-width="3.2" stroke-linejoin="round" />
        <path d=${d} fill="none" stroke="#d8b584" stroke-width="1.2" opacity="0.55" />
    `;
};

const segmentPath = ([start, end]) => {
    const [x1, y1] = EDGE_POINTS[start] ?? [50, 50];
    const [x2, y2] = EDGE_POINTS[end] ?? [50, 50];
    const isStraightOrCenter =
        start === "CENTER" || end === "CENTER" || x1 === x2 || y1 === y2;
    if (isStraightOrCenter) {
        return `M ${x1} ${y1} L ${x2} ${y2}`;
    }
    return `M ${x1} ${y1} Q 50 50 ${x2} ${y2}`;
};

const renderRiverSegments = (tileDef, theme) => {
    const segments = tileDef.river_segments ?? [];
    if (segments.length === 0) {
        return null;
    }
    const isSpring = tileDef.tile_id === "river_spring";
    const isLake = tileDef.tile_id === "river_lake";
    const outer = paletteValue("river_outer", theme);
    const main = paletteValue("river_main", theme);
    const highlight = paletteValue("river_highlight", theme);
    return svg`
        <g>
            ${segments.map(
                (seg) => svg`
                    <path d=${segmentPath(seg)} fill="none" stroke=${outer} stroke-width="26" stroke-linecap="butt" />
                    <path d=${segmentPath(seg)} fill="none" stroke=${main} stroke-width="21" stroke-linecap="butt" />
                    <path d=${segmentPath(seg)} fill="none" stroke=${highlight} stroke-width="6" stroke-linecap="butt" opacity="0.7" />
                `,
            )}
            ${
                isSpring
                    ? svg`
                        <circle cx="50" cy="48" r="21" fill=${outer} />
                        <circle cx="50" cy="48" r="17" fill=${main} />
                        <circle cx="46" cy="44" r="6" fill=${highlight} opacity="0.65" />
                    `
                    : null
            }
            ${
                isLake
                    ? svg`
                        <ellipse cx="50" cy="54" rx="30" ry="24" fill=${outer} />
                        <ellipse cx="50" cy="54" rx="26" ry="20" fill=${main} />
                        <ellipse cx="44" cy="49" rx="10" ry="6" fill=${highlight} opacity="0.45" />
                    `
                    : null
            }
        </g>
    `;
};

const renderRoadSegments = (tileDef, theme) => {
    const segments = tileDef.road_segments ?? [];
    if (segments.length === 0) {
        return null;
    }
    const fill = paletteValue("road_fill", theme);
    const stroke = paletteValue("road_stroke", theme);
    return svg`
        <g>
            ${segments.map(
                (seg) => svg`
                    <path d=${segmentPath(seg)} fill="none" stroke=${stroke} stroke-width="15" stroke-linecap="butt" />
                    <path d=${segmentPath(seg)} fill="none" stroke=${fill} stroke-width="11" stroke-linecap="butt" />
                `,
            )}
            ${
                tileDef.has_printed_bridge
                    ? svg`
                        <rect x="33" y="42" width="34" height="16" rx="2" fill="#8b6239" stroke="#472f18" stroke-width="2" />
                        <line x1="40" y1="42" x2="40" y2="58" stroke="#472f18" stroke-width="1.2" />
                        <line x1="47" y1="42" x2="47" y2="58" stroke="#472f18" stroke-width="1.2" />
                        <line x1="54" y1="42" x2="54" y2="58" stroke="#472f18" stroke-width="1.2" />
                        <line x1="61" y1="42" x2="61" y2="58" stroke="#472f18" stroke-width="1.2" />
                    `
                    : null
            }
        </g>
    `;
};

const renderFeatures = (tileDef) => svg`
    <g>
        ${
            tileDef.has_monastery
                ? svg`
                    <g transform=${tileDef.is_river ? "translate(24 50) scale(0.75)" : "translate(50 50)"}>
                        <rect x="-15" y="-12" width="30" height="24" rx="2" fill="#d9cbb0" stroke="#5c4730" stroke-width="2.2" />
                        <polygon points="-17,-10 0,-26 17,-10" fill="#a84b3b" stroke="#5c2820" stroke-width="2" />
                        <rect x="-4" y="2" width="8" height="10" fill="#5c4730" />
                    </g>
                `
                : null
        }
        ${
            tileDef.has_crossroads
                ? svg`
                    <circle cx="50" cy="50" r="10" fill="#c9b489" stroke="#6d5c3e" stroke-width="2.2" />
                    <circle cx="50" cy="50" r="3.5" fill="#6d5c3e" />
                `
                : null
        }
        ${
            tileDef.has_pennant
                ? svg`
                    <g transform="translate(18 18)">
                        <path d="M 0 0 H 16 V 11 Q 8 20 0 11 Z" fill="#2c6eb0" stroke="#eef1ec" stroke-width="1.8" />
                        <path d="M 8 2 V 14" stroke="#f0d383" stroke-width="2" />
                    </g>
                `
                : null
        }
    </g>
`;

/**
 * Render the rotated SVG artwork for a single map tile definition.
 * @param {object|null} tileDef - Tile metadata from the tile catalog.
 * @param {number} [rotation] - Clockwise rotation in degrees (0/90/180/270).
 * @param {object|null} [theme] - Active theme definition for palette colours.
 * @returns {object} lit-html SVG template result.
 */
export const renderTileGraphic = (tileDef, rotation = 0, theme = null) => {
    if (!tileDef) {
        return svg`<rect width="100" height="100" fill="#3a4542" />`;
    }
    const fieldFill = tileDef.is_river
        ? paletteValue("field_river", theme)
        : paletteValue("field_land", theme);
    const cityGroups = tileDef.city_groups ?? [];
    return svg`
        <svg x="0" y="0" width="100" height="100" viewBox="0 0 100 100" overflow="hidden">
            <g transform="rotate(${rotation} 50 50)">
                <rect width="100" height="100" fill=${fieldFill} />
                ${renderRiverSegments(tileDef, theme)}
                ${cityGroups.map((group) => renderCityGroup(group, theme))}
                ${renderRoadSegments(tileDef, theme)}
                ${renderFeatures(tileDef)}
                <rect x="0.75" y="0.75" width="98.5" height="98.5" fill="none" stroke="#243026" stroke-width="1.5" />
            </g>
        </svg>
    `;
};

const renderMeeple = (cx, cy, fill, stroke = "#141918", scale = 1) => svg`
    <g transform="translate(${cx} ${cy}) scale(${scale})">
        <path
            d="M 0 -11 C 4 -11 5 -7 3.5 -5 L 8 -2 L 7 1 L 4 0.5 L 5.5 9 H 1.5 L 0 4.5 L -1.5 9 H -5.5 L -4 0.5 L -7 1 L -8 -2 L -3.5 -5 C -5 -7 -4 -11 0 -11 Z"
            fill=${fill}
            stroke=${stroke}
            stroke-width="1.6"
            stroke-linejoin="round"
        />
    </g>
`;

/**
 * Render a standalone black meeple SVG icon for sealed objective tokens.
 * @returns {object} lit-html SVG template result.
 */
export const renderBlackMeepleIcon = () => svg`
    <svg class="host-token-svg" viewBox="-12 -14 24 26" aria-hidden="true">
        ${renderMeeple(0, 0, "#101413", "#8a9994", 1)}
    </svg>
`;

const renderRiverBadge = (riverIndex, theme) => {
    const isSpecial = riverIndex === 1 || riverIndex === 12;
    const springLabel = theme?.terms?.river_spring ?? "Spring";
    const lakeLabel = theme?.terms?.river_lake ?? "Lake";
    const label =
        riverIndex === 1
            ? springLabel
            : riverIndex === 12
              ? lakeLabel
              : `${riverIndex}`;
    const width = isSpecial ? Math.max(38, label.length * 6.2) : 22;
    return svg`
        <g transform="translate(50 13)">
            <rect
                x=${-width / 2}
                y="-8"
                width=${width}
                height="16"
                rx="8"
                fill=${isSpecial ? "#173c57" : "rgba(20, 25, 24, 0.78)"}
                stroke=${isSpecial ? "#7dc1e8" : "#8aa89f"}
                stroke-width="1.2"
            />
            <text
                x="0"
                y="3.5"
                text-anchor="middle"
                font-size="9"
                font-weight="700"
                fill="#eef1ec"
            >${label}</text>
        </g>
    `;
};

const renderHomeMarker = (color, theme) => {
    const fill = playerColorHex(color, theme);
    return svg`
        <g transform="translate(20 80)">
            <circle cx="0" cy="0" r="12" fill="rgba(20, 25, 24, 0.75)" stroke=${fill} stroke-width="2" />
            <polygon points="-7,5 -7,-1 -3,-5 1,-1 1,-6 7,-6 7,5" fill=${fill} stroke="#141918" stroke-width="1.2" />
        </g>
    `;
};

const renderEncounterMarker = (placedTile) => {
    const isRevealed = Boolean(placedTile.encounter_revealed);
    return svg`
        <g transform="translate(76 24)">
            <circle cx="0" cy="0" r="13" fill="#231c29" stroke="#d9a16c" stroke-width="2" />
            ${
                isRevealed
                    ? svg`<text x="0" y="4" text-anchor="middle" font-size="11" font-weight="700" fill="#f7e2be">${placedTile.encounter_token}</text>`
                    : renderMeeple(0, 1, "#101413", "#c8b39b", 0.85)
            }
        </g>
    `;
};

const renderRobberMarker = () => svg`
    <g transform="translate(50 58)">
        <circle cx="0" cy="0" r="18" fill="rgba(22, 12, 26, 0.85)" stroke="#c96b85" stroke-width="2.2" />
        <path
            d="M 0 -11 C 7 -11 10 -4 9 6 C 7 4 5 9 3 6 C 1 10 -1 10 -3 6 C -5 9 -7 4 -9 6 C -10 -4 -7 -11 0 -11 Z"
            fill="#140c18"
            stroke="#e09db0"
            stroke-width="1.4"
        />
        <circle cx="-3.5" cy="-3" r="1.6" fill="#ff7d97" />
        <circle cx="3.5" cy="-3" r="1.6" fill="#ff7d97" />
    </g>
`;

/**
 * Render unrotated overlays (badges, homes, tokens, robber, meeples) on a tile.
 * @param {object} placedTile - Placed tile state object.
 * @param {Array<object>} playersOnTile - Player states currently on this tile.
 * @param {boolean} hasRobber - Whether the robber occupies this tile.
 * @param {object|null} theme - Active theme definition.
 * @returns {object} lit-html SVG template result.
 */
const renderBridgeOverlay = () => svg`
    <g transform="translate(50 50)">
        <rect x="-24" y="-8" width="48" height="16" rx="2" fill="#8b6239" stroke="#3c2511" stroke-width="2" />
        <line x1="-14" y1="-8" x2="-14" y2="8" stroke="#3c2511" stroke-width="1.4" />
        <line x1="-5" y1="-8" x2="-5" y2="8" stroke="#3c2511" stroke-width="1.4" />
        <line x1="5" y1="-8" x2="5" y2="8" stroke="#3c2511" stroke-width="1.4" />
        <line x1="14" y1="-8" x2="14" y2="8" stroke="#3c2511" stroke-width="1.4" />
    </g>
`;

const renderDepletedMarker = () => svg`
    <g opacity="0.88">
        <line x1="16" y1="84" x2="84" y2="16" stroke="#3b2615" stroke-width="9" stroke-linecap="round" />
        <line x1="16" y1="84" x2="84" y2="16" stroke="#9b724a" stroke-width="5" stroke-linecap="round" />
    </g>
`;

const renderSettlementMarker = (color, theme) => {
    const fill = playerColorHex(color, theme);
    return svg`
        <g transform="translate(80 80)">
            <circle cx="0" cy="0" r="10" fill="rgba(20, 25, 24, 0.78)" stroke=${fill} stroke-width="1.8" />
            <polygon points="-5,5 -5,-1 0,-5 5,-1 5,5" fill=${fill} stroke="#141918" stroke-width="1.2" />
        </g>
    `;
};

export const renderTileOverlays = (placedTile, playersOnTile, hasRobber, theme) => svg`
    <g pointer-events="none">
        ${placedTile.has_bridge ? renderBridgeOverlay() : null}
        ${placedTile.is_depleted ? renderDepletedMarker() : null}
        ${placedTile.river_index !== null ? renderRiverBadge(placedTile.river_index, theme) : null}
        ${placedTile.home_owner ? renderHomeMarker(placedTile.home_owner, theme) : null}
        ${placedTile.settlement_owner ? renderSettlementMarker(placedTile.settlement_owner, theme) : null}
        ${placedTile.encounter_token !== null ? renderEncounterMarker(placedTile) : null}
        ${hasRobber ? renderRobberMarker() : null}
        ${playersOnTile.map((player, idx) => {
            const offsetX = 50 + (idx - (playersOnTile.length - 1) / 2) * 18;
            const offsetY = 74;
            return renderMeeple(
                offsetX,
                offsetY,
                playerColorHex(player.color, theme),
                "#141918",
                1.05,
            );
        })}
    </g>
`;
