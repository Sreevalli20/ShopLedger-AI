var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var auth = require('../lib/auth');
var dates = require('../lib/dates');

var router = express.Router();

router.post('/inventory/stock-in', auth.requireRole(['owner', 'manager']), function (req, res) {
  var body = req.body || {};
  var productId = Number(body.productId);
  var quantity = Number(body.quantity);
  var unitCost = Number(body.unitCost || 0);
  var supplier = String(body.supplier || '').trim();
  var invoiceNumber = String(body.invoiceNumber || '').trim();
  var notes = String(body.notes || '').trim();

  if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'Valid product ID and positive integer quantity are required' });
  }
  if (unitCost < 0) {
    return res.status(400).json({ error: 'Unit cost cannot be negative' });
  }

  var result = store.transaction(function (db) {
    var product = inventory.find(db.products, productId);
    if (!product) {
      return { status: 404, error: 'Product not found' };
    }

    product.stock = Number(product.stock || 0) + quantity;

    if (!db.stockMovements) db.stockMovements = [];
    db.stockMovements.unshift({
      id: db.stockMovements.length + 1,
      date: dates.today(),
      productId: product.id,
      productName: product.name,
      type: 'stock_in',
      quantity: quantity,
      unitCost: unitCost,
      totalCost: unitCost * quantity,
      supplier: supplier,
      invoiceNumber: invoiceNumber,
      notes: notes
    });

    store.appendAudit(db, 'STOCK_IN', 'Stock-in: ' + quantity + ' units of ' + product.name + ' from ' + (supplier || 'unknown supplier'));
    return { status: 201, product: product, movement: db.stockMovements[0] };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.status(result.status).json(result);
});

router.get('/inventory/movements', function (req, res) {
  var db = store.read();
  var movements = db.stockMovements || [];

  if (req.query.productId) {
    movements = movements.filter(function (m) { return m.productId == req.query.productId; });
  }
  if (req.query.type) {
    movements = movements.filter(function (m) { return m.type === req.query.type; });
  }
  if (req.query.from) {
    var fromKey = dates.toSortableKey(req.query.from);
    movements = movements.filter(function (m) { return dates.toSortableKey(m.date) >= fromKey; });
  }
  if (req.query.to) {
    var toKey = dates.toSortableKey(req.query.to);
    movements = movements.filter(function (m) { return dates.toSortableKey(m.date) <= toKey; });
  }

  res.json(movements.slice(0, 100));
});

router.get('/inventory/valuation', function (req, res) {
  var db = store.read();
  var valuation = db.products.map(function (p) {
    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      stock: p.stock,
      reserved: p.reserved || 0,
      sellable: inventory.getSellableStock(p),
      price: p.price,
      stockValue: (p.stock || 0) * p.price
    };
  });

  var totalValue = valuation.reduce(function (sum, v) { return sum + v.stockValue; }, 0);
  res.json({
    items: valuation,
    totalValue: Math.round(totalValue * 100) / 100,
    totalSkus: valuation.length
  });
});

router.get('/inventory/reorder-suggestions', function (req, res) {
  var db = store.read();
  var suggestions = [];

  db.products.forEach(function (p) {
    var sellable = inventory.getSellableStock(p);
    var reorderLevel = p.reorderLevel || 10;
    if (sellable <= reorderLevel) {
      var avgDailySales = 0;
      var recentOrders = db.orders.filter(function (o) {
        return o.status !== 'cancelled' && dates.toSortableKey(o.date) >= dates.toSortableKey(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
      });

      var totalSold = 0;
      recentOrders.forEach(function (o) {
        o.items.forEach(function (item) {
          if (item.id === p.id) totalSold += item.qty;
        });
      });
      avgDailySales = totalSold / 30;

      var suggestedQty = Math.max(reorderLevel * 2 - sellable, Math.ceil(avgDailySales * 14));
      suggestions.push({
        productId: p.id,
        sku: p.sku,
        name: p.name,
        currentStock: sellable,
        reorderLevel: reorderLevel,
        avgDailySales: Math.round(avgDailySales * 100) / 100,
        suggestedQuantity: suggestedQty,
        urgency: sellable === 0 ? 'critical' : sellable <= reorderLevel / 2 ? 'high' : 'medium'
      });
    }
  });

  res.json(suggestions);
});

module.exports = router;
