# Kirk & Omen

A hot-seat cooperative digital prototype built on **Carcassonne** and **Catan** components, using the **FastAPI Nano Stack** (stateless Python backend + Vanilla ES modules with `lit-html` and `nanostores`, no bundler required).

## Architecture

The codebase separates **rules mechanics** (theme-neutral, using official Carcassonne and Catan terminology) from **theme presentation** (display names, labels, and colours):

```text
kirkandomen/
├── engine/
│   ├── data/
│   │   ├── tiles.json              # River I (12) + BaseGame_C1 (72) tile definitions
│   │   └── themes/
│   │       └── kirk_and_omen.json  # Display names, labels, and colour palette
│   ├── types.py                    # Immutable enums, Coord, TileDef, direction helpers
│   ├── tiles.py                    # JSON tile loader and rotation/feature helpers
│   ├── themes.py                   # Theme pack discovery and loader
│   ├── config.py                   # GameConfig and difficulty tuning calculations
│   ├── board.py                    # Edge matching, placement rules, River generator
│   ├── setup.py                    # GameState and deterministic initial setup
│   ├── actions.py                  # Round loop & player turn state transitions
│   └── serialization.py            # Pure JSON state serialization
├── api/
│   ├── main.py                     # FastAPI entrypoint & local StaticFiles mount
│   ├── models/game.py              # Pydantic request/response schemas
│   └── routers/game.py             # Stateless /api/* routes
├── frontend/
│   ├── index.html                  # Importmap (lit-html + nanostores) & entry point
│   ├── css/styles.css
│   └── js/
│       ├── app.js                  # Bootstrap, subscriptions, pan/zoom, shortcuts
│       ├── api.js                  # Centralised fetch() wrapper
│       ├── store.js                # nanostores state, undo stack, localStorage save
│       └── views/                  # Pure lit-html (html/svg) view modules
├── tests/
│   ├── test_*.py                   # Pytest suite for engine/ and api/
│   └── js/                         # Vitest unit tests for frontend/js/
├── vitest.config.js                # Vitest + happy-dom configuration
├── Makefile                        # Shortcuts for dev server, tests, linters, formatting
├── requirements.txt                # Runtime Python dependencies
└── requirements-dev.txt            # Dev dependencies (black, pytest, httpx, ruff)
```

## Setup & Installation

**Prerequisites:** Python 3.14 (matching `ruff.toml`; 3.12+ required for `StrEnum` and PEP 695 generics) and optionally Node.js/npm for JS unit tests and linting.

```bash
# Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate

# Install runtime and development Python dependencies
pip install -r requirements-dev.txt

# (Optional) Install Vitest and ESLint for frontend JS tests and linting
npm install
```

For production/deployment-only installs, use `pip install -r requirements.txt`.

## Running the Game in the Browser

Start the local FastAPI development server:

```bash
make dev
# or directly:
venv/bin/uvicorn api.main:app --reload
```

Then open:

- **Game:** `http://127.0.0.1:8000`
- **Interactive API docs (OpenAPI):** `http://127.0.0.1:8000/docs`

### Controls

- **Start of Round:** Click **Roll Round Dice** to roll the robber die and resource dice (if any player is on or adjacent to the robber, resolve the hazard by discarding 1 resource or taking fatigue on a hex)
- **Exploration (tile placement):** Click a tile in the sidebar offer row (or press `1`, `2`, or `3`), click **Rotate (R)** or press `R` to turn it, then click any highlighted legal slot on the board (hover for a preview)
- **Player Turns (2 actions + free actions):** Toggle **Move** or **Fast Travel** and click a highlighted destination tile on the board; use **Forage**, **Channel**, **Mend**, or **Recover** (when exhausted) from the sidebar; claim 1 unclaimed **Resource Die** per round or **Trade** with a co-located ally as free actions; then click **End Turn** (selecting discards if over your hand limit)
- **Pan & zoom:** Drag the board to pan, scroll to zoom, or use the bottom-left zoom controls / **Reset View**
- **Undo:** Click **Undo** in the header to step back through prior actions
- **New Game & Abandon Game:** Open **New Game** to set player count (2–4), an optional deterministic RNG seed, and toggle difficulty knobs (Easy Mode, extra objective token, smaller tile stack, tight hand limit, starting dev card, faster clock); click **Abandon Game** during play to clear the saved game and return to setup

In-progress games are automatically saved in the browser's `localStorage` so refreshing the page preserves the board.

## Running Tests & Quality Checks

### Makefile Shortcuts

```bash
make check          # Run format check, all linters, and all unit tests
make test           # Run Pytest and Vitest suites
make test-py        # Run Python unit tests (Pytest)
make test-js        # Run JavaScript unit tests (Vitest)
make lint           # Run Ruff and ESLint
make lint-py        # Lint Python code with Ruff
make lint-js        # Lint JS code and JSDoc comments with ESLint
make format         # Auto-format Python code with Black
make format-check   # Check Python formatting with Black
```

### Python

```bash
# Run the test suite
venv/bin/python -m pytest -v

# Check formatting with Black
venv/bin/black --check engine api tests

# Auto-format with Black
venv/bin/black engine api tests

# Lint with Ruff (linting only; formatting is handled by Black)
venv/bin/ruff check engine api tests
```

### JavaScript

Vitest unit tests live in `tests/js/` (configured in `vitest.config.js` with `happy-dom`), and ESLint checks both `frontend/js/` and `tests/js/` including JSDoc enforcement (`eslint-plugin-jsdoc`):

```bash
# Run frontend unit tests (Vitest + happy-dom)
npm test

# Run tests in watch mode
npm run test:watch

# Lint frontend JS and JS tests with ESLint
npm run lint
```

JS/CSS/HTML formatting conventions live in `.prettierrc.toml` (4-space indentation, double quotes, semicolons, trailing commas, 88-char print width).

## Deployment

The API is **stateless**: each request carries the serialized game state JSON, and no server-side database or in-memory session store is required.

### Option 1: Vercel (Recommended)

Vercel supports FastAPI natively via `api/main.py` and installs dependencies from `requirements.txt`.

1. **Via GitHub (Dashboard):** Push the repo to GitHub, import it in the Vercel Dashboard, and deploy. Vercel auto-detects the FastAPI `app` in `api/main.py` and promotes static assets from `StaticFiles` where eligible.
2. **Via CLI:**
    ```bash
    npm install -g vercel
    vercel
    ```

If you prefer explicit routing so Vercel's CDN serves `frontend/` directly, bundles `engine/data/**`, and rewrites `/api/*` to FastAPI, add a `vercel.json` at the repo root:

```json
{
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "outputDirectory": "frontend",
    "functions": {
        "api/main.py": {
            "includeFiles": "engine/data/**"
        }
    },
    "rewrites": [
        { "source": "/api/(.*)", "destination": "/api/main" },
        { "source": "/docs", "destination": "/api/main" },
        { "source": "/openapi.json", "destination": "/api/main" }
    ]
}
```

> **Note:** Without legacy `builds`, Vercel scans all `.py` files under `api/` as potential serverless endpoints. If a preview deploy warns about helper modules (`api/routers/`, `api/models/`), move them under `backend/` and keep a one-line `api/index.py` that imports `app` (`from backend.main import app`), pointing `functions` and `rewrites` to `/api/index`.

### Option 2: Standard Python Host (self-hosted)

Install `requirements.txt` and run:

```bash
uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8000}
```

FastAPI serves both `/api/*` and the `frontend/` static files from the same process.

## Customizing Tiles & Themes

### Tile Dataset (`engine/data/tiles.json`)

The 12 River I tiles and 24 base Carcassonne tile types (72 total) are loaded from `engine/data/tiles.json` using 4-letter clockwise `NESW` edge codes (`F` = field, `R` = road, `C` = city, `V` = river). Edit this file to tune tile quantities or add new tile definitions.

### Theme Packs (`engine/data/themes/`)

All player-facing names, labels, difficulty knob descriptions, and SVG colours live in `engine/data/themes/kirk_and_omen.json`.

- **Rename terms:** Edit values in `engine/data/themes/kirk_and_omen.json` without changing any Python or JS code.
- **Add a new theme / reskin:** Drop a new `<theme_id>.json` file (matching `[a-z0-9_-]+`) into `engine/data/themes/` covering every key for `vp_cards`, `hexes`, `resources`, `dev_cards`, `encounter_triggers`, `difficulty_knobs`, `phases`, `robber_actions`, `terms`, and `palette`.
- **API endpoints:**
    - `GET /api/themes` — lists available theme pack IDs and the default theme.
    - `GET /api/theme?theme_id=<id>` — returns the requested theme pack JSON.

## API Endpoints

| Method | Path                      | Description                                 |
| ------ | ------------------------- | ------------------------------------------- |
| `GET`  | `/api/health`             | Health check (`{"status": "ok"}`)           |
| `GET`  | `/api/tiles`              | Tile catalog metadata keyed by `tile_id`    |
| `GET`  | `/api/themes`             | Available theme IDs and default theme       |
| `GET`  | `/api/theme?theme_id=...` | Theme pack display strings and palette      |
| `POST` | `/api/game/new`           | Create a new game from `GameConfig` options |
| `POST` | `/api/game/place-tile`    | Validate and apply an offer tile placement  |
| `POST` | `/api/game/action`        | Validate and apply a round-loop action      |

## Project Status

- [x] **Phase 1:** Data-driven tile & theme loaders, core placement engine, River generator, stateless FastAPI backend, interactive SVG board viewer with pan/zoom/rotate/undo, and `Pytest` + `Vitest` test suites.
- [x] **Phase 2:** Full round loop (robber die & hazard/exhaustion, resource dice, exploration turn gating, player actions—Move/Bridges/Fast Travel/Forage/Channel/Mend/Recover/Trade—hand limits, and end-of-round cleanup).
- [ ] **Phase 3:** Encounters, risk die, objective unsealing & joint reckoning, upgrades, dev cards, and VP card / hex abilities.
- [ ] **Phase 4:** Playtest polish, player-chosen VP card (Role) & hex (Holding) selection, interactive Home (Hall) placement, action log, state export/import, and production deployment config.
