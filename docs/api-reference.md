# API reference: Bomb Defuse API 1.0.0

Generated from `src/docs/openapi.yaml` by `npm run docs:api`. Base URL: `/api/v1`. Try every endpoint in Swagger UI at `/api/v1/docs/`.

Every error answers `{ "error": { "code": "...", "message": "..." } }`. "Login" means the header `Authorization: Bearer <token>`.

## Hub Contract

| Method | Path | What it does | Needs | Answers |
|---|---|---|---|---|
| GET | `/health` | Is the API up, and can it reach the database? | nothing | 200, 503 |
| GET | `/game-info` | What the Hub shows about this game | nothing | 200 |
| GET | `/results` | Finished games, every player, and the podium | X-Hub-Key | 200, 400, 401 |

## Accounts

| Method | Path | What it does | Needs | Answers |
|---|---|---|---|---|
| POST | `/auth/register` | Create a PLAYER account | nothing | 201, 400, 401, 409 |
| POST | `/auth/login` | School ID and password in, a token out | nothing | 200, 400, 401 |
| GET | `/auth/me` | The account of the token | login | 200, 401 |

## Users

| Method | Path | What it does | Needs | Answers |
|---|---|---|---|---|
| GET | `/users` | List every account (ADMIN) | login | 200, 401, 403 |
| PATCH | `/users/{id}/role` | Change the role of an account (ADMIN) | login | 200, 400, 401, 403, 404, 409 |

## Question sets

| Method | Path | What it does | Needs | Answers |
|---|---|---|---|---|
| GET | `/question-sets` | List my question sets (HOST) | login | 200, 400, 401, 403 |
| POST | `/question-sets` | Create a question set (HOST) | login | 201, 400, 401, 403 |
| GET | `/question-sets/{id}` | Get one of my question sets (HOST) | login | 200, 400, 401, 403, 404 |
| PATCH | `/question-sets/{id}` | Change the title or description (HOST) | login | 200, 400, 401, 403, 404 |
| DELETE | `/question-sets/{id}` | Delete a question set (HOST) | login | 204, 400, 401, 403, 404, 409 |
| PUT | `/question-sets/{id}/cover` | Upload or replace the cover picture (HOST) | login | 200, 400, 401, 403, 404, 413 |

## Questions

| Method | Path | What it does | Needs | Answers |
|---|---|---|---|---|
| GET | `/question-sets/{id}/questions` | List the questions of my set (HOST) | login | 200, 400, 401, 403, 404 |
| POST | `/question-sets/{id}/questions` | Add a question to my set (HOST) | login | 201, 400, 401, 403, 404, 409 |
| PATCH | `/question-sets/{id}/questions/{questionId}` | Change a question (HOST) | login | 200, 400, 401, 403, 404, 409 |
| DELETE | `/question-sets/{id}/questions/{questionId}` | Delete a question (HOST) | login | 204, 400, 401, 403, 404, 409 |

## Game sessions

| Method | Path | What it does | Needs | Answers |
|---|---|---|---|---|
| GET | `/game-sessions` | List the games I host (HOST) | login | 200, 401, 403 |
| POST | `/game-sessions` | Create a game from my question set (HOST) | login | 201, 400, 401, 403, 404, 409 |
| GET | `/game-sessions/{code}` | Get a game by its join code | login | 200, 400, 401, 404 |
| PATCH | `/game-sessions/{code}` | Change the status or move to the next question (HOST) | login | 200, 400, 401, 403, 404, 409 |

## Gameplay

| Method | Path | What it does | Needs | Answers |
|---|---|---|---|---|
| GET | `/game-sessions/{code}/players` | List the players of a game | login | 200, 400, 401, 404 |
| POST | `/game-sessions/{code}/players` | Join a game, or get my seat back | login | 200, 201, 400, 401, 404, 409 |
| GET | `/game-sessions/{code}/question` | The current question (without the correct answer) | login | 200, 400, 401, 404, 409 |
| POST | `/game-sessions/{code}/answers` | Answer the current question | login | 201, 400, 401, 403, 404, 409 |
| GET | `/game-sessions/{code}/leaderboard` | Top players of a game | login | 200, 400, 401, 404 |

