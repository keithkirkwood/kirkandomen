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
 * Fetch the full tile catalog metadata from the backend.
 * @returns {Promise<{tiles: Record<string, object>}>} Tile catalog response.
 */
export const fetchTileCatalog = () => requestJson("/api/tiles");

/**
 * Fetch a theme pack's display strings and color palette.
 * @param {string} [themeId] Optional theme pack identifier.
 * @returns {Promise<object>} Theme definition payload.
 */
export const fetchTheme = (themeId) => {
    const query = themeId ? `?theme_id=${encodeURIComponent(themeId)}` : "";
    return requestJson(`/api/theme${query}`);
};

/**
 * Create a new stateless game from the provided configuration.
 * @param {object} config Game configuration payload.
 * @returns {Promise<object>} Initial game response with state and legal actions.
 */
export const createNewGame = (config) =>
    requestJson("/api/game/new", {
        method: "POST",
        body: JSON.stringify(config),
    });

/**
 * Validate and apply an offer tile placement on the board.
 * @param {object} args Placement parameters.
 * @param {object} args.state Current serialized game state.
 * @param {number} args.offerIndex Index in the tile offer row (0-2).
 * @param {number} args.x Target grid X coordinate.
 * @param {number} args.y Target grid Y coordinate.
 * @param {number} args.rotation Clockwise rotation (0, 90, 180, or 270).
 * @returns {Promise<object>} Updated game response.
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

/**
 * Validate and apply a round-loop or turn action to the supplied state.
 * @param {object} args Action payload parameters.
 * @param {object} args.state Current serialized game state.
 * @param {string} args.action Action identifier understood by the API.
 * @param {object} [args.params] Optional action-specific parameters.
 * @returns {Promise<object>} Updated game response.
 */
export const sendGameAction = ({ state, action, params = {} }) =>
    requestJson("/api/game/action", {
        method: "POST",
        body: JSON.stringify({
            state,
            action,
            params,
        }),
    });
