'use strict';

// ─────────────────────────────────────────────
// Operator implementations
// ─────────────────────────────────────────────

function opEq(a, b) {
  return a === b;
}

function opNeq(a, b) {
  return a !== b;
}

function opGt(a, b) {
  return typeof a === 'number' && typeof b === 'number' && a > b;
}

function opGte(a, b) {
  return typeof a === 'number' && typeof b === 'number' && a >= b;
}

function opLt(a, b) {
  return typeof a === 'number' && typeof b === 'number' && a < b;
}

function opLte(a, b) {
  return typeof a === 'number' && typeof b === 'number' && a <= b;
}

function opIn(a, b) {
  if (!Array.isArray(b)) return false;
  if (b.length === 0) return false;
  for (var i = 0; i < b.length; i++) {
    if (b[i] === a) return true;
  }
  return false;
}

function opNin(a, b) {
  return !opIn(a, b);
}

function opContains(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return a.indexOf(b) !== -1;
}

function opStartsWith(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return a.indexOf(b) === 0;
}

function opEndsWith(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return a.slice(-b.length) === b;
}

function opMatches(a, b) {
  if (typeof a !== 'string') return false;
  try {
    return new RegExp(b, 'i').test(a);
  } catch (e) {
    return false;
  }
}

// between: value >= min AND value <= max (inclusive on both ends by default)
// options.exclusive = true -> strict: value > min AND value < max
function opBetween(a, opts) {
  if (typeof a !== 'number') return false;
  if (!opts || typeof opts.min !== 'number' || typeof opts.max !== 'number') return false;
  if (opts.exclusive) {
    return a > opts.min && a < opts.max;
  }
  return a >= opts.min && a <= opts.max;
}

var OPERATORS = {
  eq:          opEq,
  neq:         opNeq,
  gt:          opGt,
  gte:         opGte,
  lt:          opLt,
  lte:         opLte,
  in:          opIn,
  nin:         opNin,
  contains:    opContains,
  starts_with: opStartsWith,
  ends_with:   opEndsWith,
  matches:     opMatches,
  between:     opBetween,
};

// ─────────────────────────────────────────────
// Field path resolution
// ─────────────────────────────────────────────

function getFieldValue(data, field) {
  if (typeof data !== 'object' || data === null) return undefined;
  if (field.indexOf('.') === -1) {
    return data[field];
  }
  var parts = field.split('.');
  var current = data;
  for (var i = 0; i < parts.length; i++) {
    if (current === null || current === undefined) return undefined;
    if (typeof current !== 'object') return undefined;
    current = current[parts[i]];
  }
  return current;
}

// ─────────────────────────────────────────────
// Rule evaluation
// ─────────────────────────────────────────────

function evaluate(data, rule) {
  if (!rule || typeof rule !== 'object') {
    throw new Error('Rule must be a non-null object');
  }
  if (typeof rule.op !== 'string') {
    throw new Error('Rule must have a string "op" property');
  }
  var op = OPERATORS[rule.op];
  if (!op) {
    throw new Error('Unknown operator: ' + rule.op);
  }
  if (typeof rule.field !== 'string' || rule.field.length === 0) {
    throw new Error('Rule must have a non-empty string "field" property');
  }
  var fieldValue = getFieldValue(data, rule.field);
  return op(fieldValue, rule.value);
}

function evaluateAll(data, rules, mode) {
  if (!Array.isArray(rules)) {
    throw new Error('Rules must be an array');
  }
  var evalMode = mode || 'all';
  if (evalMode !== 'all' && evalMode !== 'any') {
    throw new Error('mode must be "all" or "any"');
  }
  if (evalMode === 'all') {
    for (var i = 0; i < rules.length; i++) {
      if (!evaluate(data, rules[i])) return false;
    }
    return true;
  } else {
    for (var j = 0; j < rules.length; j++) {
      if (evaluate(data, rules[j])) return true;
    }
    return false;
  }
}

function groupFilter(dataset, rules, mode) {
  if (!Array.isArray(dataset)) {
    throw new Error('dataset must be an array');
  }
  var result = [];
  for (var i = 0; i < dataset.length; i++) {
    if (evaluateAll(dataset[i], rules, mode)) {
      result.push(dataset[i]);
    }
  }
  return result;
}

// ─────────────────────────────────────────────
// Rule parsing (DSL -> rule object)
// ─────────────────────────────────────────────

// parseValue: coerce a raw DSL string to a typed JS value.
// Handles: numbers, booleans, null, array literals [a,b,c],
// and the special {min:x,max:y} syntax for "between".
function parseValue(rawValue, op) {
  if (op === 'in' || op === 'nin') {
    if (typeof rawValue === 'string' && rawValue.charAt(0) === '[' && rawValue.charAt(rawValue.length - 1) === ']') {
      var inner = rawValue.slice(1, -1).trim();
      if (inner === '') return [];
      return inner.split(',').map(function (s) {
        var t = s.trim();
        var n = Number(t);
        if (t !== '' && !isNaN(n)) return n;
        if (t === 'true') return true;
        if (t === 'false') return false;
        if (t === 'null') return null;
        return t;
      });
    }
    throw new Error('Value for in/nin must be an array literal like [a,b,c]');
  }
  if (op === 'between') {
    // expects JSON-like {min:x,max:y} or {min:x,max:y,exclusive:true}
    try {
      var parsed = JSON.parse(rawValue);
      if (typeof parsed.min !== 'number' || typeof parsed.max !== 'number') {
        throw new Error('between value must have numeric min and max');
      }
      return parsed;
    } catch (e) {
      throw new Error('between value must be JSON like {"min":1,"max":10}');
    }
  }
  if (typeof rawValue === 'string') {
    if (rawValue === 'true') return true;
    if (rawValue === 'false') return false;
    if (rawValue === 'null') return null;
    var num = Number(rawValue);
    if (rawValue.trim() !== '' && !isNaN(num)) return num;
  }
  return rawValue;
}

// parseRule: parse a DSL rule string into a rule object.
// DSL format: "<field> <op> <value>"
// Examples:
//   "age gte 18"
//   "status in [active,inactive]"
//   "score between {"min":50,"max":100}"
//   "email matches ^\\w+@"
function parseRule(ruleString) {
  if (typeof ruleString !== 'string') {
    throw new Error('Rule string must be a string');
  }
  var trimmed = ruleString.trim();
  var firstSpace = trimmed.indexOf(' ');
  if (firstSpace === -1) throw new Error('Invalid rule string (no spaces): ' + ruleString);
  var field = trimmed.slice(0, firstSpace);
  var rest = trimmed.slice(firstSpace + 1).trim();
  var secondSpace = rest.indexOf(' ');
  if (secondSpace === -1) throw new Error('Invalid rule string (missing value): ' + ruleString);
  var op = rest.slice(0, secondSpace);
  var rawValue = rest.slice(secondSpace + 1).trim();
  if (!OPERATORS[op]) {
    throw new Error('Unknown operator in DSL: ' + op);
  }
  return {
    field: field,
    op: op,
    value: parseValue(rawValue, op),
  };
}

// ruleToString: convert a rule object back to a DSL string (inverse of parseRule).
// Note: between values are serialized as compact JSON.
function ruleToString(rule) {
  if (!rule || typeof rule !== 'object') throw new Error('Rule must be an object');
  if (!rule.field || !rule.op) throw new Error('Rule must have field and op');
  var val = rule.value;
  var rawValue;
  if (Array.isArray(val)) {
    rawValue = '[' + val.join(',') + ']';
  } else if (val !== null && typeof val === 'object') {
    rawValue = JSON.stringify(val);
  } else if (val === null) {
    rawValue = 'null';
  } else if (typeof val === 'boolean') {
    rawValue = String(val);
  } else {
    rawValue = String(val);
  }
  return rule.field + ' ' + rule.op + ' ' + rawValue;
}

// ─────────────────────────────────────────────
// Rule compilation (pre-compile for fast .test())
// ─────────────────────────────────────────────

function compileRule(rule) {
  if (!rule || typeof rule !== 'object') throw new Error('Rule must be an object');
  var op = OPERATORS[rule.op];
  if (!op) throw new Error('Unknown operator: ' + rule.op);
  if (!rule.field) throw new Error('Rule must have a field');
  var value = rule.value;
  var field = rule.field;
  var hasDot = field.indexOf('.') !== -1;
  var fieldParts = hasDot ? field.split('.') : null;

  function resolveField(data) {
    if (!hasDot) return data[field];
    var current = data;
    for (var i = 0; i < fieldParts.length; i++) {
      if (current === null || current === undefined) return undefined;
      if (typeof current !== 'object') return undefined;
      current = current[fieldParts[i]];
    }
    return current;
  }

  return {
    _compiled: true,
    _field: field,
    _op: rule.op,
    _value: value,
    test: function (data) {
      return op(resolveField(data), value);
    },
  };
}

function compileRules(rules, mode) {
  if (!Array.isArray(rules)) throw new Error('Rules must be an array');
  var evalMode = mode || 'all';
  if (evalMode !== 'all' && evalMode !== 'any') {
    throw new Error('mode must be "all" or "any"');
  }
  var compiled = rules.map(compileRule);
  return {
    _compiled: true,
    _mode: evalMode,
    _rules: compiled,
    test: function (data) {
      if (evalMode === 'all') {
        for (var i = 0; i < compiled.length; i++) {
          if (!compiled[i].test(data)) return false;
        }
        return true;
      } else {
        for (var j = 0; j < compiled.length; j++) {
          if (compiled[j].test(data)) return true;
        }
        return false;
      }
    },
  };
}

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

module.exports = {
  OPERATORS:    OPERATORS,
  evaluate:     evaluate,
  evaluateAll:  evaluateAll,
  groupFilter:  groupFilter,
  parseRule:    parseRule,
  parseValue:   parseValue,
  ruleToString: ruleToString,
  compileRule:  compileRule,
  compileRules: compileRules,
};
