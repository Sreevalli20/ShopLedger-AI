var express = require('express');
var auth = require('../lib/auth');

var router = express.Router();

router.post('/auth/login', function (req, res) {
  var body = req.body || {};
  var username = String(body.username || '').trim();
  var password = String(body.password || '');

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  var user = auth.authenticate(username, password);
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  var token = auth.createToken(user);
  res.cookie('shopledger_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 24 * 60 * 60 * 1000
  });

  res.json({
    ok: true,
    user: {
      username: user.username,
      name: user.name,
      role: user.role
    }
  });
});

router.post('/auth/logout', function (req, res) {
  res.clearCookie('shopledger_token');
  res.json({ ok: true });
});

router.get('/auth/me', auth.requireAuth, function (req, res) {
  res.json({ user: req.user });
});

module.exports = router;
