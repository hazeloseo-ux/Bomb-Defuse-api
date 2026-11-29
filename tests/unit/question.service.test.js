// Unit tests for the rules of questions inside a set: frozen (409), owner only, set chosen by the server.
jest.mock('../../src/models', () => ({ sequelize: { transaction: jest.fn() } }));
jest.mock('../../src/repositories/question.repository', () => ({
  create: jest.fn(),
  countGamesUsingSet: jest.fn(),
}));
jest.mock('../../src/services/question-set.service', () => ({ get: jest.fn() }));

const { sequelize } = require('../../src/models');
const questionRepository = require('../../src/repositories/question.repository');
const questionSetService = require('../../src/services/question-set.service');
const { create } = require('../../src/services/question.service');

const user = { user_id: 7 };
const data = { prompt: 'What is 2 + 2?', choices: ['3', '4', '5', '6'], correct_index: 1 };

beforeEach(() => {
  jest.resetAllMocks();
  sequelize.transaction.mockImplementation((work) => work({}));
  questionSetService.get.mockResolvedValue({ question_set_id: 3 });
});

test('a set already used by a game is frozen (409) and nothing is created', async () => {
  questionRepository.countGamesUsingSet.mockResolvedValue(2);

  await expect(create(3, data, user)).rejects.toMatchObject({ code: 'QUESTION_SET_IN_USE' });
  expect(questionRepository.create).not.toHaveBeenCalled();
});

test('someone who may not touch the set stops the request before any check or insert', async () => {
  questionSetService.get.mockRejectedValue(new Error('not the owner'));

  await expect(create(3, data, user)).rejects.toThrow('not the owner');
  expect(questionRepository.countGamesUsingSet).not.toHaveBeenCalled();
  expect(questionRepository.create).not.toHaveBeenCalled();
});

test('the four choices become four columns, and the client cannot pick the set', async () => {
  questionRepository.countGamesUsingSet.mockResolvedValue(0);

  await create(3, { ...data, question_set_id: 99 }, user);

  expect(questionRepository.create).toHaveBeenCalledWith(
    expect.objectContaining({
      choice_a: '3', choice_b: '4', choice_c: '5', choice_d: '6',
      question_set_id: 3,
    }),
    expect.anything()
  );
});
