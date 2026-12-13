var tax = require('./tax');
var coupons = require('./coupons');
var money = require('./money');

exports.subtotal = function (items) {
  var paise = 0;
  for (var i = 0; i < items.length; i++) {
    paise += money.toPaise(items[i].price) * Number(items[i].qty);
  }
  return money.fromPaise(paise);
};

exports.discount = function (subtotal, code) {
  return coupons.calculateDiscount(subtotal, code);
};

exports.computeTotals = function (items, code) {
  var sub = exports.subtotal(items);
  var disc = exports.discount(sub, code);
  var discountRatio = sub > 0 ? disc / sub : 0;

  var totalTax = 0;
  var lineBreakdowns = [];

  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var lineGross = money.round2(Number(it.price) * Number(it.qty));
    var lineDiscount = money.round2(lineGross * discountRatio);
    var lineTaxable = money.round2(lineGross - lineDiscount);
    var rate = tax.getRateForItem(it);
    var lineTax = money.round2(lineTaxable * rate);

    totalTax = money.round2(totalTax + lineTax);
    lineBreakdowns.push({
      id: it.id,
      name: it.name,
      hsn: it.hsn || '',
      gstPercent: Math.round(rate * 100),
      gross: lineGross,
      discount: lineDiscount,
      taxable: lineTaxable,
      tax: lineTax,
      net: money.round2(lineTaxable + lineTax)
    });
  }

  var taxable = money.round2(sub - disc);
  var split = tax.splitCgstSgst(totalTax);

  return {
    subtotal: money.round2(sub),
    discount: money.round2(disc),
    taxable: taxable,
    tax: money.round2(totalTax),
    cgst: split.cgst,
    sgst: split.sgst,
    total: money.round2(taxable + totalTax),
    lines: lineBreakdowns
  };
};
