# SE2 handoff: building the Bomb Defuse frontend

## Connection

| Item | Value |
|---|---|
| Base URL (production) | https://bomb-defuse-hazeloseo.onrender.com/api/v1 |
| Base URL (local) | http://localhost:3001/api/v1 |
| Contract | Hub Contract v1.3; Swagger UI at `/docs/`, `src/docs/openapi.yaml` |
| CORS | Add the exact origin of the frontend (for example `https://your-frontend.example.com`, with no trailing slash) to `CORS_ORIGINS` in the Render dashboard. It is a comma-separated list. A browser call from any other origin is blocked. |
| Login | Call `POST /auth/login` with the school ID and password, keep the token from the response, and send it as `Authorization: Bearer <token>` on every request except the open ones. The token lasts 1 hour. On a 401 `AUTH_REQUIRED`, discard the token and send the user back to the login screen. |
| First request | The free server sleeps after 15 minutes without traffic, and the first request after that can take about a minute. Call `GET /health` when the app opens and show a loading message until it answers. |

## Screens and the endpoints they use

| Register and log in | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Host: question sets | `GET /question-sets`, `POST /question-sets`, `PATCH /question-sets/{id}`, `DELETE /question-sets/{id}`, `GET`, `POST`, `PATCH` and `DELETE` on `/question-sets/{id}/questions`, `PUT /question-sets/{id}/cover` |
| Host: start and run a game | `GET /game-sessions`, `POST /game-sessions`, `PATCH /game-sessions/{code}` (start, next question, close) |
| Lobby: join and wait | `POST /game-sessions/{code}/players`, `GET /game-sessions/{code}`, `GET /game-sessions/{code}/players` |
| Play: question and answer | `GET /game-sessions/{code}/question`, `POST /game-sessions/{code}/answers` |
| Leaderboard | `GET /game-sessions/{code}/leaderboard` |
| Admin: accounts | `GET /users`, `PATCH /users/{id}/role` |
## Known limits and the SE2 backlog

Known limits:

1. The free Render server sleeps after 15 minutes without traffic, so the first request can take about a minute.
2. Cover pictures uploaded with `PUT /question-sets/{id}/cover` are stored on the server's temporary disk and are lost when the service restarts or redeploys.
3. The free Render database expires 30 days after it was created and has no backups, so it must be replaced or upgraded before it expires.
4. A token lasts 1 hour and there is no refresh endpoint; the frontend must send the user to log in again after a 401.
5. The demo accounts (`2099-0001` and the others) exist only on a local computer after `npm run db:reset`, not on the live API.

Backlog, in priority order:

1. Build the login, lobby, play and leaderboard screens first, because a player can finish a whole game with only these.
2. Build the host screens (question sets, start and run a game) next, so games can be made without Postman.
3. Build the admin screen for roles last, since it is used rarely.
