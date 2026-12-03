# Development journey: Bomb Defuse API

Student: Hazel Ann Oseo · Section: 3-1 · Group: 9

One entry per milestone, written the week you did it. Newest at the bottom.

## M1 · Accounts, passwords and tokens
- Dates worked: Nov 15 to Nov 17, 2026 · Time spent: about 6 hours (2 hours a day for 3 days).
- Goal: Let people register and log in with a password, and protect routes with a token.
- What I built: /auth/register, /auth/login, /auth/me, and admin-only /users and /users/:id/role. Passwords are bcrypt hashes, login returns a JWT, and a new account is always a PLAYER. The Postman collection has 78 requests.
- Evidence: https://github.com/hazeloseo-ux/Bomb-Defuse-api/pull/4 · f970ef0 · 3acea4d · 7be26b6
- Problem I hit: For a long time I did not understand JWT_SECRET and the .env file. I pasted the wrong things into .env, and one line became "JWT_SECRET=JWT_SECRET=".
- How I solved it: I learned that .env holds the secret that signs tokens and it must never be committed. I removed the bad lines, added a random 64-character key with a small Node command, and checked its length was 64.
- Decision I made and why: A wrong password and an unknown school ID both answer the same 401. A user is not told which part was wrong, but nobody can guess which school IDs have accounts.
- Changes to my design set: users.role now accepts ADMIN, and users has a password_hash column.
- What I would explain to a classmate: We never store the real password, only its bcrypt hash. At login we hash what the person typed and compare the two.
- AI use: I used (an AI) to ask for help, to get step-by-step guidance, and to have parts explained to me. It suggested some code and commands. I ran, tested and checked them myself (npm run check, Postman, newman). I am still learning how they work

## M2 · The question bank
- Dates worked: Nov 18, 20 and 22, 2026 · Time spent: about 6 hours (2 hours a day for 3 days)
- Goal: Let hosts list their question sets with paging, search and sort, keep questions inside a set, and add a cover picture.
- What I built: Paging, ?q search and allow-listed sort on GET /question-sets, answered as { data, meta }. GET/POST /question-sets/:id/questions and PATCH/DELETE /question-sets/:id/questions/:questionId (owner only, one correct_index, a set used by a game is frozen, saved in a transaction). GET /question-sets/:id?include=questions in one query. PUT /question-sets/:id/cover for one PNG or JPEG up to 1 MB. A Question model, a cover_filename migration, and a Postman folder "Question bank" (94 requests in the collection).
- Evidence: https://github.com/hazeloseo-ux/Bomb-Defuse-api/pull/5 · d8b1bdc · a23ae9e · 354c808
- Problem I hit: GET /question-sets/1/questions answered 403 "belongs to another host" even though I own the set. The list function in my question service still had the old arguments, so the paging object was read as the user.
- How I solved it: I compared the controller call with the service function, saw that the arguments did not match, changed the service to list(setId, paging, user), and tested again. It answered 200.
- Decision I made and why: A question's position is the order of its question_id, so I did not add a position column. This keeps the table as designed, but a question cannot be moved. I also made the server delete an uploaded picture when the caller is not the owner, so no unused files stay in uploads.
- Changes to my design set: Questions are now an endpoint under a set, and question_sets has a nullable cover_filename column. I did not add a position column. The "too big" upload test is not in Postman, because the kit has no file over 1 MB; the API itself answers 413.
- What I would explain to a classmate: ?sort cannot be a plain parameter in SQL, so it must be one of a fixed list. That is why ?sort=password answers 400.
- AI use: Same as M1. I used an AI assistant to ask for help, to get step-by-step guidance, and to have parts explained to me. I ran, tested and checked the code myself, and I am still learning how it works.

## M3 · Gameplay
- Dates worked: Nov 22 to Nov 24, 2026 · Time spent: about 6 hours (2 hours a day for 3 days)
- Goal: Let a whole game be played: timed questions, answers checked by the server, scores and a leaderboard.
- What I built: A question_started_at migration. PATCH /game-sessions/:code accepts current_position (only the next question). GET /game-sessions/:code/question never shows correct_index. POST /game-sessions/:code/answers checks the game is running, the caller is seated, the question is the current one and the choice is 0 to 3, then saves the answer and the score in one transaction. A pure pointsFor function in src/utils/points.js. GET /game-sessions/:code/leaderboard?limit=10 with shared ranks. A new "completed" rule for /results. A Postman folder "Play a whole game" (57 requests; the collection has 151 requests and 312 tests, 0 failed). I also added setCover to the question-set service, which M2 was missing.
- Evidence: https://github.com/hazeloseo-ux/Bomb-Defuse-api/pull/6 · dfe693e · 4df8fb3 · 67d6ac7
- Problem I hit: After I added the unique rule on answers, the seed failed and line D turned red on GitHub: Key (player_id, question_id)=(2, 2) already exists. My Postman run also stopped with ECONNRESET, because node --watch restarted the server in the middle of the run.
- How I solved it: I ran npm run check on my computer and read the error. The demo seeder gave one player a right and a wrong answer to the same question, so I changed it to put wrong answers only on questions not yet answered. For the restarts I ran the Postman collection against npm start instead of npm run dev.
- Decision I made and why: A player answers a question once, and the database decides it with the unique rule uq_one_answer, so two requests at the same instant cannot both win. It answers 409 ALREADY_ANSWERED. I also decided that "completed" means the player answered every question of the set, because nothing in my endpoints updates defuse_progress. The cost is that a player who answers everything wrongly still counts as completed.
- Changes to my design set: The status is IN_PROGRESS, not RUNNING, and the paths are /game-sessions/:code/..., not /sessions/:code/..., because my Week 7 table already used them. New constraint uq_one_answer on answers. The answer body is { question_id, choice_index }. The README now defines "completed". I dropped no endpoint.
- What I would explain to a classmate: The server decides time and score. The client sends only question_id and choice_index, because anything a client sends can be edited.
- AI use: Same as M1 and M2. I used an AI assistant to ask for help, to get step-by-step guidance, and to have parts explained to me. I ran, tested and checked the code myself, and I am still learning how it works.

## M4 · Automated tests and server preparation
- Dates worked: Nov 27 to Nov 29, 2026 · Time spent: about 6 hours (2 hours a day for 3 days)
- Goal: Prepare the server for deployment (CORS, helmet, DATABASE_URL, start:render, render.yaml) and write automated tests with at least 60% line coverage.
- What I built: On feature/deploy-prep: trust proxy, helmet, a CORS allow-list, env.js that connects with DATABASE_URL and SSL, the start:render script, and the two service names in render.yaml. On feature/tests: the Jest settings and scripts, a separate test database (`<DB_NAME>_test`), four unit test files (answer, auth and question services, and the scoring rule) and four HTTP test files with supertest (auth, users, question sets, game sessions), and "How to run the tests" in the README. Result: 96 tests in 10 suites, 85.81% of lines covered.
- Evidence: https://github.com/hazeloseo-ux/Bomb-Defuse-api/pull/7 · https://github.com/hazeloseo-ux/Bomb-Defuse-api/pull/8 · fc442ea · 7fd3867 · a10cf4b · 88c3a61 · b952577
- Problem I hit: My first run of the game-sessions HTTP tests failed 26 of 27 tests with 404, because the tests used /sessions but my routes are mounted at /game-sessions. Three auth tests also failed, because a 400 answer carries a details list that the test did not expect.
- How I solved it: I read src/routes/index.js, which maps every URL, and changed one path constant in the test file. For the details list I changed toEqual to toMatchObject and checked the field name inside details.
- Decision I made and why: My scoring rule differs from the module's example: a correct answer is 100 points plus a speed bonus of up to 50 over 30 seconds, and there is no "late means 0". The cost is that a slow correct answer still earns 100. I also replaced the "two correct choices" test with INVALID_CHOICE, because each of my questions has one correct_index. Every HTTP test makes its own accounts and sets, so tests do not depend on the seed data or on each other. The cost is that the tests take longer to run.
- Changes to my design set: none.
- What I would explain to a classmate: A unit test fakes everything a function talks to with jest.mock, so it runs without a database and checks one rule. An HTTP test sends a real request through every layer to a separate test database, so my own data is never touched. Coverage shows which lines ran, not that they are correct.
- AI use: Same as M1 to M3. I used an AI assistant to write the first version of the test files from my service and route code, and to explain jest.mock and supertest. I ran every test, read the failures, and changed the demo password in tests/setup/helpers.js to my own. 

## M5 · API documentation and deployment
## M5 · API documentation and deployment
- Dates worked: [petsa, halimbawa Nov 30 to Dec 2, 2026] · Time spent: about [oras mo] hours
- Goal: Document every endpoint with OpenAPI and Swagger UI, and put the API live on Render.
- What I built: On feature/api-docs: the docs routes mounted before currentUser in src/routes/index.js, src/docs/openapi.yaml describing 27 operations (accounts, users, game sessions, question sets and the Hub endpoints) with schemas, parameters, request examples and error responses, the Swagger page named after my own game, and the OpenAPI tests switched on. On feature/deploy: the live API address, the check badge, the docs link and the "Deploying to Render" guide in the README. Live API: https://bomb-defuse-hazeloseo.onrender.com/api/v1
- Evidence: https://github.com/hazeloseo-ux/Bomb-Defuse-api/pull/9 · [link ng PR ng feature/deploy] · 4674277 · 03ee0bc · e51f6d2 · 532cf87 · ffc20ee
- Problem I hit: [isang totoong problema, halimbawa sa Swagger UI, sa Authorize, o sa pag-deploy sa Render]
- How I solved it: [ano ang sinubukan mo, ano ang gumana, saan mo nakita ang sagot]
- Decision I made and why: [isang desisyon na ikaw ang gumawa at ang kapalit nito, halimbawa kung paano mo isinulat ang mga error response]
- Changes to my design set: none
- What I would explain to a classmate: [isang ideya mula sa Learn box ng M5, sa sarili mong salita, halimbawa kung bakit may components ang OpenAPI o kung bakit natutulog ang Render free plan]
- AI use: I used an AI assistant to help write the first version of openapi.yaml from my routes, validators and services, and to explain Swagger UI. I tried every operation in Swagger UI myself and corrected what differed."
## M6 · The SE1 portfolio and the release

## M7 · The Test Report
