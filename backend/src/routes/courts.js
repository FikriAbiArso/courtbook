'use strict';

const { nextId } = require('../store');
const { validateCourt } = require('../validators');
const { requireAdmin, pagination, paginate } = require('../middleware');
const { notFound, conflict } = require('../utils/errors');
const { isActive } = require('../services/bookings');

/** CRUD entitas Courts. Membaca daftar lapangan terbuka untuk semua; mengubah hanya Admin GOR. */
function register(app, db) {
  const find = (id) => {
    const c = db.courts.find((x) => x.court_id === id);
    if (!c) throw notFound('Lapangan tidak ditemukan.');
    return c;
  };

  // GET /api/courts?status=&jenis=&page=&limit=
  app.get('/api/courts', (req, res) => {
    const status = String(req.query.status || '');
    const jenis = String(req.query.jenis || '').toLowerCase();
    const list = db.courts.filter((c) => (!status || c.status === status) && (!jenis || c.jenis_olahraga.toLowerCase() === jenis));
    res.json(paginate(list, pagination(req.query)));
  });

  app.get('/api/courts/:id', (req, res) => {
    res.json({ data: find(req.params.id) });
  });

  app.post('/api/courts', requireAdmin, (req, res) => {
    const data = validateCourt(req.body);
    const court = { court_id: nextId(db.courts, 'court_id', 'C'), ...data };
    db.courts.push(court);
    res.status(201).json({ data: court });
  });

  app.put('/api/courts/:id', requireAdmin, (req, res) => {
    const court = find(req.params.id);
    Object.assign(court, validateCourt(req.body, { partial: true }));
    res.json({ data: court });
  });

  app.delete('/api/courts/:id', requireAdmin, (req, res) => {
    const court = find(req.params.id);
    if (db.bookings.some((b) => b.court_id === court.court_id && isActive(b))) {
      throw conflict('Lapangan masih punya reservasi aktif, belum bisa dihapus.');
    }
    db.courts.splice(db.courts.indexOf(court), 1);
    res.json({ data: { message: 'Lapangan dihapus.' } });
  });
}

module.exports = { register };
