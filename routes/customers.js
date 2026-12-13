var express = require('express');
var store = require('../lib/store');
var ledger = require('../lib/ledger');
var dates = require('../lib/dates');
var auth = require('../lib/auth');

var router = express.Router();

function validateCustomer(body) {
  var errors = [];
  if (!body.name || String(body.name).trim().length === 0) {
    errors.push('Customer name is required');
  }
  if (body.phone && !/^[\d\s\-+()]{10,15}$/.test(String(body.phone))) {
    errors.push('Invalid phone number format');
  }
  if (body.creditLimit !== undefined && (isNaN(Number(body.creditLimit)) || Number(body.creditLimit) < 0)) {
    errors.push('Credit limit must be a non-negative number');
  }
  if (body.gstin && body.gstin !== '' && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(String(body.gstin))) {
    errors.push('Invalid GSTIN format');
  }
  return errors;
}

router.get('/customers', function (req, res) {
  var db = store.read();
  res.json({
    customers: ledger.listCustomers(db),
    settlements: (db.settlements || []).slice(0, 50)
  });
});

router.get('/customers/:id/statement', function (req, res) {
  var db = store.read();
  var customer = ledger.findCustomer(db, req.params.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  var orders = db.orders.filter(function (o) {
    return o.customerId == customer.id && o.status !== 'cancelled';
  }).map(function (o) {
    return {
      id: o.id,
      date: o.date,
      type: 'order',
      description: 'Order #' + o.id,
      debit: o.paymentMode === 'khata' ? o.total : 0,
      credit: 0,
      balance: 0
    };
  });

  var settlements = db.settlements.filter(function (s) {
    return s.customerId == customer.id;
  }).map(function (s) {
    return {
      id: s.id,
      date: s.date,
      type: 'settlement',
      description: s.note || 'Settlement',
      debit: 0,
      credit: s.amount,
      balance: 0
    };
  });

  var entries = orders.concat(settlements).sort(function (a, b) {
    return dates.compareDates(a.date, b.date);
  });

  var runningBalance = ledger.customerBalance(customer);
  var openingBalance = customer.openingBalance || 0;
  var totalBilled = customer.totalBilled || 0;
  var totalSettled = customer.totalSettled || 0;

  res.json({
    customer: ledger.listCustomers(db).find(function (c) { return c.id == customer.id; }),
    openingBalance: openingBalance,
    totalBilled: totalBilled,
    totalSettled: totalSettled,
    closingBalance: runningBalance,
    entries: entries
  });
});

router.post('/customers', auth.requireRole(['owner', 'manager']), function (req, res) {
  var body = req.body || {};
  var errors = validateCustomer(body);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join('; ') });
  }

  var result = store.transaction(function (db) {
    var maxId = db.customers.reduce(function (max, c) { return Math.max(max, c.id); }, 0);
    var customer = {
      id: maxId + 1,
      name: String(body.name).trim(),
      phone: body.phone || '',
      type: body.type || 'Retail',
      gstin: body.gstin || '',
      creditLimit: Number(body.creditLimit || 5000),
      openingBalance: Number(body.openingBalance || 0),
      totalBilled: 0,
      totalSettled: 0,
      balance: Number(body.openingBalance || 0)
    };

    db.customers.push(customer);
    store.appendAudit(db, 'CUSTOMER_CREATED', 'Customer #' + customer.id + ' (' + customer.name + ') created');
    return { status: 201, customer: customer };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.status(result.status).json(result.customer);
});

router.put('/customers/:id', auth.requireRole(['owner', 'manager']), function (req, res) {
  var body = req.body || {};
  var errors = validateCustomer(body);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join('; ') });
  }

  var result = store.transaction(function (db) {
    var customer = ledger.findCustomer(db, req.params.id);
    if (!customer) {
      return { status: 404, error: 'Customer not found' };
    }

    customer.name = String(body.name).trim();
    customer.phone = body.phone || customer.phone;
    customer.type = body.type || customer.type;
    customer.gstin = body.gstin || customer.gstin;
    customer.creditLimit = Number(body.creditLimit !== undefined ? body.creditLimit : customer.creditLimit);

    customer.balance = ledger.customerBalance(customer);
    store.appendAudit(db, 'CUSTOMER_UPDATED', 'Customer #' + customer.id + ' (' + customer.name + ') updated');
    return { status: 200, customer: customer };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.json(result.customer);
});

router.post('/customers/:id/settle', function (req, res) {
  var body = req.body || {};
  var mode = body.mode || 'upi';
  var note = body.note || '';
  var idempotencyKey = body.idempotencyKey || body.requestId || null;

  var result = store.transaction(function (db) {
    var settleResult = ledger.recordSettlement(db, req.params.id, body.amount, mode, note, { idempotencyKey: idempotencyKey });
    if (!settleResult.ok) {
      return { status: settleResult.duplicate ? 409 : 400, error: settleResult.error, settlement: settleResult.settlement };
    }
    store.appendAudit(
      db,
      'KHATA_SETTLEMENT',
      settleResult.customer.name + ' settled ₹' + settleResult.settlement.amount.toFixed(2) + ' via ' + settleResult.settlement.mode.toUpperCase()
    );
    return { status: 201, result: settleResult };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error, settlement: result.settlement });
  }
  res.status(result.status).json(result.result);
});

module.exports = router;
