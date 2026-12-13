var db = require('./db');

exports.read = function () {
  return db.loadAll();
};

exports.write = function (data) {
  db.saveAll(data);
};

exports.transaction = function (fn) {
  var data = db.loadAll();
  var result = fn(data);
  db.saveAll(data);
  return result;
};

exports.appendAudit = function (data, action, details) {
  if (!data.auditLog) data.auditLog = [];
  data.auditLog.unshift({
    ts: new Date().toISOString(),
    action: action,
    details: details || ''
  });
  if (data.auditLog.length > 100) {
    data.auditLog = data.auditLog.slice(0, 100);
  }
};

exports.backup = function () {
  return db.backup();
};
