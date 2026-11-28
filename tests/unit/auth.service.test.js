// Unit tests for the login and register rules. The database, bcrypt and the token are faked.
const jwt = require('jsonwebtoken');

jest.mock('../../src/repositories/user.repository', () => ({ create: jest.fn(), findForLogin: jest.fn() }));
jest.mock('../../src/security/password', () => ({ hash: jest.fn(), matches: jest.fn() }));
jest.mock('../../src/security/token', () => ({ issue: jest.fn() }));

const userRepository = require('../../src/repositories/user.repository');
const password = require('../../src/security/password');
const token = require('../../src/security/token');
const { register, login } = require('../../src/services/auth.service');

beforeEach(() => jest.resetAllMocks());

async function failureOf(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the login to fail, but it succeeded');
}

test('a wrong password and an unknown school ID throw the same error', async () => {
  password.matches.mockResolvedValue(false);

  userRepository.findForLogin.mockResolvedValue({ user_id: 1, password_hash: 'hash' });
  const wrongPassword = await failureOf(login({ school_id: '2024-0001', password: 'wrong-pass1' }));

  userRepository.findForLogin.mockResolvedValue(null);
  const unknownId = await failureOf(login({ school_id: '9999-9999', password: 'wrong-pass1' }));

  expect(wrongPassword.code).toBe('INVALID_CREDENTIALS');
  expect(unknownId.code).toBe(wrongPassword.code);
  expect(unknownId.message).toBe(wrongPassword.message);
});

test('an unknown school ID still runs the password check, against null', async () => {
  userRepository.findForLogin.mockResolvedValue(null);
  password.matches.mockResolvedValue(false);

  await failureOf(login({ school_id: '9999-9999', password: 'whatever1' }));

  expect(password.matches).toHaveBeenCalledWith('whatever1', null);
  expect(token.issue).not.toHaveBeenCalled();
});

test('a correct login returns a Bearer token with its lifetime', async () => {
  const user = { user_id: 1, password_hash: 'hash' };
  userRepository.findForLogin.mockResolvedValue(user);
  password.matches.mockResolvedValue(true);
  token.issue.mockReturnValue(jwt.sign({ sub: 1 }, 'test-secret', { expiresIn: '1h' }));

  const result = await login({ school_id: '2024-0001', password: 'right-pass1' });

  expect(result.token_type).toBe('Bearer');
  expect(result.expires_in).toBe(3600);
  expect(result.user).toBe(user);
});

test('register always creates a PLAYER, even when the body asks for ADMIN', async () => {
  password.hash.mockResolvedValue('hashed');

  await register({
    school_id: '2024-0002',
    full_name: 'Test Student',
    email: 'test@example.com',
    password: 'secret-pass1',
    role: 'ADMIN',
  });

  expect(userRepository.create).toHaveBeenCalledWith(
    expect.objectContaining({ role: 'PLAYER', password_hash: 'hashed' })
  );
});

test('register stores only the hash, never the plain password', async () => {
  password.hash.mockResolvedValue('hashed');

  await register({ school_id: '2024-0002', full_name: 'T', email: 't@example.com', password: 'secret-pass1' });

  const saved = userRepository.create.mock.calls[0][0];
  expect(saved.password).toBeUndefined();
  expect(JSON.stringify(saved)).not.toContain('secret-pass1');
});
