// HTTP tests for the question-sets module: a real request goes through the whole app to the TEST database.
// Every test makes its own accounts (a PLAYER or a HOST) and its own sets, so nothing depends on seed data
// or on another test. A HOST is made by registering, then changing the role in the test database.
const { app, request } = require('../setup/helpers');
const { sequelize } = require('../../src/models');

afterAll(() => sequelize.close());

const PASSWORD = 'Test-pass1'; // a throwaway password for accounts made by the tests only
const BASE = '/api/v1/question-sets';
let counter = 0;

const errorShape = { code: expect.any(String), message: expect.any(String) };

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

// Registers an account, sets its role BEFORE logging in, and returns its Authorization header value.
async function authFor(role) {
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
  return `Bearer ${login.body.token}`;
}

function createSet(auth, extra = {}) {
  return request(app)
    .post(BASE)
    .set('Authorization', auth)
    .send({ title: 'Test set', description: 'made by a test', ...extra });
}

// The set in a response, whether the API wraps it or not.
function setOf(res) {
  return res.body.question_set || res.body.data || res.body;
}

function idOf(res) {
  const set = setOf(res);
  return set.question_set_id ?? set.id;
}

describe('guards: only hosts may use question sets', () => {
  test('no token answers 401', async () => {
    const res = await request(app).get(BASE);

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('a player answers 403 on the list', async () => {
    const player = await authFor('PLAYER');
    const res = await request(app).get(BASE).set('Authorization', player);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('the guard runs before validation: a player sending an empty body gets 403, not 400', async () => {
    const player = await authFor('PLAYER');
    const res = await request(app).post(BASE).set('Authorization', player).send({});

    expect(res.status).toBe(403);
  });
});

describe('POST /question-sets', () => {
  test('a host creates a set (201)', async () => {
    const host = await authFor('HOST');
    const res = await createSet(host, { title: 'Capitals of Asia' });

    expect(res.status).toBe(201);
    expect(setOf(res).title).toBe('Capitals of Asia');
    expect(idOf(res)).toEqual(expect.any(Number));
  });

  test('a title that is too short answers 400 and names the field', async () => {
    const host = await authFor('HOST');
    const res = await createSet(host, { title: 'ab' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'title' })])
    );
  });

  test('a missing title answers 400', async () => {
    const host = await authFor('HOST');
    const res = await request(app).post(BASE).set('Authorization', host).send({ description: 'no title' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
  });
});

describe('GET /question-sets/:id', () => {
  test('the owner reads the set (200)', async () => {
    const host = await authFor('HOST');
    const id = idOf(await createSet(host, { title: 'My own set' }));

    const res = await request(app).get(`${BASE}/${id}`).set('Authorization', host);

    expect(res.status).toBe(200);
    expect(setOf(res).title).toBe('My own set');
  });

  test('a set that does not exist answers 404 in the error format', async () => {
    const host = await authFor('HOST');
    const res = await request(app).get(`${BASE}/2147483647`).set('Authorization', host);

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('an id that is not a number answers 400', async () => {
    const host = await authFor('HOST');
    const res = await request(app).get(`${BASE}/abc`).set('Authorization', host);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'id' })])
    );
  });
});

describe('GET /question-sets (list)', () => {
  test('answers 200 with { data, meta }', async () => {
    const host = await authFor('HOST');
    await createSet(host);

    const res = await request(app).get(`${BASE}?page=1&limit=5`).set('Authorization', host);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 5 });
    expect(res.body.meta.total).toEqual(expect.any(Number));
  });

  test('a search with no match is still 200 with an empty list', async () => {
    const host = await authFor('HOST');
    const res = await request(app).get(`${BASE}?q=zzz-no-such-set-zzz`).set('Authorization', host);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  test('a sort column that is not on the allow-list answers 400', async () => {
    const host = await authFor('HOST');
    const res = await request(app).get(`${BASE}?sort=password`).set('Authorization', host);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
  });
});

describe('PATCH and DELETE /question-sets/:id', () => {
  test('the owner changes the title (200)', async () => {
    const host = await authFor('HOST');
    const id = idOf(await createSet(host));

    const res = await request(app)
      .patch(`${BASE}/${id}`)
      .set('Authorization', host)
      .send({ title: 'A new title' });

    expect(res.status).toBe(200);
    expect(setOf(res).title).toBe('A new title');
  });

  test('a PATCH with no field to change answers 400', async () => {
    const host = await authFor('HOST');
    const id = idOf(await createSet(host));

    const res = await request(app).patch(`${BASE}/${id}`).set('Authorization', host).send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('another host may not change the set (403)', async () => {
    const owner = await authFor('HOST');
    const other = await authFor('HOST');
    const id = idOf(await createSet(owner));

    const res = await request(app)
      .patch(`${BASE}/${id}`)
      .set('Authorization', other)
      .send({ title: 'Stolen title' });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('the owner deletes the set, and it is gone afterwards (404)', async () => {
    const host = await authFor('HOST');
    const id = idOf(await createSet(host));

    const removed = await request(app).delete(`${BASE}/${id}`).set('Authorization', host);
    expect([200, 204]).toContain(removed.status);

    const again = await request(app).get(`${BASE}/${id}`).set('Authorization', host);
    expect(again.status).toBe(404);
  });
});
