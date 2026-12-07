# Wattline front end

React 19 + Vite + Tailwind 4. Three pages:

- **Shop** (`/`): the mock electronics store. Opening a product saves a `view` event, adding it to the cart saves a `cart` event, placing the order saves `purchase` events.
- **Pipeline** (`/pipeline`): Run sync, then open MySQL, Sqoop, Pig, Hive and Spark to compare the same rows before and after each layer.
- **Dashboard** (`/dashboard`): funnel, top brands, peak hours, live purchase probability of the current session, customer segment lookup.

## Run

Start the backend and database from the project root (`C:\Users\pc\Downloads\bigdata-main`) in one terminal:

    docker compose up -d db          (MySQL 8 on localhost:3308, see the root README)
    mvn spring-boot:run

Then run the frontend in another terminal:

    cd C:\Users\pc\Downloads\bigdata-main\front\wattline-frontend
    npm install
    npm run dev          # http://localhost:5173

The frontend is configured to call the backend at `http://localhost:8080`; CORS is enabled for the Vite origin.

## Demo mode or real backend

`.env` controls it:

    VITE_MOCK=false                   # call the Spring Boot API (default in .env)
    VITE_MOCK=true                    # built-in demo data, no backend needed
    VITE_API_URL=http://localhost:8080

Restart `npm run dev` after changing `.env`. Demo mode lives in `src/lib/mockServer.js` and follows the same
contract as the backend, so nothing else changes when you switch.

## API contract

The endpoints are the ones in the backend. Event and product response fields are camelCase, as are the sample rows
(`sampleBefore` / `sampleAfter`), which are flat JSON objects whose keys are the real column names
(`eventTime`, `userSession`, ...). The front end finds changed, added and removed cells by comparing
those keys, so keep the same column names from one layer to the next.

Optional fields the UI uses when present:

| Endpoint | Optional field | Used for |
|---|---|---|
| same, per stage | `notes: [string]` | The bullet list under each layer (what was removed, filled, split) |
| `GET /api/sessions/{id}/score` | `views`, `carts` | Caption under the probability |

Other rules:

- Stage `name` must be one of `mysql`, `sqoop`, `pig`, `hive`, `spark` (lower case), `status` one of `idle`, `running`, `done`.
- `sampleBefore` / `sampleAfter` should be at most about 4 rows. When Pig drops a row, put the dropped row **last** in `sampleBefore`.
- `GET /api/events` returns the newest rows first, with camelCase fields: `id, eventTime, eventType, productId, brand, price, userSession`.
- `/ws/scores` is a plain WebSocket (not STOMP). If it is missing, the score still refreshes after each event.
- CORS must allow `http://localhost:5173`.

## Files

    src/lib/api.js          switches between mock and real
    src/lib/mockServer.js   demo backend (events, pipeline run, score, analytics)
    src/state/AppState.jsx  visitor id, session id, cart, toasts, score trail
    src/pages/              Shop, Pipeline, Dashboard
    src/components/         header, cart drawer, product dialog, before/after grid
