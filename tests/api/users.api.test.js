// HTTP tests for the users module (admin-only): a real request goes through the whole app to the TEST database.
// Every test makes its own accounts. A HOST or ADMIN is made by registering, then changing the role in the
// test database BEFORE logging in, so no seed data and no real password is needed.
const { app, request } = require('../setup/helpers');
const { sequelize } = require('../../src/models');

afterAll(() => sequelize.close());

const PASSWORD = 'Test-pass1'; // a throwaway password for accounts made by the tests only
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

// Registers an account and returns { auth, id, account }. For HOST or ADMIN the role is set before login.
async function makeUser(role) {
  const account = newAccount();
  const registered = await request(app).post('/api/v1/auth/register').send(account);
  const id = registered.body.user.user_id ?? registered.body.user.id;
  if (role !== 'PLAYER') {
    await sequelize.query('UPDATE users SET role = :role WHERE school_id = :schoolId', {
      replacements: { role, schoolId: account.school_id },
    });
  }
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ school_id: account.school_id, password: PASSWORD });
  return { auth: `Bearer ${login.body.token}`, id, account };
}

describe('guards: only admins may manage accounts', () => {
  test('no token answers 401', async () => {
    const res = await request(app).get('/api/v1/users');

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('a player answers 403 on the list', async () => {
    const player = await makeUser('PLAYER');
    const res = await request(app).get('/api/v1/users').set('Authorization', player.auth);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('a host answers 403 on the list', async () => {
    const host = await makeUser('HOST');
    const res = await request(app).get('/api/v1/users').set('Authorization', host.auth);

    expect(res.status).toBe(403);
  });

  test('the guard runs before validation: a player sending a bad role gets 403, not 400', async () => {
    const player = await makeUser('PLAYER');
    const target = await makeUser('PLAYER');
    const res = await request(app)
      .patch(`/api/v1/users/${target.id}/role`)
      .set('Authorization', player.auth)
      .send({ role: 'KING' });

    expect(res.status).toBe(403);
  });
});

describe('GET /users', () => {
  test('an admin lists the accounts (200) and no password hash is sent', async () => {
    const admin = await makeUser('ADMIN');
    const res = await request(app).get('/api/v1/users').set('Authorization', admin.auth);

    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('password_hash');
  });
});

describe('PATCH /users/:id/role', () => {
  test('an admin promotes a player to HOST (200), and the new host can use host routes', async () => {
    const admin = await makeUser('ADMIN');
    const player = await makeUser('PLAYER');

    const res = await request(app)
      .patch(`/api/v1/users/${player.id}/role`)
      .set('Authorization', admin.auth)
      .send({ role: 'HOST' });

    expect(res.status).toBe(200);
    expect((res.body.user || res.body).role).toBe('HOST');

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ school_id: player.account.school_id, password: PASSWORD });
    const sets = await request(app)
      .get('/api/v1/question-sets')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(sets.status).toBe(200);
  });

  test('a role that does not exist answers 400 and names the field', async () => {
    const admin = await makeUser('ADMIN');
    const player = await makeUser('PLAYER');

    const res = await request(app)
      .patch(`/api/v1/users/${player.id}/role`)
      .set('Authorization', admin.auth)
      .send({ role: 'KING' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'role' })])
    );
  });

  test('an id that is not a number answers 400', async () => {
    const admin = await makeUser('ADMIN');
    const res = await request(app)
      .patch('/api/v1/users/abc/role')
      .set('Authorization', admin.auth)
      .send({ role: 'HOST' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'id' })])
    );
  });

  test('an account that does not exist answers 404', async () => {
    const admin = await makeUser('ADMIN');
    const res = await request(app)
      .patch('/api/v1/users/2147483647/role')
      .set('Authorization', admin.auth)
      .send({ role: 'HOST' });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject(errorShape);
  });

  test('an admin who changes their own role answers 409', async () => {
    const admin = await makeUser('ADMIN');
    const res = await request(app)
      .patch(`/api/v1/users/${admin.id}/role`)
      .set('Authorization', admin.auth)
      .send({ role: 'PLAYER' });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject(errorShape);
  });
});
