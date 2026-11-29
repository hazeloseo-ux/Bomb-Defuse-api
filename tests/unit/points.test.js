// Unit tests for the scoring rule. pointsFor is a pure function: no database, no clock, no fakes.
// Rule: a wrong answer is worth 0. A correct answer is worth BASE_POINTS (100) plus a speed bonus
// of up to MAX_SPEED_BONUS (50) that shrinks to 0 over BONUS_WINDOW_MS (30 000 ms).
const { pointsFor, BASE_POINTS, MAX_SPEED_BONUS, BONUS_WINDOW_MS } = require('../../src/utils/points');

const question = {}; // the rule does not read any field of the question

test('the constants are the ones the README documents', () => {
  expect([BASE_POINTS, MAX_SPEED_BONUS, BONUS_WINDOW_MS]).toEqual([100, 50, 30000]);
});

test('0 ms: full points (base + full bonus)', () => {
  expect(pointsFor(question, true, 0)).toBe(150);
});

test('1 ms: the bonus has barely shrunk', () => {
  expect(pointsFor(question, true, 1)).toBe(150);
});

test('half-way through the window: base + half the bonus', () => {
  expect(pointsFor(question, true, 15000)).toBe(125);
});

test('at the end of the window: base points only', () => {
  expect(pointsFor(question, true, 30000)).toBe(100);
});

test('1 ms after the window: still base points, never less', () => {
  expect(pointsFor(question, true, 30001)).toBe(100);
});

test('a very slow correct answer still earns the base points', () => {
  expect(pointsFor(question, true, 10 * 60 * 1000)).toBe(100);
});

test('a wrong answer is worth 0, however fast', () => {
  expect(pointsFor(question, false, 0)).toBe(0);
  expect(pointsFor(question, false, 15000)).toBe(0);
});

test('a negative or missing time counts as 0 ms', () => {
  expect(pointsFor(question, true, -500)).toBe(150);
  expect(pointsFor(question, true, undefined)).toBe(150);
});