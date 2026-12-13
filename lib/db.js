var fs = require('fs');
var path = require('path');
var { DatabaseSync } = require('node:sqlite');

var DB_PATH = process.env.SHOPLEDGER_SQLITE_FILE || path.join(__dirname, '..', 'data', 'shopledger.db');
var JSON_PATH = path.join(__dirname, '..', 'data', 'db.json');
var BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups');

var db = null;

function getDb() {
  if (!db) {
    db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA foreign_keys = ON');
    migrate();
  }
  return db;
}

function migrate() {
  var d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT,
      unit TEXT,
      hsn TEXT,
      price_paise INTEGER NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      reserved INTEGER NOT NULL DEFAULT 0,
      reorder_level INTEGER
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      type TEXT,
      gstin TEXT,
      credit_limit_paise INTEGER,
      opening_balance_paise INTEGER NOT NULL DEFAULT 0,
      total_billed_paise INTEGER NOT NULL DEFAULT 0,
      total_settled_paise INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      customer TEXT NOT NULL,
      customer_id INTEGER,
      payment_mode TEXT NOT NULL,
      status TEXT NOT NULL,
      items_json TEXT NOT NULL,
      coupon TEXT,
      subtotal_paise INTEGER NOT NULL,
      discount_paise INTEGER NOT NULL,
      tax_paise INTEGER NOT NULL,
      total_paise INTEGER NOT NULL,
      cancelled_at TEXT,
      cancel_reason TEXT,
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );

    CREATE TABLE IF NOT EXISTS settlements (
      id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      date TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      mode TEXT NOT NULL,
      note TEXT,
      fingerprint TEXT,
      idempotency_key TEXT,
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(date);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_settlements_customer ON settlements(customer_id);
    CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_log(ts);
  `);

  var count = d.prepare('SELECT COUNT(*) as c FROM products').get().c;
  if (count === 0 && fs.existsSync(JSON_PATH) && !process.env.SHOPLEDGER_SKIP_SEED) {
    seedFromJson(d);
  }
}

function paise(n) {
  return Math.round(Number(n || 0) * 100);
}

function rupees(p) {
  return p / 100;
}

function seedFromJson(d) {
  var raw = fs.readFileSync(JSON_PATH, 'utf8');
  var data = JSON.parse(raw);

  var insertMeta = d.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
  insertMeta.run('nextOrderId', String(data.nextOrderId || 1001));
  insertMeta.run('nextSettlementId', String(data.nextSettlementId || 501));

  var insertProduct = d.prepare(`
    INSERT OR REPLACE INTO products (id, sku, name, category, unit, hsn, price_paise, stock, reserved, reorder_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  (data.products || []).forEach(function (p) {
    insertProduct.run(p.id, p.sku, p.name, p.category, p.unit, p.hsn, paise(p.price), p.stock || 0, p.reserved || 0, p.reorderLevel || null);
  });

  var insertCustomer = d.prepare(`
    INSERT OR REPLACE INTO customers (id, name, phone, type, gstin, credit_limit_paise, opening_balance_paise, total_billed_paise, total_settled_paise)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  (data.customers || []).forEach(function (c) {
    insertCustomer.run(c.id, c.name, c.phone, c.type, c.gstin, paise(c.creditLimit), paise(c.openingBalance), paise(c.totalBilled), paise(c.totalSettled));
  });

  var insertOrder = d.prepare(`
    INSERT OR REPLACE INTO orders (id, date, customer, customer_id, payment_mode, status, items_json, coupon, subtotal_paise, discount_paise, tax_paise, total_paise, cancelled_at, cancel_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  (data.orders || []).forEach(function (o) {
    insertOrder.run(o.id, o.date, o.customer, o.customerId, o.paymentMode, o.status, JSON.stringify(o.items || []), o.coupon || '', paise(o.subtotal), paise(o.discount), paise(o.tax), paise(o.total), o.cancelledAt || null, o.cancelReason || null);
  });

  var insertSettlement = d.prepare(`
    INSERT OR REPLACE INTO settlements (id, customer_id, customer_name, date, amount_paise, mode, note, fingerprint, idempotency_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  (data.settlements || []).forEach(function (s) {
    insertSettlement.run(s.id, s.customerId, s.customerName, s.date, paise(s.amount), s.mode, s.note, s.fingerprint || null, s.idempotencyKey || null);
  });

  var insertAudit = d.prepare('INSERT INTO audit_log (ts, action, details) VALUES (?, ?, ?)');
  (data.auditLog || []).forEach(function (a) {
    insertAudit.run(a.ts, a.action, a.details || '');
  });
}

function loadAll() {
  var d = getDb();
  var result = {
    products: [],
    customers: [],
    orders: [],
    settlements: [],
    auditLog: [],
    nextOrderId: 1001,
    nextSettlementId: 501
  };

  result.products = d.prepare('SELECT * FROM products ORDER BY id').all().map(function (p) {
    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      hsn: p.hsn,
      price: rupees(p.price_paise),
      stock: p.stock,
      reserved: p.reserved,
      reorderLevel: p.reorder_level
    };
  });

  result.customers = d.prepare('SELECT * FROM customers ORDER BY id').all().map(function (c) {
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      type: c.type,
      gstin: c.gstin,
      creditLimit: rupees(c.credit_limit_paise),
      openingBalance: rupees(c.opening_balance_paise),
      totalBilled: rupees(c.total_billed_paise),
      totalSettled: rupees(c.total_settled_paise)
    };
  });

  result.orders = d.prepare('SELECT * FROM orders ORDER BY id').all().map(function (o) {
    return {
      id: o.id,
      date: o.date,
      customer: o.customer,
      customerId: o.customer_id,
      paymentMode: o.payment_mode,
      status: o.status,
      items: JSON.parse(o.items_json),
      coupon: o.coupon,
      subtotal: rupees(o.subtotal_paise),
      discount: rupees(o.discount_paise),
      tax: rupees(o.tax_paise),
      total: rupees(o.total_paise),
      cancelledAt: o.cancelled_at,
      cancelReason: o.cancel_reason
    };
  });

  result.settlements = d.prepare('SELECT * FROM settlements ORDER BY id DESC').all().map(function (s) {
    return {
      id: s.id,
      customerId: s.customer_id,
      customerName: s.customer_name,
      date: s.date,
      amount: rupees(s.amount_paise),
      mode: s.mode,
      note: s.note,
      fingerprint: s.fingerprint,
      idempotencyKey: s.idempotency_key
    };
  });

  result.auditLog = d.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 100').all().map(function (a) {
    return {
      ts: a.ts,
      action: a.action,
      details: a.details
    };
  });

  var nextOrder = d.prepare("SELECT value FROM meta WHERE key = 'nextOrderId'").get();
  var nextSettlement = d.prepare("SELECT value FROM meta WHERE key = 'nextSettlementId'").get();
  result.nextOrderId = nextOrder ? Number(nextOrder.value) : 1001;
  result.nextSettlementId = nextSettlement ? Number(nextSettlement.value) : 501;

  return result;
}

function saveAll(data) {
  var d = getDb();
  d.exec('PRAGMA foreign_keys = OFF');
  d.exec('BEGIN TRANSACTION');
  try {
    d.exec('DELETE FROM products');
    d.exec('DELETE FROM customers');
    d.exec('DELETE FROM orders');
    d.exec('DELETE FROM settlements');
    d.exec('DELETE FROM audit_log');
    d.exec("DELETE FROM meta WHERE key IN ('nextOrderId', 'nextSettlementId')");

    var insertMeta = d.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    insertMeta.run('nextOrderId', String(data.nextOrderId || 1001));
    insertMeta.run('nextSettlementId', String(data.nextSettlementId || 501));

    var insertProduct = d.prepare(`
      INSERT INTO products (id, sku, name, category, unit, hsn, price_paise, stock, reserved, reorder_level)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    data.products.forEach(function (p) {
      insertProduct.run(p.id, p.sku, p.name, p.category || null, p.unit || null, p.hsn || null, paise(p.price), p.stock || 0, p.reserved || 0, p.reorderLevel || null);
    });

    var insertCustomer = d.prepare(`
      INSERT INTO customers (id, name, phone, type, gstin, credit_limit_paise, opening_balance_paise, total_billed_paise, total_settled_paise)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    data.customers.forEach(function (c) {
      insertCustomer.run(c.id, c.name, c.phone || null, c.type || null, c.gstin || null, paise(c.creditLimit), paise(c.openingBalance), paise(c.totalBilled), paise(c.totalSettled));
    });

    var insertOrder = d.prepare(`
      INSERT INTO orders (id, date, customer, customer_id, payment_mode, status, items_json, coupon, subtotal_paise, discount_paise, tax_paise, total_paise, cancelled_at, cancel_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    data.orders.forEach(function (o) {
      insertOrder.run(o.id, o.date, o.customer, o.customerId || null, o.paymentMode, o.status, JSON.stringify(o.items || []), o.coupon || null, paise(o.subtotal), paise(o.discount), paise(o.tax), paise(o.total), o.cancelledAt || null, o.cancelReason || null);
    });

    var insertSettlement = d.prepare(`
      INSERT INTO settlements (id, customer_id, customer_name, date, amount_paise, mode, note, fingerprint, idempotency_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    data.settlements.forEach(function (s) {
      insertSettlement.run(s.id, s.customerId, s.customerName, s.date, paise(s.amount), s.mode, s.note || null, s.fingerprint || null, s.idempotencyKey || null);
    });

    var insertAudit = d.prepare('INSERT INTO audit_log (ts, action, details) VALUES (?, ?, ?)');
    data.auditLog.forEach(function (a) {
      insertAudit.run(a.ts, a.action, a.details || '');
    });

    d.exec('COMMIT');
    d.exec('PRAGMA foreign_keys = ON');
  } catch (e) {
    d.exec('ROLLBACK');
    d.exec('PRAGMA foreign_keys = ON');
    throw e;
  }
}

function backup() {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    var stamp = new Date().toISOString().replace(/[:.]/g, '-');
    var dest = path.join(BACKUP_DIR, 'shopledger-' + stamp + '.db');
    fs.copyFileSync(DB_PATH, dest);
    return dest;
  } catch (e) {
    return null;
  }
}

module.exports = {
  getDb: getDb,
  loadAll: loadAll,
  saveAll: saveAll,
  backup: backup,
  DB_PATH: DB_PATH
};
