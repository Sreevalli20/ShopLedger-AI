function toPaise(value) {
  if (value === null || value === undefined || value === '') {
    throw new Error('Amount is required');
  }
  var n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!isFinite(n)) {
    throw new Error('Amount must be a valid number');
  }
  return Math.round(n * 100);
}

function fromPaise(paise) {
  return paise / 100;
}

function round2(n) {
  return fromPaise(toPaise(n));
}

function add(a, b) {
  return fromPaise(toPaise(a) + toPaise(b));
}

function subtract(a, b) {
  return fromPaise(toPaise(a) - toPaise(b));
}

function multiply(a, b) {
  return fromPaise(Math.round((toPaise(a) * toPaise(b)) / 100));
}

module.exports = {
  toPaise: toPaise,
  fromPaise: fromPaise,
  round2: round2,
  add: add,
  subtract: subtract,
  multiply: multiply
};
