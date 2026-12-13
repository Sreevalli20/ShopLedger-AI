var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');

var router = express.Router();

router.get('/orders', function (req, res) {
  var db = store.read();
  var filters = {
    status: req.query.status || 'all',
    search: req.query.search || '',
    from: req.query.from || '',
    to: req.query.to || ''
  };
  res.json(orders.list(db, filters));
});

router.get('/orders/:id', function (req, res) {
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json(o);
});

router.post('/orders', function (req, res) {
  var body = req.body || {};

  if (!body.items || !Array.isArray(body.items) || !body.items.length) {
    return res.status(400).json({ error: 'Pick at least one item to place an order' });
  }

  var allowedPaymentModes = ['cash', 'upi', 'khata'];
  var allowedStatuses = ['completed', 'pending'];
  var paymentMode = String(body.paymentMode || 'cash').toLowerCase();
  var status = String(body.status || 'completed').toLowerCase();

  if (allowedPaymentModes.indexOf(paymentMode) === -1) {
    return res.status(400).json({ error: 'Invalid payment mode' });
  }
  if (allowedStatuses.indexOf(status) === -1) {
    return res.status(400).json({ error: 'Invalid order status' });
  }

  var result = store.transaction(function (db) {
    var items = [];

    for (var i = 0; i < body.items.length; i++) {
      var p = inventory.find(db.products, body.items[i].id);
      if (!p) {
        return { status: 400, error: 'Unknown product ID ' + body.items[i].id };
      }
      var q = Number(body.items[i].qty);
      if (!Number.isInteger(q) || q < 1) {
        return { status: 400, error: 'Quantity must be a positive whole number for ' + p.name };
      }
      if (q > 1000) {
        return { status: 400, error: 'Quantity too large for ' + p.name };
      }

      items.push({
        id: p.id,
        sku: p.sku,
        name: p.name,
        hsn: p.hsn,
        price: p.price,
        qty: q
      });
    }

    var stock = inventory.check(db.products, items);
    if (!stock.ok) {
      return { status: 409, error: stock.msg };
    }

    var sub = pricing.subtotal(items);
    var rawCoupon = coupons.normalizeCode(body.coupon);
    if (rawCoupon) {
      var checkCoupon = coupons.validate(rawCoupon, sub);
      if (!checkCoupon.valid) {
        return { status: 400, error: checkCoupon.error };
      }
    }

    var totals = pricing.computeTotals(items, rawCoupon);
    var customerName = String(body.customer || '').trim() || 'Walk-in';
    var customerId = body.customerId ? Number(body.customerId) : null;

    if (customerId) {
      var custObj = ledger.findCustomer(db, customerId);
      if (!custObj) {
        return { status: 400, error: 'Customer account not found' };
      }
      customerName = custObj.name;
    }

    if (paymentMode === 'khata') {
      if (!customerId) {
        return { status: 400, error: 'Select a registered Khata customer account for credit billing' };
      }
      var khataRes = ledger.chargeOrderToKhata(db, customerId, totals.total);
      if (!khataRes.ok) {
        return { status: 409, error: khataRes.error };
      }
    }

    inventory.reserve(db.products, items);

    var order = orders.add(db, {
      customer: customerName,
      customerId: customerId,
      paymentMode: paymentMode,
      status: status,
      items: items,
      coupon: rawCoupon,
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.tax,
      total: totals.total
    });

    store.appendAudit(db, 'ORDER_CREATED', 'Order #' + order.id + ' (' + customerName + ') ₹' + order.total.toFixed(2));
    return { status: 201, order: order };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.status(result.status).json(result.order);
});

router.post('/orders/:id/cancel', function (req, res) {
  var reason = (req.body && req.body.reason) ? String(req.body.reason).slice(0, 200) : 'Cancelled from order desk';

  var result = store.transaction(function (db) {
    var cancelResult = orders.cancel(db, req.params.id, reason);
    if (!cancelResult.ok) {
      return { status: 400, error: cancelResult.error };
    }
    store.appendAudit(db, 'ORDER_CANCELLED', 'Order #' + cancelResult.order.id + ' cancelled');
    return { status: 200, order: cancelResult.order };
  });

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.json(result.order);
});

module.exports = router;
