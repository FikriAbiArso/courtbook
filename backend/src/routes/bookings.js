'use strict';

const { nextId } = require('../store');
const { BOOKING_STATUS, validateBookingSchedule } = require('../validators');
const { requireAuth, requireAdmin, pagination, paginate } = require('../middleware');
const { notFound, forbidden, invalid } = require('../utils/errors');
const { assertSlotAvailable, toView, isActive } = require('../services/bookings');
const { dateWIB } = require('../utils/time');

/** CRUD entitas Bookings (melibatkan Users dan Courts). */
function register(app, db) {
  const isAdmin = (u) => u.peran === 'Admin GOR';

  const find = (id) => {
    const b = db.bookings.find((x) => x.booking_id === id);
    if (!b) throw notFound('Reservasi tidak ditemukan.');
    return b;
  };

  const assertCanSee = (user, booking) => {
    if (!isAdmin(user) && booking.user_id !== user.user_id) throw forbidden('Reservasi ini milik pengguna lain.');
  };

  // GET /api/bookings?q=&tanggal=&status=&aktif=1&page=&limit=
  app.get('/api/bookings', requireAuth, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const tanggal = String(req.query.tanggal || '');
    const status = String(req.query.status || '');
    const onlyActive = req.query.aktif === '1';
    const today = dateWIB();

    let list = db.bookings
      .filter((b) => isAdmin(req.user) || b.user_id === req.user.user_id)
      .map((b) => toView(db, b))
      .filter((b) => !q || b.nama_pelanggan.toLowerCase().includes(q) || b.nama_lapangan.toLowerCase().includes(q))
      .filter((b) => !tanggal || b.tanggal === tanggal)
      .filter((b) => !status || b.status === status)
      .filter((b) => !onlyActive || (isActive(b) && b.tanggal >= today));

    list.sort((a, b) => `${a.tanggal} ${a.jam_mulai}`.localeCompare(`${b.tanggal} ${b.jam_mulai}`));
    res.json(paginate(list, pagination(req.query)));
  });

  app.get('/api/bookings/:id', requireAuth, (req, res) => {
    const booking = find(req.params.id);
    assertCanSee(req.user, booking);
    res.json({ data: toView(db, booking) });
  });

  // POST /api/bookings  -> buat reservasi baru (cek bentrok + hitung total biaya)
  app.post('/api/bookings', requireAuth, (req, res) => {
    const body = req.body || {};
    const schedule = validateBookingSchedule(body);

    if (schedule.tanggal < dateWIB()) throw invalid({ tanggal: 'Tanggal reservasi tidak boleh sudah lewat.' });

    // pelanggan hanya boleh memesan untuk dirinya sendiri; admin boleh memilih pelanggan
    const userId = isAdmin(req.user) ? body.user_id : req.user.user_id;
    const user = db.users.find((u) => u.user_id === userId);
    if (!user) throw invalid({ user_id: 'Pelanggan wajib dipilih.' });

    const { total_biaya } = assertSlotAvailable(db, schedule);

    const booking = {
      booking_id: nextId(db.bookings, 'booking_id', 'B'),
      user_id: user.user_id,
      ...schedule,
      total_biaya,
      status: isAdmin(req.user) ? 'Dikonfirmasi' : 'Menunggu Konfirmasi',
    };
    db.bookings.push(booking);
    res.status(201).json({ data: toView(db, booking) });
  });

  // PUT /api/bookings/:id  -> ubah jadwal / status
  app.put('/api/bookings/:id', requireAuth, (req, res) => {
    const booking = find(req.params.id);
    assertCanSee(req.user, booking);
    const body = req.body || {};

    if (body.status !== undefined && !BOOKING_STATUS.includes(body.status)) {
      throw invalid({ status: `Status harus salah satu dari: ${BOOKING_STATUS.join(', ')}.` });
    }

    if (!isAdmin(req.user)) {
      // pelanggan hanya boleh membatalkan reservasinya sendiri
      const onlyCancel = Object.keys(body).length === 1 && body.status === 'Dibatalkan';
      if (!onlyCancel) throw forbidden('Pelanggan hanya bisa membatalkan reservasi.');
      if (!isActive(booking)) throw invalid({ status: 'Reservasi ini sudah tidak aktif.' });
      booking.status = 'Dibatalkan';
      return res.json({ data: toView(db, booking) });
    }

    const scheduleChanged = ['court_id', 'tanggal', 'jam_mulai', 'durasi_jam'].some((k) => body[k] !== undefined);
    if (scheduleChanged) {
      const changes = validateBookingSchedule(body, { partial: true });
      const next = { ...booking, ...changes };
      const { total_biaya } = assertSlotAvailable(db, next, booking.booking_id);
      Object.assign(booking, changes, { total_biaya });
    }
    if (body.status !== undefined) booking.status = body.status;

    return res.json({ data: toView(db, booking) });
  });

  app.delete('/api/bookings/:id', requireAdmin, (req, res) => {
    const booking = find(req.params.id);
    db.bookings.splice(db.bookings.indexOf(booking), 1);
    res.json({ data: { message: 'Reservasi dihapus.' } });
  });
}

module.exports = { register };
