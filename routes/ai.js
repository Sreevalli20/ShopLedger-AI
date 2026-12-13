var express = require('express');
var store = require('../lib/store');
var reports = require('../lib/reports');
var ledger = require('../lib/ledger');
var inventory = require('../lib/inventory');
var dates = require('../lib/dates');
var money = require('../lib/money');

var router = express.Router();

function getDailySales(db, dateStr) {
  var targetDate = dates.toSortableKey(dateStr || dates.today());
  return db.orders.filter(function (o) {
    return o.status !== 'cancelled' && dates.toSortableKey(o.date) === targetDate;
  });
}

function getTopProducts(db, days) {
  var cutoff = new Date(Date.now() - (days || 30) * 24 * 60 * 60 * 1000);
  var cutoffKey = dates.toSortableKey(cutoff);
  var productSales = {};

  db.orders.forEach(function (o) {
    if (o.status === 'cancelled') return;
    if (dates.toSortableKey(o.date) < cutoffKey) return;
    o.items.forEach(function (item) {
      var key = item.id;
      if (!productSales[key]) {
        productSales[key] = { id: item.id, name: item.name, qty: 0, revenue: 0 };
      }
      productSales[key].qty += item.qty;
      productSales[key].revenue += item.price * item.qty;
    });
  });

  return Object.values(productSales).sort(function (a, b) {
    return b.revenue - a.revenue;
  }).slice(0, 10);
}

function getOutstandingCustomers(db) {
  return ledger.listCustomers(db)
    .filter(function (c) { return c.balance > 0; })
    .sort(function (a, b) { return b.balance - a.balance; });
}

function getLowStockProducts(db) {
  return db.products
    .map(function (p) {
      var sellable = inventory.getSellableStock(p);
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        stock: sellable,
        reorderLevel: p.reorderLevel || 10,
        price: p.price
      };
    })
    .filter(function (p) { return p.stock <= p.reorderLevel; })
    .sort(function (a, b) { return a.stock - b.stock; });
}

function getCashFlowSummary(db) {
  var today = dates.today();
  var todayOrders = getDailySales(db, today);
  var todayRevenue = todayOrders.reduce(function (sum, o) { return sum + o.total; }, 0);
  var todaySettlements = db.settlements.filter(function (s) {
    return dates.toSortableKey(s.date) === dates.toSortableKey(today);
  });
  var todayCollections = todaySettlements.reduce(function (sum, s) { return sum + s.amount; }, 0);

  return {
    date: today,
    revenue: money.round2(todayRevenue),
    collections: money.round2(todayCollections),
    netCashFlow: money.round2(todayCollections - todayRevenue),
    orderCount: todayOrders.length
  };
}

router.get('/ai/insights', function (req, res) {
  var db = store.read();
  var summary = reports.getDashboardSummary(db);
  var topProducts = getTopProducts(db, 30);
  var outstanding = getOutstandingCustomers(db);
  var lowStock = getLowStockProducts(db);
  var cashFlow = getCashFlowSummary(db);

  var insights = [];

  if (cashFlow.revenue > 0) {
    insights.push({
      type: 'revenue',
      priority: 'high',
      title: 'Today\'s Sales',
      message: 'You sold ₹' + cashFlow.revenue.toFixed(2) + ' across ' + cashFlow.orderCount + ' orders today.',
      data: cashFlow
    });
  }

  if (outstanding.length > 0) {
    var totalDue = outstanding.reduce(function (sum, c) { return sum + c.balance; }, 0);
    insights.push({
      type: 'khata',
      priority: 'high',
      title: 'Outstanding Credit',
      message: '₹' + totalDue.toFixed(2) + ' is owed by ' + outstanding.length + ' customers. Highest: ' + outstanding[0].name + ' (₹' + outstanding[0].balance.toFixed(2) + ')',
      data: { totalDue, customers: outstanding.slice(0, 5) }
    });
  }

  if (lowStock.length > 0) {
    insights.push({
      type: 'inventory',
      priority: 'medium',
      title: 'Low Stock Alert',
      message: lowStock.length + ' products are below reorder level. Top concern: ' + lowStock[0].name + ' (' + lowStock[0].stock + ' left)',
      data: { products: lowStock.slice(0, 5) }
    });
  }

  if (topProducts.length > 0) {
    insights.push({
      type: 'products',
      priority: 'low',
      title: 'Top Products (30 days)',
      message: 'Best seller: ' + topProducts[0].name + ' with ' + topProducts[0].qty + ' units sold',
      data: { products: topProducts.slice(0, 5) }
    });
  }

  res.json({
    mode: 'demo',
    message: 'AI insights are in demo mode. Connect OpenAI API key for advanced analysis.',
    generatedAt: new Date().toISOString(),
    insights: insights,
    summary: summary
  });
});

router.post('/ai/ask', function (req, res) {
  var body = req.body || {};
  var question = String(body.question || '').toLowerCase().trim();

  if (!question) {
    return res.status(400).json({ error: 'Question is required' });
  }

  var db = store.read();
  var response = {
    mode: 'demo',
    question: body.question,
    answer: '',
    data: null,
    suggestions: []
  };

  if (question.includes('sell') || question.includes('revenue') || question.includes('today')) {
    var cashFlow = getCashFlowSummary(db);
    response.answer = 'Today you sold ₹' + cashFlow.revenue.toFixed(2) + ' across ' + cashFlow.orderCount + ' orders. Collections: ₹' + cashFlow.collections.toFixed(2);
    response.data = cashFlow;
  } else if (question.includes('owe') || question.includes('khata') || question.includes('credit') || question.includes('due')) {
    var outstanding = getOutstandingCustomers(db);
    var totalDue = outstanding.reduce(function (sum, c) { return sum + c.balance; }, 0);
    response.answer = 'Total outstanding credit: ₹' + totalDue.toFixed(2) + ' across ' + outstanding.length + ' customers.';
    response.data = { customers: outstanding.slice(0, 10), totalDue };
  } else if (question.includes('stock') || question.includes('inventory') || question.includes('low') || question.includes('restock')) {
    var lowStock = getLowStockProducts(db);
    response.answer = lowStock.length + ' products are below reorder level.';
    response.data = { products: lowStock.slice(0, 10) };
  } else if (question.includes('profit') || question.includes('margin')) {
    var summary = reports.getDashboardSummary(db);
    response.answer = 'Gross revenue: ₹' + summary.grossRevenue.toFixed(2) + '. GST collected: ₹' + summary.totalTaxCollected.toFixed(2) + '. Discounts: ₹' + summary.totalDiscountGiven.toFixed(2);
    response.data = summary;
  } else {
    response.answer = 'I can help with sales, khata dues, stock levels, and financial summaries. Try asking "How much did I sell today?" or "Which customers owe me money?"';
    response.suggestions = [
      'How much did I sell today?',
      'Which customers owe me money?',
      'What products are low on stock?',
      'What were my top products this month?'
    ];
  }

  res.json(response);
});

router.post('/ai/parse-bill', function (req, res) {
  var body = req.body || {};
  var text = String(body.text || '').toLowerCase().trim();

  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }

  var db = store.read();
  var items = [];
  var unmatched = [];

  var productMatchers = db.products.map(function (p) {
    return {
      product: p,
      keywords: [p.name.toLowerCase(), p.sku.toLowerCase(), p.category.toLowerCase()]
    };
  });

  var quantityPattern = /(\d+)\s*(kg|g|l|ltr|liter|pkt|pack|btl|bottle|box|bag|jar|piece|pc|unit)/gi;
  var matches = text.match(quantityPattern) || [];

  matches.forEach(function (match) {
    var parts = match.match(/(\d+)\s*(kg|g|l|ltr|liter|pkt|pack|btl|bottle|box|bag|jar|piece|pc|unit)/i);
    if (!parts) return;

    var qty = parseInt(parts[1], 10);
    var unit = parts[2].toLowerCase();

    var remaining = text.replace(match, '').trim();
    var found = null;

    for (var i = 0; i < productMatchers.length; i++) {
      var pm = productMatchers[i];
      for (var j = 0; j < pm.keywords.length; j++) {
        if (remaining.includes(pm.keywords[j])) {
          found = pm.product;
          break;
        }
      }
      if (found) break;
    }

    if (found) {
      items.push({
        id: found.id,
        name: found.name,
        qty: qty,
        price: found.price,
        unit: found.unit
      });
    } else {
      unmatched.push(match);
    }
  });

  res.json({
    mode: 'demo',
    parsed: items,
    unmatched: unmatched,
    message: items.length > 0 ? 'Found ' + items.length + ' items. Please review before creating the order.' : 'Could not parse any items. Try: "2 kg rice, 1 oil"'
  });
});

module.exports = router;
