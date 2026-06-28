# API Endpoint Reference

This document explains the HTTP endpoints exposed by the Reach Players Game Server.

Default local base URL:

```text
http://localhost:3000
```

## Authentication Overview

The API has two authentication modes.

Game endpoints use a bearer token:

1. A game client calls `POST /api/auth` with the shared `GAME_API_KEY`.
2. The server returns a short-lived bearer token scoped to one `gameId`.
3. The client sends that token as `Authorization: Bearer <token>`.

Admin endpoints use HTTP Basic Auth:

```bash
curl -u "$ADMIN_USERNAME:$ADMIN_PASSWORD" http://localhost:3000/api/impressions/report
```

## Common Errors

| Status | Meaning |
| --- | --- |
| `400` | The request body is missing required fields. |
| `401` | Authentication failed or was not provided. |
| `404` | The route, game, or A/B test key was not found. |
| `500` | The server hit an unexpected database or runtime error. |

## `GET /`

Health check endpoint for confirming the server is running.

### Auth

None.

### Example

```bash
curl http://localhost:3000/
```

### Response

```text
API is running
```

## `POST /api/auth`

Exchanges the shared game API key for a bearer token. The token expires after 30 minutes.

### Auth

Send the shared API key in the `x-api-key` header.

### Headers

| Header | Required | Description |
| --- | --- | --- |
| `Content-Type: application/json` | Yes | Request body format. |
| `x-api-key` | Yes | Must match `GAME_API_KEY`. |

### Body

| Field | Required | Description |
| --- | --- | --- |
| `gameId` | Yes | Game id to scope the token to. |
| `jobId` | No | Alias for `gameId`; useful when clients call game sessions jobs. |

Use either `gameId` or `jobId`.

### Example

```bash
curl -X POST http://localhost:3000/api/auth \
  -H "Content-Type: application/json" \
  -H "x-api-key: replace-with-a-shared-game-api-key" \
  -d '{"gameId":"gameA"}'
```

### Success Response

Status: `200`

```json
{
  "token": "payload.signature",
  "tokenType": "Bearer",
  "expiresIn": 1800
}
```

### Error Responses

Status: `401`

```json
{
  "error": "Invalid API key"
}
```

Status: `400`

```json
{
  "error": "Missing gameId in request body"
}
```

## `POST /api/impressions`

Records one impression event for the authenticated game.

The game id is taken from the bearer token, not from the request body.

### Auth

Bearer token from `POST /api/auth`.

### Headers

| Header | Required | Description |
| --- | --- | --- |
| `Content-Type: application/json` | Yes | Request body format. |
| `Authorization: Bearer <token>` | Yes | Game-scoped token. |

### Body

| Field | Required | Description |
| --- | --- | --- |
| `impressionName` | Yes | Name of the impression or tracked event. |
| `userId` | Yes | Player/user identifier. |

### Example

```bash
curl -X POST http://localhost:3000/api/impressions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer replace-with-token" \
  -d '{
    "impressionName": "main_menu_start_button",
    "userId": "player-123"
  }'
```

### Success Response

Status: `201`

```json
{
  "gameId": "gameA",
  "impressionName": "main_menu_start_button",
  "userId": "player-123",
  "createdAt": "2026-06-28T10:00:00.000Z",
  "_id": "generated-record-id"
}
```

### Side Effects

- Writes the raw event to `data/impressions/<gameId>.db`.
- Updates aggregate game stats in `data/games.db`.

### Error Responses

Status: `401`

```json
{
  "error": "Missing token"
}
```

Status: `400`

```json
{
  "error": "impressionName is required"
}
```

Status: `400`

```json
{
  "error": "userId is required"
}
```

## `GET /api/impressions`

Returns raw impressions for the authenticated game within a date range. The route can optionally filter by `userId`.

This endpoint currently reads the date range from a JSON request body even though the method is `GET`.

### Auth

Bearer token from `POST /api/auth`.

### Headers

| Header | Required | Description |
| --- | --- | --- |
| `Content-Type: application/json` | Yes | Request body format. |
| `Authorization: Bearer <token>` | Yes | Game-scoped token. |

### Body

| Field | Required | Description |
| --- | --- | --- |
| `from` | Yes | Start timestamp for `createdAt`, in a format JavaScript `Date` can parse. |
| `to` | Yes | End timestamp for `createdAt`, in a format JavaScript `Date` can parse. |
| `userId` | No | Restricts results to one player/user. |

### Example

```bash
curl -X GET http://localhost:3000/api/impressions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer replace-with-token" \
  -d '{
    "from": "2026-01-01T00:00:00.000Z",
    "to": "2026-12-31T23:59:59.999Z",
    "userId": "player-123"
  }'
```

### Success Response

Status: `200`

```json
[
  {
    "gameId": "gameA",
    "impressionName": "main_menu_start_button",
    "userId": "player-123",
    "createdAt": "2026-06-28T10:00:00.000Z",
    "_id": "generated-record-id"
  }
]
```

## `GET /api/impressions/report`

Returns aggregate impression stats for every game.

### Auth

Admin Basic Auth.

### Example

```bash
curl -u admin:replace-with-an-admin-password \
  http://localhost:3000/api/impressions/report
```

### Success Response

Status: `200`

```json
[
  {
    "id": "gameA",
    "uniquePlayers": 1,
    "totalImpressions": 3,
    "averageImpressionsPerPlayer": 3,
    "userIds": ["player-123"]
  }
]
```

## `GET /api/impressions/report/:gameId`

Returns aggregate impression stats for one game.

### Auth

Admin Basic Auth.

### Path Parameters

| Parameter | Description |
| --- | --- |
| `gameId` | Game id to report on. |

### Example

```bash
curl -u admin:replace-with-an-admin-password \
  http://localhost:3000/api/impressions/report/gameA
```

### Success Response

Status: `200`

```json
{
  "id": "gameA",
  "uniquePlayers": 1,
  "totalImpressions": 3,
  "averageImpressionsPerPlayer": 3,
  "userIds": ["player-123"]
}
```

### Error Response

Status: `404`

```json
{
  "error": "Game not found"
}
```

## `GET /api/abtest/:gameId`

Returns the active A/B test id and all available test ids for one game.

### Auth

Admin Basic Auth.

### Path Parameters

| Parameter | Description |
| --- | --- |
| `gameId` | Game id from `data/abconfig.db`. |

### Example

```bash
curl -u admin:replace-with-an-admin-password \
  http://localhost:3000/api/abtest/gameA
```

### Success Response

Status: `200`

```json
{
  "activeTest": "testA",
  "tests": ["testA", "testB"]
}
```

### Error Response

Status: `404`

```json
{
  "error": "Game not found"
}
```

## `GET /api/abtest/:gameId/:key`

Returns the full config object for one A/B test key.

### Auth

Admin Basic Auth.

### Path Parameters

| Parameter | Description |
| --- | --- |
| `gameId` | Game id from `data/abconfig.db`. |
| `key` | Test key inside the game's `tests` object. |

### Example

```bash
curl -u admin:replace-with-an-admin-password \
  http://localhost:3000/api/abtest/gameA/testA
```

### Success Response

Status: `200`

```json
{
  "buttonText": "Play Now"
}
```

### Error Responses

Status: `404`

```json
{
  "error": "Game not found"
}
```

Status: `404`

```json
{
  "error": "Test not found"
}
```

## `404` Fallback

Any route not listed above returns a consistent JSON error.

### Example

```bash
curl http://localhost:3000/unknown
```

### Response

Status: `404`

```json
{
  "error": "Route not found"
}
```
