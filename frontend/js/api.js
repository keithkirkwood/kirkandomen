const extractErrorMessage = async (response) => {
    try {
        const body = await response.json();
        return body?.detail ?? `Request failed (${response.status})`;
    } catch {
        return `Request failed (${response.status})`;
    }
};

const requestJson = async (url, options = {}) => {
    const response = await fetch(url, {
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers ?? {}),
        },
        ...options,
    });
    if (!response.ok) {
        const message = await extractErrorMessage(response);
        throw new Error(message);
    }
    if (response.status === 204) {
        return null;
    }
    return response.json();
};

/**
 * Fetch the catalog of all river and base tile definitions.
 * @returns {Promise<object>} Tile catalog response payload.
 */
export const fetchTileCatalog = () => requestJson("/api/tiles");

/**
 * Fetch display strings and palette for the requested theme pack.
 * @param {string} [themeId] - Optional theme pack identifier.
 * @returns {Promise<object>} Theme definition payload.
 */
export const fetchTheme = (themeId) => {
    const query = themeId ? `?theme_id=${encodeURIComponent(themeId)}` : "";
    return requestJson(`/api/theme${query}`);
};

/**
 * Create a new game from the given configuration payload.
 * @param {object} config - New game options matching NewGameRequest.
 * @returns {Promise<object>} Initialized game response payload.
 */
export const createNewGame = (config) =>
    requestJson("/api/game/new", {
        method: "POST",
        body: JSON.stringify(config),
    });

/**
 * Validate and apply a tile placement from the offer row.
 * @param {object} params - Placement request parameters.
 * @param {object} params.state - Current serialized game state.
 * @param {number} params.offerIndex - Index of the selected tile in tile_offer.
 * @param {number} params.x - Target grid X coordinate.
 * @param {number} params.y - Target grid Y coordinate.
 * @param {number} params.rotation - Clockwise rotation in degrees (0/90/180/270).
 * @returns {Promise<object>} Updated game response payload.
 */
export const placeOfferTile = ({ state, offerIndex, x, y, rotation }) =>
    requestJson("/api/game/place-tile", {
        method: "POST",
        body: JSON.stringify({
            state,
            offer_index: offerIndex,
            x,
            y,
            rotation,
        }),
    });
