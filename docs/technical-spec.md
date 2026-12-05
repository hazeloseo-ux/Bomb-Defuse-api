# Technical specification: Bomb Defuse API

Version 1.0.0, SE1 final build. Developer: Hazel Ann G. Oseo (hazeloseo-ux), BSCS 3-1. Group: Group 9.

## 1. Purpose and scope

Bomb Defuse is a tournament quiz game for the SorSU Bulan Campus library. A host builds question sets and starts a game, which gets a six-digit join code. Players join with an account and a nickname, answer each question in turn, and try to defuse their bomb while keeping their mistakes low. The Library Game Hub reads the closed games, every player's result and the top three through `GET /results`, and the game's details through `GET /game-info`.

SE1 covers the backend: this REST API, its PostgreSQL database, its tests and its documentation. SE2 will add the frontend that players and hosts use, built on the endpoints in `api-reference.md`.

## 2. Architecture

![Architecture](diagrams/architecture.png)

A request enters `app.js`, which runs the same middleware in the same order every time: `morgan` logs one line, `helmet` adds safe headers, `cors` checks the origin against the allowed list, and `express.json()` turns the body into `req.body`. Files in `/uploads` are served as public pictures. The request then reaches the router under `/api/v1`. Each route is one line: a guard (`requireUser`, with a role such as `HOST` when only that role may call it), the validator rules, the `validate` middleware, and then the controller. The controller calls a service, the service applies the game rules and calls a repository, and the repository talks to the database through the models. If nothing matches, `notFound` answers 404; anything thrown on the way is turned into the standard error response by `errorHandler`.

| Layer | Folder | Responsibility | Never |
|---|---|---|---|
|| Routes | `src/routes` | Map a verb and path to its guard, validator rules and controller, one line per endpoint. | Hold logic, read the database or build a response. |
| Validators | `src/validators` | Describe what each input must look like (body, params, query) for the `validate` middleware. | Touch the database or decide game rules. |
| Controllers | `src/controllers` | Read the request, call one service and send the HTTP status and body. | Contain game rules or talk to the database. |
| Services | `src/services` | Apply the rules of the game (who may do what, which status change is allowed, scoring) and throw errors with a code. | Know about `req` and `res`, or write SQL. |
| Repositories | `src/repositories` | Read and write the database through the models and return plain data. | Decide business rules or send HTTP responses. |
| Models | `src/models` | Describe the tables and their columns. | Hold business rules or HTTP code. |
## 3. Data

The database has seven tables: `users`, `question_sets`, `questions`, `game_sessions`, `players`, `answers` and `defuse_steps`. Every column, its type, its rules and its meaning are listed in [data-dictionary.md](data-dictionary.md), which is generated from the database itself so it always matches the migrations.

![ERD](diagrams/erd.png)

The database enforces its rules by itself, so no request can break them even if the code has a bug. When a rule is broken, `src/errors/constraint-map.js` turns the constraint name into the answer the client hears:

| Rule in the database | Constraint | Code in `constraint-map.js` | Status |
|---|---|---|---|
| A nickname is used once per game | `uq_player_nickname` | `NICKNAME_TAKEN` | 409 |
| An account has one seat per game | `uq_one_seat` | `ALREADY_SEATED` | 409 |
| A player answers each question once | `uq_one_answer` | `ALREADY_ANSWERED` | 409 |
| A join code is used once | `game_sessions_join_code_key` | `CODE_UNAVAILABLE` | 409 |
| A question set used in a game cannot be deleted | `game_sessions_question_set_id_fkey` | `QUESTION_SET_IN_USE` | 409 |
| A school ID has one account | `users_school_id_key` | `SCHOOL_ID_TAKEN` | 409 |
| A username is used once | `users_username_key` | `SCHOOL_ID_TAKEN` | 409 |
| An email has one account | `users_email_key` | `EMAIL_TAKEN` | 409 |

The other foreign keys (`ON DELETE CASCADE` or `RESTRICT`) and the CHECK rules (score and points never negative, `defuse_progress` and `mistakes` within their range, `correct_index` and `choice_index` within range, valid `status`, `role` and `question_type`) are enforced by the database too and are listed per column in the data dictionary. They have no entry in `constraint-map.js`; the validators and services check the same limits before a request reaches the database.

## 4. Security

| Concern | Decision |
|---|---|
| Passwords | Stored only as bcrypt hashes (`bcryptjs`, cost factor 10); the plain password is never saved or returned. When an account does not exist, the login still compares the password against a dummy hash, so an unknown account is checked the same way as a known one. |
| Login and tokens | A successful login returns a JSON Web Token signed with HS256 and a secret from `JWT_SECRET`, which lives in the environment and never in the repository. The token expires after 1 hour by default (`JWT_EXPIRES_IN`) and is sent as `Authorization: Bearer <token>`. Verification accepts only HS256. |
| Roles | Each account has one role (`PLAYER` by default, or `HOST` or `ADMIN`), stored in `users.role` and limited by a CHECK rule in the database. Every route names its guard: `requireUser()` lets any known account in, and `requireUser('HOST')` lets only that role in. A caller with no known account gets 401; a known account with the wrong role gets 403 and a message that lists the roles allowed. |
| Input | Every endpoint that accepts input has validator rules (`express-validator`) that check the type, length and shape of the body, params and query, for example `full_name` up to 100 characters, `school_id` required and trimmed, and `current_position` a positive whole number. The `validate` middleware runs between the rules and the controller, so a bad request is rejected with 400 before any service runs. The database CHECK rules are a second guard behind the validators. |
| Your game's trust boundary | The client sends only `question_id` and `choice_index`. The server decides everything else: whether the answer is correct, the points (100 for a correct answer, plus a speed bonus of up to 50 that shrinks to 0 over 30 seconds), and the time taken, measured from `question_started_at`, which the server sets when a question is shown. The server also makes the six-digit join code, moves the game from question to question (the host can only go to the next number), and never sends the correct choice in `GET /game-sessions/{code}/question`. |
| Browsers (CORS) | A browser may call the API only from an origin in `CORS_ORIGINS`, a comma-separated list set in the environment (it is required, so the server will not start without it). `cors` in `app.js` allows a request when its origin is on that list or when it has no origin at all (tools such as Postman or the Hub's server). Any other origin gets no CORS headers, so the browser blocks the response. |
| The Hub | The Library Game Hub does not log in. It sends the key in the `X-Hub-Key` header, and `hub-key.js` compares it with `HUB_API_KEY` from the environment using a constant-time comparison. A missing or wrong key gets 401 `HUB_KEY_REQUIRED`. Results are never public, because the library exchanges XP for real services. |
## 5. Quality

The project has 99 Jest tests in 11 suites, and all of them pass: 25 unit tests (5 suites in `tests/unit`) for the pure rules and services such as scoring, and 74 HTTP tests (6 suites in `tests/api`, using `supertest`) that send requests through every layer. Coverage is 87.19%. The Postman collection has 151 requests and 312 tests, and its last run had 0 failed. `npm run check` runs the same automatic check that GitHub runs after every push, lines A to O, and the build is only done when the whole check is green on `main`.

## 6. Deployment

The API runs on Render, described by the Blueprint in `render.yaml`: one free web service (`bomb-defuse-hazeloseo`, Node, Singapore region) and one free PostgreSQL database (`bomb-defuse-hazeloseo-db`, database name `bomb_defuse`). The build command is `npm ci`. The start command is `npm run start:render`, which runs three steps in order: `sequelize-cli db:migrate` brings the database schema up to date, `scripts/create-admin.js` creates the admin account from `ADMIN_SCHOOL_ID` and `ADMIN_PASSWORD`, and `node src/server.js` starts the server. Render checks `/api/v1/health` to know the service is up. The live address is https://bomb-defuse-hazeloseo.onrender.com/api/v1. The service reads `DATABASE_URL` from the database, uses SSL (`DB_SSL=true`), and generates `JWT_SECRET` itself. `HUB_API_KEY`, `CORS_ORIGINS`, `ADMIN_SCHOOL_ID` and `ADMIN_PASSWORD` are typed in the dashboard and never written in the repository. The database accepts connections only from services inside Render (`ipAllowList` is empty).

Free-plan limits that affect this project:

- The web service spins down after 15 minutes without traffic, and the next request waits about a minute while it starts again.
- The filesystem is temporary, so pictures uploaded to `/uploads` are lost when the service redeploys, restarts or spins down.
- The free database expires 30 days after it was created, holds at most 1 GB and has no backups.
- Render may restart the free web service or database at any time.

## 7. Decisions and their reasons

| The database enforces its own rules (UNIQUE, CHECK, foreign keys), and `constraint-map.js` turns a broken rule into a clear 409 | A rule in the database holds even when the code has a bug or two requests arrive at the same moment. Cost accepted: each rule has to be written twice, once in a migration and once as an error message. | Checking every rule only in the services, which is simpler to write but can be beaten by two requests at once |
| The server measures time and works out the points; the client sends only `question_id` and `choice_index` | A player cannot send a fake time or a fake score. Cost accepted: answers are measured with the server's clock, so a slow connection counts against the player. | Letting the client send its own time and points, which is fairer on slow connections but easy to cheat |
| The code is split into routes, validators, controllers, services, repositories and models | Each layer has one job, so a rule can be tested without HTTP and changed without touching the database code. Cost accepted: a small feature touches several files. | Putting the logic in the route handlers, which is faster to write but hard to test |
| Players use a login token, and the Hub uses a separate `X-Hub-Key` | The Hub is a program and not a person, so it needs no account, and its key can be changed without touching any player's login. Cost accepted: a second secret to keep safe in the environment. | One login system for everyone, with the Hub as a special account |
| The API runs on Render's free plan | It costs nothing and deploys from the repository with one Blueprint. Cost accepted: the service sleeps after 15 minutes without traffic and takes about a minute to wake, uploaded pictures are lost on restart, and the free database expires after 30 days. | A paid plan, which stays awake and keeps the database, but costs money each month |