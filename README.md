# ruleskit

A lightweight JavaScript rule evaluation engine.

## Install

```bash
npm install
```

## Test

```bash
npm test
```

## Usage

```js
const { evaluate, parseRule, compileRules } = require('./src/index');

evaluate({ age: 25 }, { field: 'age', op: 'gte', value: 18 }); // true

const rule = parseRule('status in [active,trial]');
evaluate({ status: 'active' }, rule); // true

const compiled = compileRules([
  { field: 'score', op: 'gte', value: 70 },
  { field: 'active', op: 'eq', value: true },
], 'all');
compiled.test({ score: 85, active: true }); // true
```

## API

- `evaluate(data, rule)` -- evaluate one rule object against a data record
- `evaluateAll(data, rules, mode)` -- evaluate multiple rules ("all" or "any")
- `groupFilter(dataset, rules, mode)` -- filter an array of records
- `parseRule(string)` -- parse a DSL rule string into a rule object
- `parseValue(rawString, op)` -- coerce a DSL value string to a typed JS value
- `ruleToString(rule)` -- convert a rule object back to a DSL string
- `compileRule(rule)` -- pre-compile a single rule for repeated evaluation
- `compileRules(rules, mode)` -- pre-compile multiple rules
- `OPERATORS` -- map of operator name to implementation function
