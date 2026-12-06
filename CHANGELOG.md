# Changelog

All notable changes, newest first.

## 1.0.0 (Weeks 15 to 16): OpenAPI, the live API and the SE1 portfolio
- Described every endpoint in `openapi.yaml` (27 operations), with Swagger UI at `/docs/` and `GET /openapi.json`
- Deployed the API and its database to Render and added the live address, the check badge and the Render guide to the README
- Added the `docs:dictionary` and `docs:api` scripts and generated the data dictionary and the API reference
- Wrote the technical specification, the user guide and the SE2 handoff
- Added the six diagrams (use case, class, sequence, activity, ERD, architecture)

## 0.4.0 (Week 14): tests and deployment preparation
- Added Jest unit tests for answering, login and register, frozen sets and ownership, and scoring
- Added supertest HTTP tests for accounts, question sets, the admin routes and a whole game
- Added `helmet`, a CORS allow-list and trust proxy
- Connected to the database with `DATABASE_URL` and optional SSL
- Added `start:render` and named the Render service and database

## 0.3.0 (Week 13): question bank and gameplay
- Paginated, sorted and searched the question set list
- Added questions under a question set, saved with transactions, and `?include=questions` on one set
- Added the cover picture upload for a question set
- Added changing the game status, moving to the next question, `GET /game-sessions/{code}/question`, `POST /game-sessions/{code}/answers` and the leaderboard
- Defined when a player completed a game, and used it for `/results`
- Added the Question bank and Play a whole game folders to the Postman collection

## 0.2.0 (Week 12): accounts, passwords and tokens
- Replaced the fake demo password hashes with real bcrypt hashes
- Added register and login with login tokens, and mapped a taken school ID or email to 409
- Allowed the `ADMIN` role and added the admin-only `/users` routes (list accounts, change a role)
- Required a login to read a game and its players
- Made the Postman collection log in with tokens and added the Accounts folder

## 0.1.0 (Weeks 10 to 11): foundation
- Added the migrations for all seven tables, and seeded accounts and a finished game
- Added question set create, read, update and delete with validation and a Postman collection
- Added game sessions, joining and rejoining, and one game at a time per account
- Rejected empty PATCH requests and out-of-range ids, and aligned the join code rule