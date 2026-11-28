// Unit tests for the rules of answer.service.submit. Everything it talks to is faked,
// so there is no database and each test runs in milliseconds.
jest.mock('../../src/models', () => ({ sequelize: { transaction: jest.fn() } }));
jest.mock('../../src/services/game-sessions.service', () => ({ findOrFail: jest.fn() }));
jest.mock('../../src/repositories/player.repository', () => ({ findSeat: jest.fn(), addScore: jest.fn() }));
jest.mock('../../src/repositories/question.repository', () => ({ findByPosition: jest.fn() }));
jest.mock('../../src/repositories/answer.repository', () => ({ create: jest.fn() }));
jest.mock('../../src/utils/points', () => ({ pointsFor: jest.fn() }));

const { sequelize } = require('../../src/models');
const gameSessionsService = require('../../src/services/game-sessions.service');
const playerRepository = require('../../src/repositories/player.repository');
const questionRepository = require('../../src/repositories/question.repository');
const answerRepository = require('../../src/repositories/answer.repository');
const { pointsFor } = require('../../src/utils/points');
const { submit } = require('../../src/services/answer.service');

const user = { user_id: 7 };
const body = { question_id: 11, choice_index: 2 };
let session;
let seat;
const question = { question_id: 11, correct_index: 2 };

beforeEach(() => {
  jest.resetAllMocks();
  sequelize.transaction.mockImplementation((work) => work({}));
  session = {
    session_id: 1,
    status: 'IN_PROGRESS',
    question_set_id: 3,
    current_position: 1,
    question_started_at: new Date(1_000_000),
  };
  seat = { player_id: 5, score: 0, reload: jest.fn() };
  gameSessionsService.findOrFail.mockResolvedValue(session);
  playerRepository.findSeat.mockResolvedValue(seat);
  questionRepository.findByPosition.mockResolvedValue(question);
});

afterEach(() => jest.restoreAllMocks());

test('a game that is not running refuses the answer (409) before anything else is checked', async () => {
  session.status = 'WAITING';
  await expect(submit('ABC123', body, user)).rejects.toMatchObject({ code: 'SESSION_NOT_RUNNING' });
  expect(playerRepository.findSeat).not.toHaveBeenCalled();
  expect(answerRepository.create).not.toHaveBeenCalled();
});

test('a player who is not seated is refused (403) and nothing is saved', async () => {
  playerRepository.findSeat.mockResolvedValue(null);
  await expect(submit('ABC123', body, user)).rejects.toThrow('You are not seated in this game.');
  expect(answerRepository.create).not.toHaveBeenCalled();
  expect(playerRepository.addScore).not.toHaveBeenCalled();
});

test('an answer to a question that is not the current one is refused (409)', async () => {
  await expect(submit('ABC123', { ...body, question_id: 99 }, user)).rejects.toMatchObject({
    code: 'NOT_CURRENT_QUESTION',
  });
  expect(answerRepository.create).not.toHaveBeenCalled();
});

test('a choice outside 0 to 3 is refused (400)', async () => {
  await expect(submit('ABC123', { ...body, choice_index: 5 }, user)).rejects.toMatchObject({
    code: 'INVALID_CHOICE',
  });
  expect(answerRepository.create).not.toHaveBeenCalled();
});

test('the server measures the time: elapsed comes from question_started_at, not from the client', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(1_010_000); // 10 000 ms after the question started
  pointsFor.mockReturnValue(750);
  seat.reload.mockImplementation(async () => { seat.score = 750; });

  const result = await submit('ABC123', body, user);

  expect(pointsFor).toHaveBeenCalledWith(question, true, 10_000);
  expect(answerRepository.create).toHaveBeenCalledWith(
    expect.objectContaining({ player_id: 5, question_id: 11, correct: true, points: 750 }),
    expect.anything()
  );
  expect(playerRepository.addScore).toHaveBeenCalledWith(seat, 750, expect.anything());
  expect(result).toEqual({ correct: true, points: 750, score: 750 });
});

test('a wrong answer is saved with 0 points and the score is not increased', async () => {
  pointsFor.mockReturnValue(0);

  const result = await submit('ABC123', { ...body, choice_index: 1 }, user);

  expect(pointsFor).toHaveBeenCalledWith(question, false, expect.any(Number));
  expect(answerRepository.create).toHaveBeenCalledWith(
    expect.objectContaining({ correct: false, points: 0 }),
    expect.anything()
  );
  expect(playerRepository.addScore).not.toHaveBeenCalled();
  expect(result.correct).toBe(false);
});
