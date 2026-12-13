var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var tax = require('../lib/tax');
var auth = require('../lib/auth');

var router = express.Router();

function validateProduct(body) {
  var errors = [];
  if (!body.name || String(body.name).trim().length === 0) {
    errors.push('Product name is required');
  }
  if (!body.sku || String(body.sku).trim().length === 0) {
    errors.push('SKU is required');
  }
  if (body.price === undefined || body.price === null || isNaN(Number(body.price)) || Number(body.price) < 0) {
    errors.push('Valid price is required');
  }
  if (body.stock !== undefined && (!Number.isInteger(Number(body.stock)) || Number(body.stock) < 0)) {
    errors.push('Stock must be a non-negative integer');
  }
  if (body.hsn && !/^\d{4,8}$/.test(String(body.hsn))) {
    errors.push('HSN must be 4-8 digits');
  }
  return errors;
}

router.get('/products', function (req, res) {
  var db = store.read();
  var products = db.products.map(function (p) {
    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      hsn: p.hsn,
      gstPercent: tax.getSlabPercent(p),
      price: p.price,
      stock: p.stock,
      reserved: p.reserved || 0,
      sellable: inventory.getSellableStock(p),
      reorderLevel: p.reorderLevel || 10
    };
  });

  if (req.query.category) {
    products = products.filter(function (p) { return p.category === req.query.category; });
  }
  if (req.query.search) {
    var q = String(req.query.search).toLowerCase();
    products = products.filter(function (p) {
      return p.name.toLowerCase().indexOf(q) !== -1 ||
        p.sku.toLowerCase().indexOf(q) !== -1 ||
        String(p.hsn).indexOf(q) !== -1;
    });
  }

  res.json(products);
});

router.post('/products', auth.requireRole(['owner', 'manager']), function (req, res) {
  var body = req.body || {};
  var errors = validateProduct(body);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join('; ') });
  }

  var result = store.transaction(function (db) {
    var sku = String(body.sku).trim().toUpperCase();
    var exists = db.products.find(function (p) { return p.sku === sku; });
    if (exists) {
      return { status: 409, error: 'SKU already exists: ' + sku };
    }

    var maxId = db.products.reduce(function (max, p) { return Math.max(max, p.id); }, 0);
    var product = {
      id: maxId + 1,
      sku: sku,
      name: String(body.name).trim(),
      category: body.category || 'General',
      unit: body.unit || 'pcs',
      hsn: body.hsn || '',
      price: Number(body.price),
      stock: Number(body.stock || 0),
      reserved: 0,
      reorderLevel: Number(body.reorderLevel || 10)
    };

    db.products.push(product);
    store.appendAudit(db, 'PRODUCT_CREATED', 'Product #' + product.id + ' (' + product.name + ') created');
    return { status: 201, product: product };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.status(result.status).json(result.product);
});

router.put('/products/:id', auth.requireRole(['owner', 'manager']), function (req, res) {
  var body = req.body || {};
  var errors = validateProduct(body);
  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join('; ') });
  }

  var result = store.transaction(function (db) {
    var product = inventory.find(db.products, req.params.id);
    if (!product) {
      return { status: 404, error: 'Product not found' };
    }

    var sku = String(body.sku).trim().toUpperCase();
    var exists = db.products.find(function (p) { return p.sku === sku && p.id !== product.id; });
    if (exists) {
      return { status: 409, error: 'SKU already exists: ' + sku };
    }

    product.sku = sku;
    product.name = String(body.name).trim();
    product.category = body.category || product.category;
    product.unit = body.unit || product.unit;
    product.hsn = body.hsn || product.hsn;
    product.price = Number(body.price);
    product.stock = Number(body.stock !== undefined ? body.stock : product.stock);
    product.reorderLevel = Number(body.reorderLevel || product.reorderLevel || 10);

    store.appendAudit(db, 'PRODUCT_UPDATED', 'Product #' + product.id + ' (' + product.name + ') updated');
    return { status: 200, product: product };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.json(result.product);
});

router.delete('/products/:id', auth.requireRole(['owner']), function (req, res) {
  var result = store.transaction(function (db) {
    var index = db.products.findIndex(function (p) { return p.id == req.params.id; });
    if (index === -1) {
      return { status: 404, error: 'Product not found' };
    }
    var product = db.products[index];
    db.products.splice(index, 1);
    store.appendAudit(db, 'PRODUCT_DELETED', 'Product #' + product.id + ' (' + product.name + ') deleted');
    return { status: 200, ok: true };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.json({ ok: true });
});

router.post('/products/:id/adjust-stock', auth.requireRole(['owner', 'manager']), function (req, res) {
  var body = req.body || {};
  var delta = Number(body.delta);
  var reason = String(body.reason || '').trim();

  if (!reason) {
    return res.status(400).json({ error: 'Reason is required for stock adjustment' });
  }
  if (!Number.isInteger(delta) || delta === 0) {
    return res.status(400).json({ error: 'Delta must be a non-zero integer' });
  }

  var result = store.transaction(function (db) {
    var product = inventory.find(db.products, req.params.id);
    if (!product) {
      return { status: 404, error: 'Product not found' };
    }

    var newStock = Number(product.stock || 0) + delta;
    if (newStock < 0) {
      return { status: 409, error: 'Adjustment would make stock negative' };
    }

    product.stock = newStock;
    store.appendAudit(db, 'STOCK_ADJUSTED', 'Product #' + product.id + ' stock adjusted by ' + delta + ' (' + reason + ')');
    return { status: 200, product: product };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.json(result.product);
});

router.get('/coupons', function (req, res) {
  var coupons = require('../lib/coupons');
  res.json(coupons.listActive());
});

module.exports = router;
