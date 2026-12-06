# Bomb-Defuse API

[![CS 313 check](https://github.com/hazeloseo-ux/Bomb-Defuse-api/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/hazeloseo-ux/Bomb-Defuse-api/actions/workflows/check.yml)

Backend API for **Bomb-Defuse**, a tournament game for the SorSU Bulan Campus library.
CS 313 Software Engineering 1, A.Y. 2026-2027.

- Developer: Hazel Ann Oseo (hazeloseo-ux), BSCS 3-1 
- Group and game concept: Group 9, Bomb Defuse

Live API: https://bomb-defuse-hazeloseo.onrender.com/api/v1

API docs (Swagger UI): https://bomb-defuse-hazeloseo.onrender.com/api/v1/docs/

This is my own build of my group's game concept. Every commit in this repository was made by me, with Git, on my own computer or in my own Codespace.
## Documentation

The SE1 portfolio lives in `docs/`, versioned with the code.

| Document | What it holds |
|---|---|
| [Technical specification](docs/technical-spec.md) | Purpose, architecture, data, security, quality, deployment and the decisions with their reasons |
| [Data dictionary](docs/data-dictionary.md) | Every table and column, generated from the database |
| [API reference](docs/api-reference.md) | Every endpoint, generated from `src/docs/openapi.yaml` |
| [User guide](docs/user-guide.md) | Steps for players, hosts, admins and the Library Game Hub |
| [SE2 handoff](docs/se2-handoff.md) | What the frontend team needs: connection, screens and endpoints, limits and backlog |
| [Changelog](CHANGELOG.md) | One entry per version, newest first |

The six diagrams are in [`docs/diagrams/`](docs/diagrams/): use case, class, sequence, activity, ERD and architecture.

## Tech stack

| Layer | Tool |
|---|---|
| Runtime | Node.js 22 LTS or newer |
| Web framework | Express 5 |
| Database | PostgreSQL 16 or newer |
| ORM and migrations | Sequelize 6 with sequelize-cli |

## Setup

```
git clone https://github.com/hazeloseo-ux/Bomb-Defuse-api.git
cd Bomb-Defuse-api
npm install
```

Copy `.env.example` to `.env`, then put your own PostgreSQL password in `DB_PASSWORD`.

```
npm run db:create     (first time only)
npm run db:migrate
npm run db:seed
npm run db:check
npm run dev
```

## Environment variables

| Key | Example | Purpose |
|---|---|---|
| NODE_ENV | development | Which config block to use |
| PORT | 3001 | Port the API listens on (the library assigns the final port at deployment) |
| DB_HOST | 127.0.0.1 | PostgreSQL host |
| DB_PORT | 5432 | PostgreSQL port |
| DB_NAME | your_game_slug | Database name: your game slug, with underscores |
| DB_USER | postgres | Database user |
| DB_PASSWORD | (your own) | Database password. Never commit this. |
| HUB_API_KEY | dev-hub-key | Key the Library Game Hub sends to read results. The library gives the real one at deployment. |

## Endpoints

Base URL: `http://localhost:3001/api/v1`

Every error uses one shape: `{ "error": { "code": "...", "message": "..." } }`. A request that fails validation also carries `details`, a list of every problem.

Callers are identified by a login token. Register with `POST /auth/register`, log in with `POST /auth/login`, and send `Authorization: Bearer <token>` on every other request. Passwords are stored only as bcrypt hashes. The Library Game Hub sends `X-Hub-Key` instead.

### Hub Contract v1.2

| Method | Path | Who may call it | Purpose | Success |
|---|---|---|---|---|
| GET | /health | Anyone | Is the API up and can it reach the database? | 200 (503 when the database is down) |
| GET | /game-info | Anyone | Slug, name, group, developer, description, player limits, version | 200 |
| GET | /results | The Hub, with `X-Hub-Key` | Closed games, every player, and the top 3. Optional `?since=` | 200 (401 without the key) |

### Question sets (hosts only, and only the owner)

| Method | Path | Purpose | Success | Can fail with |
|---|---|---|---|---|
| GET | /question-sets | List my question sets | 200 | 401, 403 |
| POST | /question-sets | Create one. The owner is always the caller | 201 | 400, 401, 403 |
| GET | /question-sets/{id} | Read one | 200 | 400, 403, 404 |
| PATCH | /question-sets/{id} | Change title or description | 200 | 400, 403, 404 |
| DELETE | /question-sets/{id} | Delete one | 204 | 400, 403, 404, 409 QUESTION_SET_IN_USE |

### Game sessions and players

| Method | Path | Who may call it | Purpose | Success | Can fail with |
|---|---|---|---|---|---|
| GET | /game-sessions | HOST | List my games, newest first | 200 | 401, 403 |
| POST | /game-sessions | HOST | Start a game. The server makes the six-digit code | 201 | 400, 403, 404 |
| GET | /game-sessions/{code} | Anyone | Read a game by its code | 200 | 400, 404 |
| PATCH | /game-sessions/{code} | HOST who owns the game | Move the status to IN_PROGRESS or CLOSED | 200 | 400, 403, 404, 409 INVALID_STATUS_CHANGE |
| POST | /game-sessions/{code}/players | Any known account | Join a game, or rejoin it | 201 new seat, 200 same seat | 400, 401, 404, 409 |
| GET | /game-sessions/{code}/players | Anyone | List the players and their scores | 200 | 400, 404 |

A game moves forward only: WAITING to IN_PROGRESS to CLOSED, or WAITING straight to CLOSED. Closing a game makes it appear in `/results`.

### Joining a game: the questions, in this order

1. Is the account known? If not, 401 AUTH_REQUIRED.
2. Is the nickname 2 to 50 characters? If not, 400 VALIDATION_FAILED.
3. Does a game with this code exist? If not, 404 SESSION_NOT_FOUND.
4. Does this account already have a seat here? Then 200 with the same seat and score (rejoin).
5. Does this account have a seat in another game that is IN_PROGRESS? Then 409 ALREADY_IN_GAME (one game at a time).
6. Is the game still WAITING? If not, 409 SESSION_NOT_JOINABLE, or SESSION_ENDED when it is CLOSED.
7. Is the nickname free? The database decides, so two requests at the same instant cannot both win. If not, 409 NICKNAME_TAKEN.

### Playing a game

| Method | Path | Who may call it | Purpose | Success | Can fail with |
|---|---|---|---|---|---|
| GET | /game-sessions/{code}/question | Any known account | The current question and its choices, never the correct one | 200 | 400, 401, 404, 409 SESSION_NOT_RUNNING |
| POST | /game-sessions/{code}/answers | A seated player | Answer the current question with `{ question_id, choice_index }` | 201 | 400 INVALID_CHOICE, 401, 403, 404, 409 |
| GET | /game-sessions/{code}/leaderboard | Any known account | Top players, `?limit=10` (1 to 100). Equal scores share a rank | 200 | 400, 401, 404 |

The host also sends `PATCH /game-sessions/{code}` with `{ "current_position": n }` to move to the next question
(409 NOT_NEXT_QUESTION, or 409 NO_MORE_QUESTIONS after the last one). Starting a game sets question 1.

Answering checks, in this order: the game is IN_PROGRESS (409), the caller has a seat (403), the question is the
current one (409 NOT_CURRENT_QUESTION), and the choice is 0 to 3 (400). A second answer to the same question is
409 ALREADY_ANSWERED. A correct answer is worth 100 points, plus up to 50 for speed. The answer and the new score
are saved in one transaction.

### Testing

The Postman collection is in `postman/bomb-defuse.postman_collection.json`. It has 151 requests with tests.. Run the folder "Log in (run this folder first)" first: it logs in as each demo account and saves the tokens. Demo accounts (password in "Demo accounts" below): host `2099-0001`, second host `2099-0007`, players `2099-0002` and `2099-0005`, a player not seated anywhere `2099-0006`, admin `2099-0000`. Run `npm run db:reset` before running the collection.

## Demo accounts

These accounts exist on my own computer only, after `npm run db:reset`. They do not exist on the live API, because seeders do not run there.
All seeded accounts share one demo password: `oseo2525`

| School ID | Username | Role |
|---|---|---|
| 2099-0001 | teacher_host | HOST |
| 2099-0002 | rina | PLAYER |
| 2099-0003 | dale | PLAYER |
| 2099-0004 | pao | PLAYER |
| 2099-0005 | lito | PLAYER |
| 2099-0006 | mara | PLAYER |
| 2099-0007 | second_host | HOST |

## How to run the tests

The tests use their own database, `<DB_NAME>_test`, which is rebuilt from the migrations and seed data
at the start of every run. Your own data is never touched.

1. Make sure PostgreSQL is running and `.env` has your DB_ keys (no `DATABASE_URL`).
2. Install the packages: `npm install`
3. Run all tests: `npm test`
4. Run the tests with the coverage report: `npm run test:coverage`

| Kind | Folder | What it checks |
|---|---|---|
| Unit tests (`jest.mock`) | `tests/unit/` | scoring, answering rules, login and register rules, question set rules |
| HTTP tests (`supertest`) | `tests/api/` | each module through every layer: health, results, CORS, accounts, users, question sets, and a whole game (join, answers, leaderboard) |

Current result: 96 tests passing in 10 suites, 85% of lines covered.

### Scoring rule
A wrong answer is worth 0. A correct answer is worth 100 points plus a speed bonus of up to 50 that
shrinks to 0 over 30 seconds. A slow correct answer still earns the 100 base points.

## What "completed" means in my game

A player completed the game when they answered every question of the game's
question set (one answer per question, right or wrong). A player who left before
the last question did not complete the game. `/results` uses this rule, so a
completed player gets a rank and the others get `rank: null`.

## Tables

| Table | What it stores |
|---|---|
| users | Accounts (hosts and players): school_id, username, full_name, email, password_hash, role (HOST or PLAYER) |
| question_sets | A host's set of questions: title, description, host_id |
| questions | Multiple-choice questions (tool-earning or wire-cutting): text, choices A to D, correct_index |
| game_sessions | One game: 6-digit join_code, status (WAITING, IN_PROGRESS, CLOSED), time_limit_seconds, started_at, ended_at |
| players | One seat per account per game: nickname, score, defuse_progress (0 to 5), mistakes (0 to 3) |
| answers | Each submitted answer: choice_index, correct, points |
| defuse_steps | The 5 wire-cutting steps of each player: step_number, description, completed |


## Deploying to Render

The API runs on Render's free plan. The file `render.yaml` at the root of this repository (a Blueprint) describes one web service and one PostgreSQL database.

1. Push the repository to GitHub.
2. On render.com, sign in with GitHub and choose New, then Blueprint. Pick this repository and the `main` branch.
3. Render asks for four values, the ones marked `sync: false` in `render.yaml`: `HUB_API_KEY`, `CORS_ORIGINS`, `ADMIN_SCHOOL_ID` and `ADMIN_PASSWORD`. They are typed in the dashboard and are never written in this repository.
4. Click Apply and watch the logs. The start command `npm run start:render` runs the migrations, creates the admin account and starts the server.
5. Open `/api/v1/health`. It must answer `"database": "up"`.

What to know about the free plan:

- The service sleeps after 15 minutes without requests and takes about a minute to wake up.
- The free database expires 30 days after it was created (about 1 January 2027).
- There is no persistent disk, so uploaded cover pictures vanish when the service restarts.
- Seeders do not run on the live API. Log in as the admin, then register a host and players.

Documentation of every endpoint: open `/api/v1/docs/` on the live address above.

## Database scripts

| Command | What it does |
|---|---|
| npm run db:migrate | Runs migrations that have not run yet |
| npm run db:migrate:status | Lists every migration as up or down |
| npm run db:seed | Loads the seed data |
| npm run db:check | Counts the rows in every table |
| npm run db:reset | Empties the database, rebuilds every table and reloads the seed data |
| npm run check | Runs the same automatic check that GitHub runs after every push |