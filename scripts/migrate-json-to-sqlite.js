#!/usr/bin/env node
// Migrates data/db.json into data/shopledger.db (SQLite)
// Run with: node scripts/migrate-json-to-sqlite.js

var path = require('path');
var fs = require('fs');

process.env.SHOPLEDGER_SQLITE_FILE = process.env.SHOPLEDGER_SQLITE_FILE || path.join(__dirname, '..', 'data', 'shopledger.db');

var db = require('../lib/db');

console.log('Migrating JSON data to SQLite...');
console.log('SQLite file:', db.DB_PATH);

var data = db.loadAll();
console.log('Loaded', data.products.length, 'products,', data.customers.length, 'customers,', data.orders.length, 'orders,', data.settlements.length, 'settlements.');

console.log('Migration complete.');
