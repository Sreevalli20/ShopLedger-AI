const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-db-'));
const tmpDb = path.join(tmpDir, 'test.db');
process.env.SHOPLEDGER_SQLITE_FILE = tmpDb;
process.env.SHOPLEDGER_SKIP_SEED = 'true';

const db = require('../lib/db');

test('database initializes and loads empty state', () => {
  const data = db.loadAll();
  assert.equal(data.products.length, 0);
  assert.equal(data.customers.length, 0);
  assert.equal(data.orders.length, 0);
  assert.equal(data.settlements.length, 0);
  assert.equal(data.nextOrderId, 1001);
  assert.equal(data.nextSettlementId, 501);
});

test('database saves and reloads products', () => {
  const data = db.loadAll();
  data.products.push({
    id: 1,
    sku: 'TEST-001',
    name: 'Test Product',
    category: 'Test',
    unit: 'pcs',
    hsn: '1234',
    price: 100,
    stock: 10,
    reserved: 0,
    reorderLevel: 5
  });
  data.nextOrderId = 1002;
  db.saveAll(data);

  const reloaded = db.loadAll();
  assert.equal(reloaded.products.length, 1);
  assert.equal(reloaded.products[0].name, 'Test Product');
  assert.equal(reloaded.products[0].price, 100);
  assert.equal(reloaded.nextOrderId, 1002);
});

test('database persists settlements with paise precision', () => {
  const data = db.loadAll();
  data.customers.push({
    id: 1,
    name: 'Test Customer',
    phone: '1234567890',
    type: 'Retail',
    creditLimit: 1000,
    openingBalance: 0,
    totalBilled: 0,
    totalSettled: 0
  });
  data.settlements.push({
    id: 601,
    customerId: 1,
    customerName: 'Test Customer',
    date: '13/12/2026',
    amount: 123.45,
    mode: 'upi',
    note: 'test'
  });
  data.nextSettlementId = 602;
  db.saveAll(data);

  const reloaded = db.loadAll();
  assert.equal(reloaded.settlements.length, 1);
  assert.equal(reloaded.settlements[0].amount, 123.45);
});
