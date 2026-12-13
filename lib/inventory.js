var config = require('../config');

function find(products, id) {
  for (var i = 0; i < products.length; i++) {
    if (products[i].id == id) return products[i];
  }
  return null;
}

exports.find = find;

function getSellableStock(product) {
  if (!product) return 0;
  var reserved = Number(product.reserved || 0);
  return Math.max(0, Number(product.stock || 0) - reserved);
}

exports.getSellableStock = getSellableStock;

exports.check = function (products, items) {
  for (var i = 0; i < items.length; i++) {
    var p = find(products, items[i].id);
    if (!p) return { ok: false, msg: 'Unknown product ' + items[i].id };

    var qty = Number(items[i].qty);
    var sellable = getSellableStock(p);
    if (qty > sellable) {
      return {
        ok: false,
        msg: p.name + ' has only ' + sellable + ' sellable available (requested ' + qty + ')'
      };
    }
  }
  return { ok: true };
};

exports.reserve = function (products, items) {
  for (var i = 0; i < items.length; i++) {
    var p = find(products, items[i].id);
    if (p) {
      p.stock = Math.max(0, Number(p.stock || 0) - Number(items[i].qty));
    }
  }
};

exports.release = function (products, items) {
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var p = find(products, item.id || item.productId);
    if (!p) continue;
    p.stock = Number(p.stock || 0) + Number(item.qty || 0);
  }
};

exports.adjust = function (products, productId, delta, reason) {
  var p = find(products, productId);
  if (!p) return { ok: false, error: 'Product not found' };
  var next = Number(p.stock || 0) + Number(delta);
  if (next < 0) return { ok: false, error: 'Adjustment would make stock negative' };
  p.stock = next;
  return { ok: true, product: p };
};

exports.summarize = function (products) {
  var totalSkus = products.length;
  var outOfStockCount = 0;
  var lowStockCount = 0;
  var totalValuation = 0;

  for (var i = 0; i < products.length; i++) {
    var p = products[i];
    var sellable = getSellableStock(p);
    var reorder = p.reorderLevel || config.inventory.defaultReorderLevel;

    totalValuation += Number(p.stock || 0) * Number(p.price || 0);
    if (sellable === 0) {
      outOfStockCount++;
    } else if (sellable <= reorder) {
      lowStockCount++;
    }
  }

  return {
    totalSkus: totalSkus,
    outOfStockCount: outOfStockCount,
    lowStockCount: lowStockCount,
    totalValuation: Math.round(totalValuation * 100) / 100
  };
};
