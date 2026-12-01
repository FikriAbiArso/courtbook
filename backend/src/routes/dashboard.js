'use strict';

const { requireAuth } = require('../middleware');
const { dateWIB, minutesNowWIB, toMinutes } = require('../utils/time');
const { isActive } = require('../services/bookings');

/** Ringkasan untuk kartu statistik di halaman Dashboard. */
function register(app, db) {
  app.get('/api/dashboard/summary', requireAuth, (req, res) => {
    const today = dateWIB();
    const nowMin = minutesNowWIB();
    const isAdmin = req.user.peran === 'Admin GOR';
    const mine = db.bookings.filter((b) => isAdmin || b.user_id === req.user.user_id);

    const todayList = mine.filter((b) => b.tanggal === today && b.status !== 'Dibatalkan');
    const pending = mine.filter((b) => b.status === 'Menunggu Konfirmasi' && b.tanggal >= today);
    const nearestPending = pending.map((b) => b.tanggal).sort()[0] || null;

    res.json({
      data: {
        tanggal_hari_ini: today,
        lapangan: {
          total: db.courts.length,
          aktif: db.courts.filter((c) => c.status === 'Aktif').length,
          maintenance: db.courts.filter((c) => c.status === 'Maintenance').length,
        },
        reservasi_hari_ini: {
          total: todayList.length,
          berlangsung: todayList.filter((b) => b.status === 'Berlangsung').length,
          mulai_kurang_1_jam: todayList.filter((b) => {
            const diff = toMinutes(b.jam_mulai) - nowMin;
            return isActive(b) && b.status !== 'Berlangsung' && diff >= 0 && diff < 60;
          }).length,
        },
        menunggu_konfirmasi: { total: pending.length, tanggal_terdekat: nearestPending },
      },
    });
  });
}

module.exports = { register };
