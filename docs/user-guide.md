# User guide: Bomb Defuse API

How each kind of user works with the API. Base URL: https://bomb-defuse-hazeloseo.onrender.com/api/v1. Every endpoint can be tried in Swagger UI at `/docs/`.

## Players

1. Create an account with `POST /auth/register`. Send your school ID (written like `2099-0002`), your full name (up to 100 characters), an email and a password of 8 to 72 characters. A school ID or email that already has an account is refused with 409 `SCHOOL_ID_TAKEN` or `EMAIL_TAKEN`, and a bad field with 400 `VALIDATION_FAILED`, which lists every problem in `details`.
2. Log in with `POST /auth/login`, sending your school ID and password. Keep the token from the response and send it as `Authorization: Bearer <token>` on every other request. The token lasts 1 hour, so log in again when it stops working. `GET /auth/me` shows the account the token belongs to.
3. Join a game with `POST /game-sessions/{code}/players`, using the six-digit code from the host and a nickname of 2 to 50 characters. A new seat returns 201. If you already have a seat in that game, you get 200 with the same seat and score, so you can rejoin after losing your connection. You can be in only one running game at a time (409 `ALREADY_IN_GAME`), the game must still be waiting (409 `SESSION_NOT_JOINABLE`, or `SESSION_ENDED` when it is closed), and the nickname must be free in that game (409 `NICKNAME_TAKEN`).
4. Play by reading the current question with `GET /game-sessions/{code}/question`, which shows the choices and never the correct one. Answer with `POST /game-sessions/{code}/answers`, sending `{ "question_id": ..., "choice_index": ... }` where the index is 0 to 3. A correct answer earns 100 points plus up to 50 for speed. You can answer each question once (409 `ALREADY_ANSWERED`), only the current question (409 `NOT_CURRENT_QUESTION`), and only while the game is running (409 `SESSION_NOT_RUNNING`).
5. See the standings with `GET /game-sessions/{code}/leaderboard`. Use `?limit=` for 1 to 100 players (10 by default). Players with equal scores share a rank. `GET /game-sessions/{code}/players` lists everyone in the game with their scores.

A player has completed a game when they have answered every question of the game's question set, once per question, right or wrong. A player who left before the last question has not completed the game. The Hub's `/results` uses this rule: a completed player gets a rank, and the others get `rank: null`.

## Hosts

1. Prepare the questions. A host needs the `HOST` role (an admin gives it). Create a question set with `POST /question-sets`, then add its questions with `POST /question-sets/{id}/questions`. Each question is sent as `question_type` (`TOOL` or `CUT`), `question_text`, `choices` and `correct_index`. `choices` is a list of exactly four texts of 1 to 255 characters each, and `correct_index` is one whole number from 0 to 3, the position of the correct choice in that list. You can list, change and delete questions under `/question-sets/{id}/questions`, and add a cover picture with `PUT /question-sets/{id}/cover`. Only the owner of a set can see or change it. A set that was used in a game cannot be deleted (409 `QUESTION_SET_IN_USE`).
2. Start a game with `POST /game-sessions`, sending the `question_set_id` of one of your sets. You may also send `time_limit_seconds`, a whole number from 30 to 3600; without it the game gets 300 seconds. The server makes the six-digit join code and returns it in the response. Show the code to the players, who join with it while the game is still waiting. `GET /game-sessions/{code}/players` shows who has joined.
3. Run the game. Send `PATCH /game-sessions/{code}` with `{ "status": "IN_PROGRESS" }` to start it; the first question is shown and the clock starts. Move to the next question with `{ "current_position": n }`, where `n` is the next number (409 `NOT_NEXT_QUESTION` if you skip one, 409 `NO_MORE_QUESTIONS` after the last). Send either `status` or `current_position` in one request, never both. End the game with `{ "status": "CLOSED" }`; a closed game cannot be joined and appears in `/results` for the Hub. A game only moves forward (409 `INVALID_STATUS_CHANGE`), and only the host who owns it can change it (403).
## Admins

An admin manages accounts and roles. Every endpoint below needs an account with the `ADMIN` role; any other account gets 403.

- `GET /users` lists the accounts.
- `PATCH /users/{id}/role` changes the role of one account. Send `{ "role": "PLAYER" }`, `"HOST"` or `"ADMIN"`; any other value is refused with 400 `VALIDATION_FAILED`.

New accounts start as `PLAYER`, so a teacher or librarian who will run games must be promoted to `HOST` by an admin first.

The first admin on a new server is created automatically each time the server starts (`scripts/create-admin.js`). It reads `ADMIN_SCHOOL_ID` and `ADMIN_PASSWORD` from the settings typed in the Render dashboard, and the password must be at least 12 characters. If that account already exists, nothing changes. Log in with that school ID and password through `POST /auth/login`.

## The Library Game Hub

The Library Game Hub reads the results of finished games with `GET /results`. It does not log in; it sends the library key in the `X-Hub-Key` header. A missing or wrong key gets 401 `HUB_KEY_REQUIRED`.

Only closed games appear. The response holds the game's slug, the developer, the time it was generated (`generated_at`) and the list of `results`. Each closed game lists every player and the top three. A player who completed the game gets a rank and the others get `rank: null` (see "when a player counts as having completed a game" above).

To read only the newer games, add `?since=` with a date and time, for example `/results?since=2026-10-20T00:00:00Z`. Only closed games appear, oldest first. The response holds the game's slug, the developer, the time it was generated (`generated_at`) and the list of `results`. Each game in the list has:

- `session_code`, `started_at` and `ended_at`
- `players`: every player with `school_id`, `nickname`, `score`, `completed` and `rank`
- `podium`: the players ranked 1 to 3, each with `rank`, `school_id`, `nickname` and `score`

Only a player who completed the game (see "when a player counts as having completed a game" above) gets a rank, ordered by score. Players with equal scores share a rank (1, 1, 3), and players who did not complete the game get `rank: null`.

## When something goes wrong

Every error has the same shape: `{ "error": { "code": "...", "message": "..." } }`. A request that fails validation also carries `details`, a list of every problem found. The `code` is stable and meant for programs; the `message` is meant for people.

| Status | Code | What it means and what to do |
|---|---|---|
| 400 | `VALIDATION_FAILED` | A field is missing or wrong. Read `details` and fix each problem. |
| 400 | `INVALID_CHOICE` | The `choice_index` is not a choice of the question (use 0 to 3). |
| 400 | `INVALID_SINCE` | `?since=` is not a date and time, such as `2026-10-20T00:00:00Z`. |
| 401 | `AUTH_REQUIRED` | No valid token. Log in again; a token lasts 1 hour. |
| 401 | `HUB_KEY_REQUIRED` | The `X-Hub-Key` header is missing or wrong. |
| 403 | `FORBIDDEN` | The account does not have the role the endpoint needs, or the game or set belongs to someone else. |
| 404 | `SESSION_NOT_FOUND` | No game has this join code. Check the six digits. |
| 409 | `NICKNAME_TAKEN` | Another player in this game already uses that nickname. |
| 409 | `ALREADY_IN_GAME` | The account has a seat in another running game. |
| 409 | `SESSION_NOT_JOINABLE`, `SESSION_ENDED` | The game has already started, or it is closed. |
| 409 | `SESSION_NOT_RUNNING` | The game is not in progress, so there is no question to read or answer. |
| 409 | `NOT_CURRENT_QUESTION` | The answer is for a question that is not the current one. |
| 409 | `ALREADY_ANSWERED` | This player already answered this question. |
| 409 | `NOT_NEXT_QUESTION`, `NO_MORE_QUESTIONS` | The host must move to the next number, and there is nothing after the last question. |
| 409 | `INVALID_STATUS_CHANGE` | A game only moves forward: waiting, in progress, closed. |
| 409 | `QUESTION_SET_IN_USE` | A question set that was used in a game cannot be deleted. |
| 409 | `SCHOOL_ID_TAKEN`, `EMAIL_TAKEN` | An account already exists with that school ID or email. |
| 503 | | `GET /health` answers 503 when the API cannot reach its database; wait a moment and try again. |

On the free Render plan, the first request after 15 minutes of silence can take about a minute while the service wakes up. Wait and try again; this is not an error in the request.
