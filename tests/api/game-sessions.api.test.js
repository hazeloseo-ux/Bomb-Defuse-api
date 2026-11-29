// HTTP tests for the game-sessions module: a real request goes through the whole app to the TEST database.
// Every test builds its own host, player, question set (with questions) and game, so nothing depends on seed
// data or on another test. A HOST is made by registering, then changing the role in the test database
// BEFORE logging in.
const { app, request } = require('../setup/helpers');
const { sequelize } = require('../../src/models');

jest.setTimeout(20000); // a game takes about ten requests to set up, and bcrypt is slow on purpose

afterAll(() => sequelize.close());

const PASSWORD = 'Test-pass1'; // a throwaway password for accounts made by the tests only
const SESSIONS = '/api/v1/game-sessions';
const SETS = '/api/v1/question-sets';
let counter = 0;

const errorShape = { code: expect.any(String), message: expect.any(String) };

// ---------- helpers ----------

function newAccount() {
  counter += 1;
  const digits = String((Date.now() + counter) % 100000000).padStart(8, '0');
  return {
    school_id: `${digits.slice(0, 4)}-${digits.slice(4)}`,
    full_name: 'Test Person',
    email: `person${digits}@example.com`,
    password: PASSWORD,
  };
}

async function makeUser(role) {
  const account = newAccount();
  await request(app).post('/api/v1/auth/register').send(account);
  if (role !== 'PLAYER') {
    await sequelize.query('UPDATE users SET role = :role WHERE school_id = :schoolId', {
      replacements: { role, schoolId: account.school_id },
    });
  }
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ school_id: account.school_id, password: PASSWORD });
  return { auth: `Bearer ${login.body.token}` };
}

// The object in a response, whether the API wraps it or not.
function pick(res, ...keys) {
  for (const key of keys) {
    if (res.body && res.body[key]) return res.body[key];
  }
  return res.body;
}

const idOfSet = (res) => {
  const set = pick(res, 'question_set', 'data');
  return set.question_set_id ?? set.id;
};
const idOfQuestion = (res) => {
  const question = pick(res, 'question', 'data');
  return question.question_id ?? question.id;
};
const codeOf = (res) => {
  const session = pick(res, 'session', 'data');
  return session.code ?? session.join_code;
};
const playerIdOf = (res) => {
  const player = pick(res, 'player', 'data');
  return player.player_id ?? player.id;
};

// A set with `count` questions. Every question has four choices and choice 1 is the correct one.
async function newSet(host, count = 3) {
  const created = await request(app)
    .post(SETS)
    .set('Authorization', host.auth)
    .send({ title: 'Game test set', description: 'made by a game test' });
  const setId = idOfSet(created);
  const questionIds = [];
  for (let i = 1; i <= count; i += 1) {
    const question = await request(app)
      .post(`${SETS}/${setId}/questions`)
      .set('Authorization', host.auth)
      .send({
        question_type: 'TOOL',
        question_text: `Question number ${i}?`,
        choices: ['Choice A', 'Choice B', 'Choice C', 'Choice D'],
        correct_index: 1,
      });
    questionIds.push(idOfQuestion(question));
  }
  return { setId, questionIds };
}

function patchSession(host, code, body) {
  return request(app).patch(`${SESSIONS}/${code}`).set('Authorization', host.auth).send(body);
}

// A host, a player seated in the game, a set with questions and a game. Optionally already started.
async function newGame({ started = false, questions = 3 } = {}) {
  const host = await makeUser('HOST');
  const player = await makeUser('PLAYER');
  const { setId, questionIds } = await newSet(host, questions);
  const created = await request(app)
    .post(SESSIONS)
    .set('Authorization', host.auth)
    .send({ question_set_id: setId });
  const code = codeOf(created);
  await request(app)
    .post(`${SESSIONS}/${code}/players`)
    .set('Authorization', player.auth)
    .send({ nickname: 'Tester' });
  if (started) await patchSession(host, code, { status: 'IN_PROGRESS' });
  return { host, player, setId, questionIds, code };
}

function answer(player, code, body) {
  return request(app).post(`${SESSIONS}/${code}/answers`).set('Authorization', player.auth).send(body);
}

// ---------- guards and validation ----------

describe('guards and validation', () => {
  test('no token answers 401', async () => {
    const res = await request(app).get(`${SESSIONS}/123456`);

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('a player may not create a game (403, even with an empty body)', async () => {
    const player = await makeUser('PLAYER');
    const res = await request(app).post(SESSIONS).set('Authorization', player.auth).send({});

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('a join code in the wrong shape answers 400', async () => {
    const player = await makeUser('PLAYER');
    const res = await request(app).get(`${SESSIONS}/abc`).set('Authorization', player.auth);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'code' })])
    );
  });
});

// ---------- creating a game ----------

describe('POST /sessions', () => {
  test('a host creates a game (201) with a six-digit join code', async () => {
    const host = await makeUser('HOST');
    const { setId } = await newSet(host, 1);

    const res = await request(app)
      .post(SESSIONS)
      .set('Authorization', host.auth)
      .send({ question_set_id: setId });

    expect(res.status).toBe(201);
    expect(String(codeOf(res))).toMatch(/^[1-9][0-9]{5}$/);
  });

  test('a missing question_set_id answers 400 and names the field', async () => {
    const host = await makeUser('HOST');
    const res = await request(app).post(SESSIONS).set('Authorization', host.auth).send({});

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'question_set_id' })])
    );
  });

  test('a time limit under 30 seconds answers 400', async () => {
    const host = await makeUser('HOST');
    const { setId } = await newSet(host, 1);
    const res = await request(app)
      .post(SESSIONS)
      .set('Authorization', host.auth)
      .send({ question_set_id: setId, time_limit_seconds: 10 });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'time_limit_seconds' })])
    );
  });

  test('a set that a game already uses is frozen: adding a question answers 409', async () => {
    const { host, setId } = await newGame();

    const res = await request(app)
      .post(`${SETS}/${setId}/questions`)
      .set('Authorization', host.auth)
      .send({
        question_type: 'CUT',
        question_text: 'One question too late?',
        choices: ['A', 'B', 'C', 'D'],
        correct_index: 0,
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('QUESTION_SET_IN_USE');
  });
});

// ---------- joining ----------

describe('POST /sessions/:code/players', () => {
  test('a player joins (201), and joining again returns the same seat (200)', async () => {
    const host = await makeUser('HOST');
    const player = await makeUser('PLAYER');
    const { setId } = await newSet(host, 1);
    const code = codeOf(
      await request(app).post(SESSIONS).set('Authorization', host.auth).send({ question_set_id: setId })
    );

    const first = await request(app)
      .post(`${SESSIONS}/${code}/players`)
      .set('Authorization', player.auth)
      .send({ nickname: 'Rejoiner' });
    const second = await request(app)
      .post(`${SESSIONS}/${code}/players`)
      .set('Authorization', player.auth)
      .send({ nickname: 'Rejoiner' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(playerIdOf(first)).toBeDefined();
    expect(playerIdOf(second)).toBe(playerIdOf(first));
  });

  test('a nickname that is too short answers 400', async () => {
    const { player, code } = await newGame();
    const res = await request(app)
      .post(`${SESSIONS}/${code}/players`)
      .set('Authorization', player.auth)
      .send({ nickname: 'x' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'nickname' })])
    );
  });

  test('a game that does not exist answers 404', async () => {
    const player = await makeUser('PLAYER');
    const res = await request(app)
      .post(`${SESSIONS}/999999/players`)
      .set('Authorization', player.auth)
      .send({ nickname: 'Nobody' });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject(errorShape);
  });
});

// ---------- status and the current question ----------

describe('PATCH /sessions/:code', () => {
  test('a body with neither status nor current_position answers 400', async () => {
    const { host, code } = await newGame();
    const res = await patchSession(host, code, {});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('a player may not change the status (403)', async () => {
    const { player, code } = await newGame();
    const res = await request(app)
      .patch(`${SESSIONS}/${code}`)
      .set('Authorization', player.auth)
      .send({ status: 'IN_PROGRESS' });

    expect(res.status).toBe(403);
  });

  test('the host starts the game (200)', async () => {
    const { host, code } = await newGame();
    const res = await patchSession(host, code, { status: 'IN_PROGRESS' });

    expect(res.status).toBe(200);
    expect(pick(res, 'session', 'data').status).toBe('IN_PROGRESS');
  });

  test('skipping a question answers 409 NOT_NEXT_QUESTION', async () => {
    const { host, code } = await newGame({ started: true });
    const res = await patchSession(host, code, { current_position: 3 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_NEXT_QUESTION');
  });

  test('after the last question answers 409 NO_MORE_QUESTIONS', async () => {
    const { host, code } = await newGame({ started: true });
    expect((await patchSession(host, code, { current_position: 2 })).status).toBe(200);
    expect((await patchSession(host, code, { current_position: 3 })).status).toBe(200);

    const res = await patchSession(host, code, { current_position: 4 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_MORE_QUESTIONS');
  });
});

// ---------- answering ----------

describe('POST /sessions/:code/answers', () => {
  test('before the game starts answers 409 SESSION_NOT_RUNNING', async () => {
    const { player, code, questionIds } = await newGame();
    const res = await answer(player, code, { question_id: questionIds[0], choice_index: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SESSION_NOT_RUNNING');
  });

  test('someone who is not seated in the game answers 403', async () => {
    const { code, questionIds } = await newGame({ started: true });
    const stranger = await makeUser('PLAYER');
    const res = await answer(stranger, code, { question_id: questionIds[0], choice_index: 1 });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('the question never shows which choice is correct', async () => {
    const { player, code } = await newGame({ started: true });
    const res = await request(app).get(`${SESSIONS}/${code}/question`).set('Authorization', player.auth);

    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('is_correct');
    expect(JSON.stringify(res.body)).not.toContain('correct_index');
  });

  test('a correct answer earns points and raises the score', async () => {
    const { player, code, questionIds } = await newGame({ started: true });
    const res = await answer(player, code, { question_id: questionIds[0], choice_index: 1 });

    expect([200, 201]).toContain(res.status);
    const result = pick(res, 'result', 'data');
    expect(result.correct).toBe(true);
    expect(result.points).toBeGreaterThanOrEqual(100);
    expect(result.score).toBe(result.points);
  });

  test('a wrong answer is worth 0 points', async () => {
    const { player, code, questionIds } = await newGame({ started: true });
    const res = await answer(player, code, { question_id: questionIds[0], choice_index: 0 });

    expect([200, 201]).toContain(res.status);
    const result = pick(res, 'result', 'data');
    expect(result.correct).toBe(false);
    expect(result.points).toBe(0);
  });

  test('answering the same question twice answers 409', async () => {
    const { player, code, questionIds } = await newGame({ started: true });
    await answer(player, code, { question_id: questionIds[0], choice_index: 1 });

    const res = await answer(player, code, { question_id: questionIds[0], choice_index: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('a question that is not the current one answers 409 NOT_CURRENT_QUESTION', async () => {
    const { player, code, questionIds } = await newGame({ started: true });
    const res = await answer(player, code, { question_id: questionIds[1], choice_index: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_CURRENT_QUESTION');
  });

  test('a choice outside 0 to 3 answers 400 INVALID_CHOICE', async () => {
    const { player, code, questionIds } = await newGame({ started: true });
    const res = await answer(player, code, { question_id: questionIds[0], choice_index: 5 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CHOICE');
  });

  test('a missing question_id answers 400 and names the field', async () => {
    const { player, code } = await newGame({ started: true });
    const res = await answer(player, code, { choice_index: 1 });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'question_id' })])
    );
  });

  test('after the host closes the game answers 409 SESSION_NOT_RUNNING', async () => {
    const { host, player, code, questionIds } = await newGame({ started: true });
    expect((await patchSession(host, code, { status: 'CLOSED' })).status).toBe(200);

    const res = await answer(player, code, { question_id: questionIds[0], choice_index: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SESSION_NOT_RUNNING');
  });
});

// ---------- leaderboard ----------

describe('GET /sessions/:code/leaderboard', () => {
  test('answers 200 with a list after someone has answered', async () => {
    const { player, code, questionIds } = await newGame({ started: true });
    await answer(player, code, { question_id: questionIds[0], choice_index: 1 });

    const res = await request(app)
      .get(`${SESSIONS}/${code}/leaderboard?limit=5`)
      .set('Authorization', player.auth);

    expect(res.status).toBe(200);
    expect(Array.isArray(pick(res, 'data', 'leaderboard'))).toBe(true);
  });

  test('a limit of 0 answers 400', async () => {
    const { player, code } = await newGame({ started: true });
    const res = await request(app)
      .get(`${SESSIONS}/${code}/leaderboard?limit=0`)
      .set('Authorization', player.auth);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'limit' })])
    );
  });
});
