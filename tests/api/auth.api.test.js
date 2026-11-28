// HTTP tests for the auth module: a real request goes through the whole app to the TEST database.
// Every test creates its own account with a new school ID and email, so tests never depend on each other
// or on the seed data.
const { app, request } = require('../setup/helpers');
const { sequelize } = require('../../src/models');

afterAll(() => sequelize.close());

const PASSWORD = 'Test-pass1'; // a throwaway password for accounts made by the tests only
let counter = 0;

// A school ID shaped like 1234-5678 that no other test has used in this run.
function newAccount(extra = {}) {
  counter += 1;
  const digits = String((Date.now() + counter) % 100000000).padStart(8, '0');
  return {
    school_id: `${digits.slice(0, 4)}-${digits.slice(4)}`,
    full_name: 'Test Student',
    email: `student${digits}@example.com`,
    password: PASSWORD,
    ...extra,
  };
}

const errorShape = { code: expect.any(String), message: expect.any(String) };

describe('POST /auth/register', () => {
  test('creates a PLAYER and never returns a password or its hash', async () => {
    const account = newAccount();
    const res = await request(app).post('/api/v1/auth/register').send(account);

    expect(res.status).toBe(201);
    expect(res.body.user.school_id).toBe(account.school_id);
    expect(res.body.user.role).toBe('PLAYER');
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('a body that asks for role ADMIN still creates a PLAYER', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(newAccount({ role: 'ADMIN' }));

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('PLAYER');
  });

  test('a school ID that is already taken answers 409', async () => {
    const account = newAccount();
    await request(app).post('/api/v1/auth/register').send(account);

    const other = newAccount({ school_id: account.school_id });
    const res = await request(app).post('/api/v1/auth/register').send(other);

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual(errorShape);
  });

  test('an email that is already taken answers 409', async () => {
    const account = newAccount();
    await request(app).post('/api/v1/auth/register').send(account);

    const other = newAccount({ email: account.email });
    const res = await request(app).post('/api/v1/auth/register').send(other);

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual(errorShape);
  });

  test('a weak password (no number) answers 400', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(newAccount({ password: 'onlyletters' }));

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'password' })])
    );
  });

  test('a school ID in the wrong shape answers 400', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(newAccount({ school_id: 'abc' }));

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'school_id' })])
    );
  });
});

describe('POST /auth/login', () => {
  test('a correct login answers 200 with a Bearer token and no hash', async () => {
    const account = newAccount();
    await request(app).post('/api/v1/auth/register').send(account);

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ school_id: account.school_id, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.token_type).toBe('Bearer');
    expect(res.body.expires_in).toEqual(expect.any(Number));
    expect(res.body.user.school_id).toBe(account.school_id);
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('a wrong password and an unknown school ID get the same 401', async () => {
    const account = newAccount();
    await request(app).post('/api/v1/auth/register').send(account);

    const wrongPassword = await request(app)
      .post('/api/v1/auth/login')
      .send({ school_id: account.school_id, password: 'Wrong-pass1' });
    const unknownId = await request(app)
      .post('/api/v1/auth/login')
      .send({ school_id: '0000-0000', password: 'Wrong-pass1' });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknownId.status).toBe(401);
    expect(unknownId.body).toEqual(wrongPassword.body);
  });

  test('a school ID sent as an object is refused (400) before it reaches a query', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ school_id: { $ne: '' }, password: PASSWORD });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject(errorShape);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'school_id' })])
    );
  });
});

describe('GET /auth/me', () => {
  async function registeredToken() {
    const account = newAccount();
    await request(app).post('/api/v1/auth/register').send(account);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ school_id: account.school_id, password: PASSWORD });
    return { account, token: login.body.token };
  }

  test('with a valid token answers 200 with the caller', async () => {
    const { account, token } = await registeredToken();
    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.school_id).toBe(account.school_id);
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('with no token answers 401', async () => {
    const res = await request(app).get('/api/v1/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual(errorShape);
  });

  test('with a changed token answers 401 INVALID_TOKEN', async () => {
    const { token } = await registeredToken();
    const [header, payload, signature] = token.split('.');
    const changed = `${header}.${payload}.${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;

    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${changed}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  test('the old X-Demo-User header no longer identifies anyone (401)', async () => {
    const res = await request(app).get('/api/v1/auth/me').set('X-Demo-User', '2024-0001');

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual(errorShape);
  });
});
