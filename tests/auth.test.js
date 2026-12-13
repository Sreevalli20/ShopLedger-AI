const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const projectRoot = path.join(__dirname, '..');
const shopEnvNames = [
  'SHOPLEDGER_SHOP_NAME',
  'SHOPLEDGER_SHOP_TAGLINE',
  'SHOPLEDGER_SHOP_ADDRESS',
  'SHOPLEDGER_SHOP_PHONE',
  'SHOPLEDGER_SHOP_GSTIN',
  'SHOPLEDGER_SHOP_STATE_CODE'
];

function runNode(source, overrides) {
  const env = { ...process.env };
  [
    'NODE_ENV',
    'SHOPLEDGER_AUTH_SECRET',
    'SHOPLEDGER_ADMIN_PASSWORD',
    ...shopEnvNames
  ].forEach(name => delete env[name]);
  Object.assign(env, overrides || {});

  return spawnSync(process.execPath, ['-e', source], {
    cwd: projectRoot,
    env,
    encoding: 'utf8',
    timeout: 10000
  });
}

function makePassword() {
  return crypto.randomBytes(24).toString('hex');
}

test('production refuses to start without environment authentication credentials', () => {
  const result = runNode("require('./lib/auth');", { NODE_ENV: 'production' });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SHOPLEDGER_AUTH_SECRET/);
  assert.match(result.stderr, /SHOPLEDGER_ADMIN_PASSWORD/);
  assert.equal(result.stdout.length, 0);
});

test('production rejects a signing secret shorter than 32 bytes without echoing it', () => {
  const secret = 's'.repeat(31);
  const password = makePassword();
  const result = runNode("require('./lib/auth');", {
    NODE_ENV: 'production',
    SHOPLEDGER_AUTH_SECRET: secret,
    SHOPLEDGER_ADMIN_PASSWORD: password
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SHOPLEDGER_AUTH_SECRET/);
  assert.equal(result.stderr.includes(secret), false);
  assert.equal(result.stderr.includes(password), false);
});

test('production rejects an admin password shorter than 16 characters without echoing it', () => {
  const secret = crypto.randomBytes(32).toString('hex');
  const password = crypto.randomBytes(7).toString('hex');
  const result = runNode("require('./lib/auth');", {
    NODE_ENV: 'production',
    SHOPLEDGER_AUTH_SECRET: secret,
    SHOPLEDGER_ADMIN_PASSWORD: password
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SHOPLEDGER_ADMIN_PASSWORD/);
  assert.equal(result.stderr.includes(secret), false);
  assert.equal(result.stderr.includes(password), false);
});

test('production accepts strong environment credentials without logging them', () => {
  const secret = crypto.randomBytes(32).toString('hex');
  const password = makePassword();
  const result = runNode(
    "const auth = require('./lib/auth');" +
      "const user = auth.authenticate('admin', process.env.SHOPLEDGER_ADMIN_PASSWORD);" +
      "if (!user || !auth.verifyToken(auth.createToken(user))) process.exit(2);",
    {
      NODE_ENV: 'production',
      SHOPLEDGER_AUTH_SECRET: secret,
      SHOPLEDGER_ADMIN_PASSWORD: password
    }
  );

  assert.equal(result.status, 0);
  assert.equal(result.stdout.length, 0);
  assert.equal(result.stderr.length, 0);
});

test('development has no default admin password and emits no credential logs', () => {
  const result = runNode(
    "const auth = require('./lib/auth');" +
      "if (auth.getUser('admin').passwordHash) process.exit(2);"
  );

  assert.equal(result.status, 0);
  assert.equal(result.stdout.length, 0);
  assert.equal(result.stderr.length, 0);
});

test('default shop profile contains only generic demo values', () => {
  const result = runNode(
    "const config = require('./config');" +
      "const shop = config.shop;" +
      "if (shop.name !== 'ShopLedger Demo Shop' || shop.address || shop.phone || shop.gstin || shop.stateCode) process.exit(2);" +
      "if (Object.prototype.hasOwnProperty.call(config, 'adminKey')) process.exit(3);"
  );

  assert.equal(result.status, 0);
});

test('shop profile can be configured through environment variables', () => {
  const result = runNode(
    "const shop = require('./config').shop;" +
      "if (shop.name !== process.env.SHOPLEDGER_SHOP_NAME || shop.address !== process.env.SHOPLEDGER_SHOP_ADDRESS || shop.gstin !== process.env.SHOPLEDGER_SHOP_GSTIN) process.exit(2);",
    {
      SHOPLEDGER_SHOP_NAME: 'Synthetic Shop',
      SHOPLEDGER_SHOP_ADDRESS: 'Example Street',
      SHOPLEDGER_SHOP_GSTIN: 'SYNTHETIC-GSTIN'
    }
  );

  assert.equal(result.status, 0);
});
