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

export const fetchTileCatalog = () => requestJson("/api/tiles");

export const fetchTheme = (themeId) => {
    const query = themeId ? `?theme_id=${encodeURIComponent(themeId)}` : "";
    return requestJson(`/api/theme${query}`);
};

export const createNewGame = (config) =>
    requestJson("/api/game/new", {
        method: "POST",
        body: JSON.stringify(config),
    });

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

export const sendGameAction = ({ state, action, params = {} }) =>
    requestJson("/api/game/action", {
        method: "POST",
        body: JSON.stringify({
            state,
            action,
            params,
        }),
    });
