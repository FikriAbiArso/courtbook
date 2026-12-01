'use strict';

const { nextId } = require('../store');
const { hashPassword, verifyPassword } = require('../utils/password');
const { validateUser, normalizePhone } = require('../validators');
const { createSession, requireAuth } = require('../middleware');
const { conflict, invalid, unauthorized } = require('../utils/errors');

const ADMIN_CODE = process.env.ADMIN_CODE || 'COURTBOOK-ADMIN';

/** Data user yang aman dikirim ke client (tanpa hash kata sandi). */
function publicUser(u) {
  const { password_hash, ...rest } = u;
  return rest;
}

function register(app, db) {
  // POST /api/auth/register  -> daftar akun baru
  app.post('/api/auth/register', (req, res) => {
    const body = req.body || {};
    const data = validateUser(body);

    const errors = {};
    if (body.konfirmasi_password !== body.password) errors.konfirmasi_password = 'Konfirmasi kata sandi tidak sama.';
    if (data.peran === 'Admin GOR' && body.kode_admin !== ADMIN_CODE) errors.kode_admin = 'Kode Admin GOR salah.';
    if (Object.keys(errors).length) throw invalid(errors);

    if (db.users.some((u) => u.email === data.email)) throw conflict('Email sudah terdaftar.', { email: 'Email sudah terdaftar.' });
    if (db.users.some((u) => u.no_hp === data.no_hp)) throw conflict('Nomor HP sudah terdaftar.', { no_hp: 'Nomor HP sudah terdaftar.' });

    const user = {
      user_id: nextId(db.users, 'user_id', 'U'),
      nama: data.nama,
      no_hp: data.no_hp,
      email: data.email,
      peran: data.peran,
      password_hash: hashPassword(data.password),
    };
    db.users.push(user);
    res.status(201).json({ data: publicUser(user) });
  });

  // POST /api/auth/login  -> masuk dengan email atau nomor HP
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body || {};
    if (typeof identifier !== 'string' || !identifier.trim() || typeof password !== 'string' || !password) {
      throw invalid({
        identifier: !identifier ? 'Email atau nomor HP wajib diisi.' : undefined,
        password: !password ? 'Kata sandi wajib diisi.' : undefined,
      });
    }
    const id = identifier.trim().toLowerCase();
    const phone = normalizePhone(id);
    const user = db.users.find((u) => u.email === id || (phone && u.no_hp === phone));

    // pesan sengaja sama untuk "user tidak ada" dan "sandi salah"
    if (!user || !verifyPassword(password, user.password_hash)) {
      throw unauthorized('Email/nomor HP atau kata sandi salah.');
    }
    const session = createSession(db, user.user_id);
    res.json({ data: { token: session.token, expires_at: session.expires_at, user: publicUser(user) } });
  });

  // GET /api/auth/me  -> profil user yang sedang login
  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ data: publicUser(req.user) });
  });

  // POST /api/auth/logout
  app.post('/api/auth/logout', requireAuth, (req, res) => {
    db.sessions.delete(req.token);
    res.json({ data: { message: 'Berhasil keluar.' } });
  });
}

module.exports = { register, publicUser };
