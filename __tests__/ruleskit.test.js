'use strict';

const {
  OPERATORS,
  evaluate,
  evaluateAll,
  groupFilter,
  parseRule,
  parseValue,
  ruleToString,
  compileRule,
  compileRules,
} = require('../src/index');

// ─────────────────────────────────────────────
// OPERATORS registry
// ─────────────────────────────────────────────

test('OPERATORS has exactly the expected keys', () => {
  const keys = Object.keys(OPERATORS).sort();
  expect(keys).toEqual([
    'between', 'contains', 'ends_with', 'eq', 'gt', 'gte',
    'in', 'lt', 'lte', 'matches', 'neq', 'nin', 'starts_with',
  ].sort());
});

test('each OPERATORS entry is a function', () => {
  for (const key of Object.keys(OPERATORS)) {
    expect(typeof OPERATORS[key]).toBe('function');
  }
});

// ─────────────────────────────────────────────
// Individual operator behaviour
// ─────────────────────────────────────────────

test('eq: strict equality', () => {
  expect(OPERATORS.eq(1, 1)).toBe(true);
  expect(OPERATORS.eq(1, '1')).toBe(false);
  expect(OPERATORS.eq(null, null)).toBe(true);
});

test('neq: strict inequality', () => {
  expect(OPERATORS.neq(1, 2)).toBe(true);
  expect(OPERATORS.neq(1, 1)).toBe(false);
});

test('gt / gte / lt / lte: numeric guards', () => {
  expect(OPERATORS.gt(5, 3)).toBe(true);
  expect(OPERATORS.gt('5', 3)).toBe(false);   // non-number -> false
  expect(OPERATORS.gte(3, 3)).toBe(true);
  expect(OPERATORS.lt(2, 5)).toBe(true);
  expect(OPERATORS.lte(5, 5)).toBe(true);
});

test('in: strict membership', () => {
  expect(OPERATORS.in('a', ['a', 'b'])).toBe(true);
  expect(OPERATORS.in('c', ['a', 'b'])).toBe(false);
  expect(OPERATORS.in(1, [1, 2])).toBe(true);
  expect(OPERATORS.in('1', [1, 2])).toBe(false); // no coercion
  expect(OPERATORS.in('x', [])).toBe(false);      // empty array
});

test('nin: inverse of in', () => {
  expect(OPERATORS.nin('c', ['a', 'b'])).toBe(true);
  expect(OPERATORS.nin('a', ['a', 'b'])).toBe(false);
});

test('contains: substring check, requires strings', () => {
  expect(OPERATORS.contains('hello world', 'world')).toBe(true);
  expect(OPERATORS.contains('hello', 'xyz')).toBe(false);
  expect(OPERATORS.contains(123, 'world')).toBe(false);
});

test('starts_with / ends_with', () => {
  expect(OPERATORS.starts_with('foobar', 'foo')).toBe(true);
  expect(OPERATORS.starts_with('foobar', 'bar')).toBe(false);
  expect(OPERATORS.ends_with('foobar', 'bar')).toBe(true);
  expect(OPERATORS.ends_with('foobar', 'foo')).toBe(false);
  expect(OPERATORS.starts_with(123, 'foo')).toBe(false);
});

test('matches: case-insensitive regex', () => {
  expect(OPERATORS.matches('Hello World', 'hello')).toBe(true);
  expect(OPERATORS.matches('Hello World', 'WORLD')).toBe(true);
  expect(OPERATORS.matches('Hello World', '^xyz')).toBe(false);
  expect(OPERATORS.matches(123, 'foo')).toBe(false);
  expect(OPERATORS.matches('test', '[')).toBe(false); // invalid regex -> false
});

test('between: inclusive by default', () => {
  expect(OPERATORS.between(5, { min: 1, max: 10 })).toBe(true);
  expect(OPERATORS.between(1, { min: 1, max: 10 })).toBe(true);  // boundary inclusive
  expect(OPERATORS.between(10, { min: 1, max: 10 })).toBe(true); // boundary inclusive
  expect(OPERATORS.between(11, { min: 1, max: 10 })).toBe(false);
  expect(OPERATORS.between('x', { min: 1, max: 10 })).toBe(false);
});

test('between: exclusive mode', () => {
  expect(OPERATORS.between(1, { min: 1, max: 10, exclusive: true })).toBe(false);
  expect(OPERATORS.between(10, { min: 1, max: 10, exclusive: true })).toBe(false);
  expect(OPERATORS.between(5, { min: 1, max: 10, exclusive: true })).toBe(true);
});

// ─────────────────────────────────────────────
// evaluate()
// ─────────────────────────────────────────────

test('evaluate: basic rule', () => {
  expect(evaluate({ age: 20 }, { field: 'age', op: 'gte', value: 18 })).toBe(true);
  expect(evaluate({ age: 15 }, { field: 'age', op: 'gte', value: 18 })).toBe(false);
});

test('evaluate: nested field path', () => {
  const data = { user: { role: 'admin' } };
  expect(evaluate(data, { field: 'user.role', op: 'eq', value: 'admin' })).toBe(true);
  expect(evaluate(data, { field: 'user.role', op: 'eq', value: 'guest' })).toBe(false);
});

test('evaluate: missing nested field returns undefined (not error)', () => {
  expect(evaluate({}, { field: 'a.b.c', op: 'eq', value: null })).toBe(false);
});

test('evaluate: throws on missing op', () => {
  expect(() => evaluate({}, { field: 'x' })).toThrow();
});

test('evaluate: throws on unknown operator', () => {
  expect(() => evaluate({}, { field: 'x', op: 'unknown', value: 1 })).toThrow('Unknown operator');
});

// ─────────────────────────────────────────────
// evaluateAll()
// ─────────────────────────────────────────────

test('evaluateAll: mode="all" short-circuits on first false', () => {
  const data = { a: 1, b: 2 };
  const rules = [
    { field: 'a', op: 'eq', value: 1 },
    { field: 'b', op: 'eq', value: 99 },
  ];
  expect(evaluateAll(data, rules, 'all')).toBe(false);
});

test('evaluateAll: mode="any" returns true on first true', () => {
  const data = { a: 1, b: 2 };
  const rules = [
    { field: 'a', op: 'eq', value: 99 },
    { field: 'b', op: 'eq', value: 2 },
  ];
  expect(evaluateAll(data, rules, 'any')).toBe(true);
});

test('evaluateAll: empty rules with mode="all" returns true', () => {
  expect(evaluateAll({}, [], 'all')).toBe(true);
});

test('evaluateAll: empty rules with mode="any" returns false', () => {
  expect(evaluateAll({}, [], 'any')).toBe(false);
});

test('evaluateAll: defaults to "all" when mode omitted', () => {
  const rules = [{ field: 'x', op: 'eq', value: 1 }];
  expect(evaluateAll({ x: 1 }, rules)).toBe(true);
  expect(evaluateAll({ x: 2 }, rules)).toBe(false);
});

test('evaluateAll: throws on invalid mode', () => {
  expect(() => evaluateAll({}, [], 'none')).toThrow('mode must be');
});

// ─────────────────────────────────────────────
// groupFilter()
// ─────────────────────────────────────────────

test('groupFilter: filters dataset correctly', () => {
  const dataset = [
    { name: 'Alice', age: 30 },
    { name: 'Bob',   age: 17 },
    { name: 'Carol', age: 25 },
  ];
  const rules = [{ field: 'age', op: 'gte', value: 18 }];
  const result = groupFilter(dataset, rules, 'all');
  expect(result).toHaveLength(2);
  expect(result[0].name).toBe('Alice');
  expect(result[1].name).toBe('Carol');
});

test('groupFilter: returns [] for empty dataset', () => {
  expect(groupFilter([], [{ field: 'x', op: 'eq', value: 1 }], 'all')).toEqual([]);
});

test('groupFilter: throws if dataset is not an array', () => {
  expect(() => groupFilter(null, [], 'all')).toThrow('dataset must be an array');
});

// ─────────────────────────────────────────────
// parseValue()
// ─────────────────────────────────────────────

test('parseValue: numbers, booleans, null', () => {
  expect(parseValue('42', 'eq')).toBe(42);
  expect(parseValue('3.14', 'eq')).toBeCloseTo(3.14);
  expect(parseValue('true', 'eq')).toBe(true);
  expect(parseValue('false', 'eq')).toBe(false);
  expect(parseValue('null', 'eq')).toBe(null);
  expect(parseValue('hello', 'eq')).toBe('hello');
});

test('parseValue: in/nin array literals', () => {
  expect(parseValue('[a,b,c]', 'in')).toEqual(['a', 'b', 'c']);
  expect(parseValue('[1,2,3]', 'in')).toEqual([1, 2, 3]);
  expect(parseValue('[]', 'in')).toEqual([]);
});

test('parseValue: between JSON', () => {
  const v = parseValue('{"min":1,"max":10}', 'between');
  expect(v).toEqual({ min: 1, max: 10 });
});

test('parseValue: throws on bad in/nin value', () => {
  expect(() => parseValue('notanarray', 'in')).toThrow();
});

// ─────────────────────────────────────────────
// parseRule()
// ─────────────────────────────────────────────

test('parseRule: simple DSL string', () => {
  expect(parseRule('age gte 18')).toEqual({ field: 'age', op: 'gte', value: 18 });
});

test('parseRule: in operator with array', () => {
  expect(parseRule('status in [active,inactive]')).toEqual({
    field: 'status',
    op: 'in',
    value: ['active', 'inactive'],
  });
});

test('parseRule: between operator', () => {
  const rule = parseRule('score between {"min":50,"max":100}');
  expect(rule.field).toBe('score');
  expect(rule.op).toBe('between');
  expect(rule.value).toEqual({ min: 50, max: 100 });
});

test('parseRule: throws on bad string', () => {
  expect(() => parseRule('badstring')).toThrow();
  expect(() => parseRule('field unknownop value')).toThrow('Unknown operator');
});

// ─────────────────────────────────────────────
// ruleToString()
// ─────────────────────────────────────────────

test('ruleToString: round-trips simple rules', () => {
  const rule = { field: 'age', op: 'gte', value: 18 };
  expect(ruleToString(rule)).toBe('age gte 18');
});

test('ruleToString: round-trips in rules', () => {
  const rule = { field: 'status', op: 'in', value: ['a', 'b'] };
  expect(ruleToString(rule)).toBe('status in [a,b]');
});

test('ruleToString: round-trips boolean and null values', () => {
  expect(ruleToString({ field: 'active', op: 'eq', value: true })).toBe('active eq true');
  expect(ruleToString({ field: 'deleted', op: 'eq', value: null })).toBe('deleted eq null');
});

// ─────────────────────────────────────────────
// compileRule()
// ─────────────────────────────────────────────

test('compileRule: returns object with _compiled=true, _field, _op, _value, test()', () => {
  const cr = compileRule({ field: 'score', op: 'gt', value: 90 });
  expect(cr._compiled).toBe(true);
  expect(cr._field).toBe('score');
  expect(cr._op).toBe('gt');
  expect(cr._value).toBe(90);
  expect(typeof cr.test).toBe('function');
});

test('compileRule: .test() evaluates correctly', () => {
  const cr = compileRule({ field: 'score', op: 'gt', value: 90 });
  expect(cr.test({ score: 95 })).toBe(true);
  expect(cr.test({ score: 85 })).toBe(false);
});

test('compileRule: handles nested field paths', () => {
  const cr = compileRule({ field: 'user.active', op: 'eq', value: true });
  expect(cr.test({ user: { active: true } })).toBe(true);
  expect(cr.test({ user: { active: false } })).toBe(false);
  expect(cr.test({ user: {} })).toBe(false);
});

// ─────────────────────────────────────────────
// compileRules()
// ─────────────────────────────────────────────

test('compileRules: returns object with _compiled=true, _mode, _rules, test()', () => {
  const cr = compileRules([{ field: 'x', op: 'eq', value: 1 }], 'all');
  expect(cr._compiled).toBe(true);
  expect(cr._mode).toBe('all');
  expect(Array.isArray(cr._rules)).toBe(true);
  expect(cr._rules).toHaveLength(1);
  expect(typeof cr.test).toBe('function');
});

test('compileRules: mode="all" — all must pass', () => {
  const cr = compileRules([
    { field: 'a', op: 'gt', value: 0 },
    { field: 'b', op: 'lt', value: 100 },
  ], 'all');
  expect(cr.test({ a: 5, b: 50 })).toBe(true);
  expect(cr.test({ a: 5, b: 200 })).toBe(false);
});

test('compileRules: mode="any" — at least one must pass', () => {
  const cr = compileRules([
    { field: 'a', op: 'eq', value: 1 },
    { field: 'b', op: 'eq', value: 2 },
  ], 'any');
  expect(cr.test({ a: 99, b: 2 })).toBe(true);
  expect(cr.test({ a: 99, b: 99 })).toBe(false);
});

test('compileRules: defaults to "all"', () => {
  const cr = compileRules([{ field: 'x', op: 'eq', value: 1 }]);
  expect(cr._mode).toBe('all');
  expect(cr.test({ x: 1 })).toBe(true);
});
