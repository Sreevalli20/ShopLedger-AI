const test = require('node:test');
const assert = require('node:assert/strict');

[
  'SHOPLEDGER_SHOP_NAME',
  'SHOPLEDGER_SHOP_TAGLINE',
  'SHOPLEDGER_SHOP_ADDRESS',
  'SHOPLEDGER_SHOP_PHONE',
  'SHOPLEDGER_SHOP_GSTIN',
  'SHOPLEDGER_SHOP_STATE_CODE'
].forEach(name => delete process.env[name]);

const dates = require('../lib/dates');
const inventory = require('../lib/inventory');
const invoice = require('../lib/invoice');
const ledger = require('../lib/ledger');
const orders = require('../lib/orders');
const pricing = require('../lib/pricing');

function makeDb() {
  return {
    nextOrderId: 2001,
    nextSettlementId: 601,
    products: [
      { id: 1, sku: 'RICE-5', name: 'Rice 5kg', category: 'Staples', unit: 'bag', hsn: '1006', price: 500, stock: 5, reserved: 0, reorderLevel: 2 },
      { id: 2, sku: 'OIL-1', name: 'Oil 1L', category: 'Oil', unit: 'btl', hsn: '1512', price: 200, stock: 3, reserved: 0, reorderLevel: 1 }
    ],
    customers: [
      { id: 1, name: 'Test Customer', type: 'Retail', creditLimit: 10000, openingBalance: 0, totalBilled: 0, totalSettled: 0, balance: 0 }
    ],
    orders: [],
    settlements: [],
    auditLog: []
  };
}

test('settlement amount strings are parsed as money and do not concatenate', () => {
  const db = makeDb();
  const result = ledger.recordSettlement(db, 1, '100.25', 'upi', 'test');
  assert.equal(result.ok, true);
  const customer = ledger.listCustomers(db).find(c => c.id === 1);
  assert.equal(customer.totalSettled, 100.25);
  assert.equal(customer.balance, -100.25);
});

test('inventory permits purchasing the exact sellable quantity', () => {
  const products = makeDb().products;
  const result = inventory.check(products, [{ id: 1, qty: 5 }]);
  assert.equal(result.ok, true);
});

test('inventory release restores stock using the stored product id', () => {
  const db = makeDb();
  const before = db.products[0].stock;
  db.products[0].stock -= 2;
  inventory.release(db.products, [{ id: 1, qty: 2 }]);
  assert.equal(db.products[0].stock, before);
});

test('order cancellation restores stock and reverses khata debit', () => {
  const db = makeDb();
  const order = orders.add(db, {
    customer: 'Test Customer',
    customerId: 1,
    paymentMode: 'khata',
    status: 'completed',
    items: [{ id: 1, qty: 1, price: 500, name: 'Rice 5kg', hsn: '1006' }],
    coupon: '',
    subtotal: 500,
    discount: 0,
    tax: 90,
    total: 590
  });
  inventory.reserve(db.products, order.items);
  ledger.chargeOrderToKhata(db, 1, order.total);

  const result = orders.cancel(db, order.id, 'test');
  assert.equal(result.ok, true);
  assert.equal(db.products[0].stock, 5);
  const customer = ledger.listCustomers(db).find(c => c.id === 1);
  assert.equal(customer.totalBilled, 0);
  assert.equal(customer.balance, 0);
});

test('order list sorts DD/MM/YYYY dates chronologically', () => {
  const db = makeDb();
  db.orders = [
    { id: 1, date: '02/01/2022', status: 'completed' },
    { id: 2, date: '31/12/2021', status: 'completed' },
    { id: 3, date: '15/01/2022', status: 'completed' }
  ];
  const list = orders.list(db, {});
  assert.deepEqual(list.map(o => o.id), [3, 1, 2]);
});

test('invoice figures match the authoritative pricing engine', () => {
  const items = [
    { id: 1, name: 'Rice 5kg', hsn: '1006', price: 500, qty: 2 },
    { id: 2, name: 'Oil 1L', hsn: '1512', price: 200, qty: 1 }
  ];
  const totals = pricing.computeTotals(items, 'SAVE10');
  const order = { id: 1, date: '01/01/2024', customer: 'Test', paymentMode: 'cash', status: 'completed', items, coupon: 'SAVE10', ...totals };
  const invoiceCalc = invoice.computeInvoiceFigures(order);
  assert.equal(invoiceCalc.subtotal, totals.subtotal);
  assert.equal(invoiceCalc.discount, totals.discount);
  assert.equal(invoiceCalc.tax, totals.tax);
  assert.equal(invoiceCalc.total, totals.total);
});

test('invoice figures characterize mixed 5% and 12% GST with the SAVE10 cap', () => {
  const items = [
    { id: 1, sku: 'RICE-5', name: 'Rice 5kg', hsn: '1006', price: 500, qty: 2 },
    { id: 2, sku: 'GHEE-1', name: 'Ghee 1L', hsn: '0405', price: 1000, qty: 1 }
  ];
  const totals = pricing.computeTotals(items, 'SAVE10');
  const figures = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10', total: totals.total });

  assert.equal(totals.subtotal, 2000);
  assert.equal(totals.discount, 150);
  assert.equal(totals.taxable, 1850);
  assert.equal(totals.lines[0].tax, 46.25);
  assert.equal(totals.lines[1].tax, 111);
  assert.equal(totals.tax, 157.25);
  assert.equal(totals.cgst, 78.63);
  assert.equal(totals.sgst, 78.62);
  assert.equal(totals.total, 2007.25);
  assert.deepEqual(
    { subtotal: figures.subtotal, discount: figures.discount, taxable: figures.taxable, tax: figures.tax, total: figures.total },
    { subtotal: 2000, discount: 150, taxable: 1850, tax: 157.25, total: 2007.25 }
  );
});

test('SAVE10 applies the 10% discount below its maximum cap', () => {
  const items = [{ id: 1, sku: 'RICE-5', name: 'Rice 5kg', hsn: '1006', price: 500, qty: 1 }];
  const totals = pricing.computeTotals(items, 'SAVE10');
  const figures = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10', total: totals.total });

  assert.equal(totals.discount, 50);
  assert.equal(totals.taxable, 450);
  assert.equal(totals.tax, 22.5);
  assert.equal(totals.total, 472.5);
  assert.equal(figures.total, totals.total);
});

test('18% GST figures apply without a coupon', () => {
  const items = [{ id: 3, sku: 'TEA-1', name: 'Tea', hsn: '0902', price: 200, qty: 1 }];
  const totals = pricing.computeTotals(items, '');
  const figures = invoice.computeInvoiceFigures({ items, coupon: '', total: totals.total });

  assert.equal(totals.discount, 0);
  assert.equal(totals.tax, 36);
  assert.equal(totals.total, 236);
  assert.equal(figures.tax, totals.tax);
  assert.equal(figures.total, totals.total);
});

test('invoice figures include the display fields needed to render itemized orders', () => {
  const items = [{ id: 1, sku: 'RICE-5', name: 'Rice 5kg', hsn: '1006', price: 500, qty: 1 }];
  const figures = invoice.computeInvoiceFigures({ items, coupon: '', total: 525 });

  assert.deepEqual(Object.keys(figures).sort(), [
    'cgst', 'discount', 'lines', 'sgst', 'subtotal', 'tax', 'taxable', 'total'
  ]);
  assert.deepEqual(Object.keys(figures.lines[0]).sort(), [
    'discount', 'gross', 'gstPercent', 'hsn', 'id', 'name', 'net', 'price', 'qty', 'sku', 'tax', 'taxable'
  ]);
  assert.equal(figures.lines[0].price, 500);
  assert.equal(figures.lines[0].qty, 1);
  assert.equal(figures.lines[0].sku, 'RICE-5');
  assert.doesNotThrow(() => invoice.render({
    id: 1,
    date: '01/01/2024',
    customer: 'Test',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon: '',
    total: figures.total
  }));
});

test('empty invoice rendering returns a safe unavailable document', () => {
  const html = invoice.render({ id: 2, items: [], coupon: '', total: 0 });
  assert.match(html, /Invoice unavailable/);
  assert.doesNotMatch(html, /Invoice Total/);
});

test('invoice renders mixed 5% and 12% lines and SAVE10 capped checkout totals', () => {
  const items = [
    { id: 1, sku: 'RICE-5', name: 'Rice 5kg', hsn: '1006', price: 500, qty: 2 },
    { id: 2, sku: 'GHEE-1', name: 'Ghee 1L', hsn: '0405', price: 1000, qty: 1 }
  ];
  const totals = pricing.computeTotals(items, 'SAVE10');
  const html = invoice.render({
    id: 101,
    date: '01/01/2024',
    customer: 'Test Customer',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon: 'SAVE10',
    total: totals.total
  });

  assert.match(html, /ShopLedger Demo Shop/);
  assert.doesNotMatch(html, /GSTIN:/);
  assert.match(html, /Rice 5kg/);
  assert.match(html, /SKU: RICE-5/);
  assert.match(html, /Ghee 1L/);
  assert.match(html, /SKU: GHEE-1/);
  assert.match(html, /<td class="r">2<\/td><td class="r">₹500\.00<\/td>/);
  assert.match(html, /<td class="r">1<\/td><td class="r">₹1000\.00<\/td>/);
  assert.match(html, /5%/);
  assert.match(html, /12%/);
  assert.match(html, /157\.25/);
  assert.match(html, /Coupon Discount \(SAVE10\).*?-₹150\.00/);
  assert.match(html, /2007\.25/);
  assert.doesNotMatch(html, /differs from Order Ledger recorded total/);
});

test('invoice renders 18% GST and the uncouponed checkout total', () => {
  const items = [{ id: 3, sku: 'TEA-1', name: 'Tea', hsn: '0902', price: 200, qty: 1 }];
  const totals = pricing.computeTotals(items, '');
  const html = invoice.render({
    id: 102,
    date: '01/01/2024',
    customer: 'Test Customer',
    paymentMode: 'upi',
    status: 'completed',
    items,
    coupon: '',
    total: totals.total
  });

  assert.match(html, /SKU: TEA-1/);
  assert.match(html, /<td class="r">1<\/td>/);
  assert.match(html, /18%/);
  assert.match(html, /36\.00/);
  assert.match(html, /236\.00/);
  assert.doesNotMatch(html, /Coupon Discount/);
});

test('invoice rendering safely rejects empty and invalid order data', () => {
  for (const invalidOrder of [
    null,
    { id: 2, items: [] },
    { id: 3, items: null },
    { id: 4, items: [{ id: 1, name: 'Rice', hsn: '1006', qty: 1 }] },
    { id: 5, items: [{ id: 1, name: 'Rice', hsn: '1006', price: 500, qty: 0 }] },
    { id: 6, total: NaN, items: [{ id: 1, name: 'Rice', hsn: '1006', price: 500, qty: 1 }] },
    { id: 7, total: '', items: [{ id: 1, name: 'Rice', hsn: '1006', price: 500, qty: 1 }] },
    { id: 8, total: 500, items: [{ id: 1, name: 'Rice', hsn: '1006', price: 500, qty: 1, gstRate: Infinity }] }
  ]) {
    const html = invoice.render(invalidOrder);
    assert.match(html, /Invoice unavailable/);
    assert.doesNotMatch(html, /Invoice Total/);
  }
});
