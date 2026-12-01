'use strict';

const { nextId } = require('../store');
const { hashPassword } = require('../utils/password');
const { validateUser } = require('../validators');
const { requireAdmin, pagination, paginate } = require('../middleware');
const { notFound, conflict, forbidden } = require('../utils/errors');
const { isActive } = require('../services/bookings');
const { publicUser } = require('./auth');

/** CRUD entitas Users (khusus Admin GOR). */
function register(app, db) {
  const find = (id) => {
    const u = db.users.find((x) => x.user_id === id);
    if (!u) throw notFound('Pengguna tidak ditemukan.');
    return u;
  };

  const assertUnique = (data, ignoreId = null) => {
    if (data.email && db.users.some((u) => u.email === data.email && u.user_id !== ignoreId)) {
      throw conflict('Email sudah dipakai pengguna lain.', { email: 'Email sudah dipakai.' });
    }
    if (data.no_hp && db.users.some((u) => u.no_hp === data.no_hp && u.user_id !== ignoreId)) {
      throw conflict('Nomor HP sudah dipakai pengguna lain.', { no_hp: 'Nomor HP sudah dipakai.' });
    }
  };

  // GET /api/users?q=&peran=&page=&limit=
  app.get('/api/users', requireAdmin, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const peran = String(req.query.peran || '');
    let list = db.users.filter((u) => (!q || u.nama.toLowerCase().includes(q) || u.email.includes(q)) && (!peran || u.peran === peran));
    list = list.map(publicUser);
    res.json(paginate(list, pagination(req.query)));
  });

  app.get('/api/users/:id', requireAdmin, (req, res) => {
    res.json({ data: publicUser(find(req.params.id)) });
  });

  app.post('/api/users', requireAdmin, (req, res) => {
    const data = validateUser(req.body);
    assertUnique(data);
    const user = {
      user_id: nextId(db.users, 'user_id', 'U'),
      nama: data.nama, no_hp: data.no_hp, email: data.email, peran: data.peran,
      password_hash: hashPassword(data.password),
    };
    db.users.push(user);
    res.status(201).json({ data: publicUser(user) });
  });

  app.put('/api/users/:id', requireAdmin, (req, res) => {
    const user = find(req.params.id);
    const data = validateUser(req.body, { partial: true });
    assertUnique(data, user.user_id);
    if (data.peran && data.peran !== user.peran && user.user_id === req.user.user_id) {
      throw forbidden('Anda tidak bisa mengubah peran akun Anda sendiri.');
    }
    const { password, ...fields } = data;
    Object.assign(user, fields);
    if (password) user.password_hash = hashPassword(password);
    res.json({ data: publicUser(user) });
  });

  app.delete('/api/users/:id', requireAdmin, (req, res) => {
    const user = find(req.params.id);
    if (user.user_id === req.user.user_id) throw forbidden('Anda tidak bisa menghapus akun Anda sendiri.');
    if (db.bookings.some((b) => b.user_id === user.user_id && isActive(b))) {
      throw conflict('Pengguna masih punya reservasi aktif. Batalkan atau selesaikan dulu.');
    }
    db.users.splice(db.users.indexOf(user), 1);
    for (const [token, s] of db.sessions) if (s.user_id === user.user_id) db.sessions.delete(token);
    res.json({ data: { message: 'Pengguna dihapus.' } });
  });
}

module.exports = { register };
