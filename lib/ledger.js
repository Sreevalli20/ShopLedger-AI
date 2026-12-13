var dates = require('./dates');
var money = require('./money');

function round2(n) {
  return money.round2(n);
}

function findCustomer(db, id) {
  if (!id || !db.customers) return null;
  for (var i = 0; i < db.customers.length; i++) {
    if (db.customers[i].id == id) return db.customers[i];
  }
  return null;
}

exports.findCustomer = findCustomer;

exports.customerBalance = function (c) {
  if (!c) return 0;
  return round2(money.add(money.add(c.openingBalance || 0, c.totalBilled || 0), -(c.totalSettled || 0)));
};

exports.listCustomers = function (db) {
  return (db.customers || []).map(function (c) {
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      type: c.type || 'Retail',
      gstin: c.gstin || '',
      creditLimit: c.creditLimit || 5000,
      openingBalance: c.openingBalance || 0,
      totalBilled: c.totalBilled || 0,
      totalSettled: c.totalSettled || 0,
      balance: exports.customerBalance(c)
    };
  });
};

exports.chargeOrderToKhata = function (db, customerId, orderTotal) {
  var c = findCustomer(db, customerId);
  if (!c) return { ok: false, error: 'Customer account not found for Khata billing' };

  var currentBalance = exports.customerBalance(c);
  var projected = round2(currentBalance + Number(orderTotal));

  if (c.creditLimit && projected > c.creditLimit) {
    return {
      ok: false,
      error: 'Khata credit limit exceeded for ' + c.name + ' (Limit: ₹' + c.creditLimit + ', Projected: ₹' + projected.toFixed(2) + ')'
    };
  }

  c.totalBilled = round2(money.add(c.totalBilled || 0, orderTotal));
  c.balance = exports.customerBalance(c);
  return { ok: true, customer: c };
};

exports.reverseOrderDebit = function (db, customerId, orderTotal) {
  var c = findCustomer(db, customerId);
  if (!c) return;
  c.totalBilled = Math.max(0, round2(money.subtract(c.totalBilled || 0, orderTotal)));
  c.balance = exports.customerBalance(c);
};

function settlementFingerprint(customerId, amount, mode, note, date) {
  return [customerId, money.toPaise(amount), mode || 'upi', note || '', date || dates.today()].join('|');
}

exports.recordSettlement = function (db, customerId, amount, mode, note, options) {
  var c = findCustomer(db, customerId);
  if (!c) return { ok: false, error: 'Customer not found' };

  var parsed;
  try {
    parsed = money.toPaise(amount);
  } catch (e) {
    return { ok: false, error: e.message };
  }
  if (parsed <= 0) {
    return { ok: false, error: 'Settlement amount must be greater than zero' };
  }
  var amountValue = money.fromPaise(parsed);

  var cleanMode = (mode || 'upi').toLowerCase();
  var allowedModes = ['cash', 'upi', 'neft', 'card', 'other'];
  if (allowedModes.indexOf(cleanMode) === -1) {
    return { ok: false, error: 'Invalid settlement mode: ' + cleanMode };
  }

  var cleanNote = String(note || '').trim().slice(0, 200);
  var today = dates.today();
  var fingerprint = settlementFingerprint(c.id, amountValue, cleanMode, cleanNote, today);
  var existing = (db.settlements || []).find(function (s) {
    return s.fingerprint === fingerprint;
  });
  if (existing) {
    return { ok: false, error: 'Duplicate settlement detected', settlement: existing, duplicate: true };
  }

  c.totalSettled = round2(money.add(c.totalSettled || 0, amountValue));
  c.balance = exports.customerBalance(c);

  var entry = {
    id: db.nextSettlementId++,
    customerId: c.id,
    customerName: c.name,
    date: today,
    amount: amountValue,
    mode: cleanMode,
    note: cleanNote || 'Khata settlement',
    fingerprint: fingerprint
  };

  if (options && options.idempotencyKey) {
    entry.idempotencyKey = String(options.idempotencyKey);
  }

  if (!db.settlements) db.settlements = [];
  db.settlements.unshift(entry);

  return {
    ok: true,
    settlement: entry,
    customer: c
  };
};
