# Reach Players Game Server

Node.js/Express API for recording game impressions, reading aggregate reports, and serving A/B test configuration from local NeDB data files.

## Requirements

- Node.js 18 or newer
- npm

## Install

```bash
npm install
```

## Configure

Create a `.env` file in the project root. Do not commit the real `.env` file; it is ignored by Git because it contains local secrets.

```env
PORT=3000
GAME_API_KEY=replace-with-a-shared-game-api-key
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-an-admin-password
TOKEN_SECRET=replace-with-a-long-random-secret
```

Generate a strong `TOKEN_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The app loads `.env` automatically through `utils/loadEnv.js`. Real environment variables take priority over values in `.env`.

## Run

```bash
node index.js
```

By default the API runs at:

```text
http://localhost:3000
```

Health check:

```bash
curl http://localhost:3000/
```

Expected response:

```text
API is running
```

## Data Files

The API stores local data under `data/`:

- `data/abconfig.db` stores A/B test configuration by game id.
- `data/games.db` stores aggregate impression stats.
- `data/impressions/<gameId>.db` stores raw impression events per game.

NeDB files are newline-delimited JSON documents.

Example A/B config record:

```json
{
  "id": "gameA",
  "activeTest": "testA",
  "tests": {
    "testA": { "buttonText": "Play Now" },
    "testB": { "buttonText": "Start Game" }
  }
}
```

## Authentication

Game clients authenticate in two steps:

1. Send `x-api-key` to `POST /api/auth` with a `gameId`.
2. Use the returned bearer token for impression endpoints.

Admin report and A/B config endpoints use HTTP Basic Auth with `ADMIN_USERNAME` and `ADMIN_PASSWORD`.

For full endpoint details, request/response shapes, and examples, see [docs/endpoints.md](docs/endpoints.md).

## API Examples

Set a base URL:

```bash
BASE_URL=http://localhost:3000
```

### Create a Game Bearer Token

```bash
curl -X POST "$BASE_URL/api/auth" \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-a-shared-game-api-key" \
  -d '{"gameId":"gameA"}'
```

Response:

```json
{
  "token": "payload.signature",
  "tokenType": "Bearer",
  "expiresIn": 1800
}
```

Store the token:

```bash
TOKEN=replace-with-token-from-response
```

### Record an Impression

```bash
curl -X POST "$BASE_URL/api/impressions" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "impressionName": "main_menu_start_button",
    "userId": "player-123"
  }'
```

Expected status: `201 Created`.

### Query Impressions

This route currently expects the date range in a JSON body, even though it is a `GET` request.

```bash
curl -X GET "$BASE_URL/api/impressions" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "from": "2026-01-01T00:00:00.000Z",
    "to": "2026-12-31T23:59:59.999Z",
    "userId": "player-123"
  }'
```

Omit `userId` to return all impressions for the authenticated game in the date range.

### Get All Game Reports

```bash
curl -u admin:replace-with-an-admin-password \
  "$BASE_URL/api/impressions/report"
```

### Get One Game Report

```bash
curl -u admin:replace-with-an-admin-password \
  "$BASE_URL/api/impressions/report/gameA"
```

Example response:

```json
{
  "id": "gameA",
  "uniquePlayers": 1,
  "totalImpressions": 3,
  "averageImpressionsPerPlayer": 3,
  "userIds": ["player-123"]
}
```

### List A/B Tests for a Game

```bash
curl -u admin:replace-with-an-admin-password \
  "$BASE_URL/api/abtest/gameA"
```

Example response:

```json
{
  "activeTest": "testA",
  "tests": ["testA", "testB"]
}
```

### Get One A/B Test Config

```bash
curl -u admin:replace-with-an-admin-password \
  "$BASE_URL/api/abtest/gameA/testA"
```

Example response:

```json
{
  "buttonText": "Play Now"
}
```

## Tests

Run the automated integration tests with:

```bash
npm test
```

The test suite uses Node's built-in test runner. It starts the API on a temporary local port, injects test environment variables, and verifies health, game auth, bearer auth, and admin Basic Auth behavior.

You can also run these manual smoke tests after starting the server with `node index.js`.

### 1. Health Check

```bash
curl -i http://localhost:3000/
```

Passes if the response status is `200` and the body is `API is running`.

### 2. Invalid API Key Is Rejected

```bash
curl -i -X POST http://localhost:3000/api/auth \
  -H "Content-Type: application/json" \
  -H "x-api-key: wrong-key" \
  -d '{"gameId":"gameA"}'
```

Passes if the response status is `401`.

### 3. Token Creation Works

```bash
curl -i -X POST http://localhost:3000/api/auth \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-a-shared-game-api-key" \
  -d '{"gameId":"gameA"}'
```

Passes if the response status is `200` and the JSON response contains `token`, `tokenType`, and `expiresIn`.

### 4. Impression Validation Works

```bash
curl -i -X POST http://localhost:3000/api/impressions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer replace-with-valid-token" \
  -d '{"userId":"player-123"}'
```

Passes if the response status is `400` and the response says `impressionName is required`.

### 5. Admin Basic Auth Protects Reports

```bash
curl -i http://localhost:3000/api/impressions/report
```

Passes if the response status is `401` and the response includes `WWW-Authenticate`.

## Project Structure

```text
index.js                    Express app bootstrap
routes/auth.js              API-key to bearer-token exchange
routes/impressions.js       Impression recording, querying, and admin reports
routes/abtest.js            Admin A/B test config endpoints
middleware/requireGameAuth.js
middleware/requireAdminLogin.js
utils/authCrypto.js         Token signing and timing-safe comparisons
utils/loadEnv.js            Minimal .env loader
data/                       Local NeDB data files
```

## Notes for Development

- Bearer tokens expire after 30 minutes.
- `POST /api/auth` accepts either `gameId` or `jobId`; both become the token's game id.
- Impression events are written to one database file per game.
- Aggregate report stats are updated when impressions are recorded.
