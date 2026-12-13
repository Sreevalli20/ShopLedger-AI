var crypto = require('crypto');

function resolveAuthSettings(env) {
  var secret = env.SHOPLEDGER_AUTH_SECRET;
  var adminPassword = env.SHOPLEDGER_ADMIN_PASSWORD;

  if (env.NODE_ENV === 'production') {
    var errors = [];
    if (!secret || !secret.trim()) {
      errors.push('SHOPLEDGER_AUTH_SECRET is required');
    } else if (secret.trim() !== secret || Buffer.byteLength(secret, 'utf8') < 32) {
      errors.push('SHOPLEDGER_AUTH_SECRET must be at least 32 bytes with no surrounding whitespace');
    }

    if (!adminPassword || !adminPassword.trim()) {
      errors.push('SHOPLEDGER_ADMIN_PASSWORD is required');
    } else if (adminPassword.length < 16) {
      errors.push('SHOPLEDGER_ADMIN_PASSWORD must be at least 16 characters');
    }

    if (errors.length) {
      throw new Error('Invalid production authentication configuration: ' + errors.join('; '));
    }
  }

  return {
    secret: secret && secret.trim() ? secret : crypto.randomBytes(32).toString('hex'),
    adminPassword: adminPassword && adminPassword.trim() ? adminPassword : null
  };
}

var AUTH_SETTINGS = resolveAuthSettings(process.env);
var SECRET = AUTH_SETTINGS.secret;
var TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

var USERS = {
  admin: {
    username: 'admin',
    passwordHash: null, // set on first run or via env
    role: 'owner',
    name: 'Shop Owner'
  }
};

function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  var hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt: salt, hash: hash };
}

function verifyPassword(password, salt, hash) {
  var computed = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(hash, 'hex'));
}

function createToken(user) {
  var payload = {
    sub: user.username,
    role: user.role,
    name: user.name,
    exp: Date.now() + TOKEN_TTL_MS
  };
  var data = JSON.stringify(payload);
  var signature = crypto.createHmac('sha256', SECRET).update(data).digest('hex');
  return Buffer.from(data).toString('base64') + '.' + signature;
}

function verifyToken(token) {
  if (!token) return null;
  var parts = token.split('.');
  if (parts.length !== 2) return null;
  var data = Buffer.from(parts[0], 'base64').toString('utf8');
  var signature = parts[1];
  var expected = crypto.createHmac('sha256', SECRET).update(data).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
    return null;
  }
  try {
    var payload = JSON.parse(data);
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function getUser(username) {
  return USERS[username] || null;
}

function setPassword(username, password) {
  var user = USERS[username];
  if (!user) return false;
  var hashed = hashPassword(password);
  user.passwordHash = hashed.hash;
  user.passwordSalt = hashed.salt;
  return true;
}

function initConfiguredAdmin() {
  var admin = USERS.admin;
  if (!admin.passwordHash && AUTH_SETTINGS.adminPassword) {
    setPassword('admin', AUTH_SETTINGS.adminPassword);
  }
}

function authenticate(username, password) {
  var user = getUser(username);
  if (!user || !user.passwordHash) return null;
  if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) return null;
  return user;
}

function requireAuth(req, res, next) {
  var token = req.cookies && req.cookies.shopledger_token;
  if (!token) {
    var authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    }
  }
  var payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.user = payload;
  next();
}

function requireRole(roles) {
  return function (req, res, next) {
    if (!req.user || roles.indexOf(req.user.role) === -1) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

initConfiguredAdmin();

module.exports = {
  hashPassword: hashPassword,
  verifyPassword: verifyPassword,
  createToken: createToken,
  verifyToken: verifyToken,
  authenticate: authenticate,
  requireAuth: requireAuth,
  requireRole: requireRole,
  getUser: getUser,
  setPassword: setPassword
};
