'use strict';

/**
 * "Database" CourtBook: semua data disimpan di memori sebagai object/array JSON.
 * Sesuai ketentuan Tugas 9, tidak ada database. Data kembali ke seed saat server restart.
 */

const { hashPassword } = require('./utils/password');
const { dateWIB } = require('./utils/time');

const DEMO_PASSWORD = 'password123';

function createDb(now = new Date()) {
  const hash = hashPassword(DEMO_PASSWORD);
  const hari0 = dateWIB(0, now);
  const hari1 = dateWIB(1, now);

  return {
    users: [
      { user_id: 'U01', nama: 'Dimas Pratama', no_hp: '081234567890', email: 'dimas@example.com', peran: 'Pelanggan', password_hash: hash },
      { user_id: 'U02', nama: 'Budi Santoso', no_hp: '081298765432', email: 'budi@courtbook.id', peran: 'Admin GOR', password_hash: hash },
      { user_id: 'U03', nama: 'Nadia S.', no_hp: '081355501122', email: 'nadia@example.com', peran: 'Pelanggan', password_hash: hash },
      { user_id: 'U04', nama: 'Reza K.', no_hp: '081355503344', email: 'reza@example.com', peran: 'Pelanggan', password_hash: hash },
    ],
    courts: [
      { court_id: 'C01', nama_lapangan: 'Padel A', jenis_olahraga: 'Padel', tarif_per_jam: 150000, status: 'Aktif' },
      { court_id: 'C02', nama_lapangan: 'Badminton 1', jenis_olahraga: 'Badminton', tarif_per_jam: 75000, status: 'Aktif' },
      { court_id: 'C03', nama_lapangan: 'Futsal Indoor', jenis_olahraga: 'Futsal', tarif_per_jam: 200000, status: 'Aktif' },
      { court_id: 'C04', nama_lapangan: 'Padel B', jenis_olahraga: 'Padel', tarif_per_jam: 150000, status: 'Aktif' },
      { court_id: 'C05', nama_lapangan: 'Badminton 2', jenis_olahraga: 'Badminton', tarif_per_jam: 75000, status: 'Aktif' },
      { court_id: 'C06', nama_lapangan: 'Futsal Outdoor', jenis_olahraga: 'Futsal', tarif_per_jam: 180000, status: 'Maintenance' },
    ],
    bookings: [
      { booking_id: 'B01', user_id: 'U03', court_id: 'C02', tanggal: hari0, jam_mulai: '18:00', durasi_jam: 1, total_biaya: 75000, status: 'Berlangsung' },
      { booking_id: 'B02', user_id: 'U01', court_id: 'C01', tanggal: hari0, jam_mulai: '19:00', durasi_jam: 2, total_biaya: 300000, status: 'Dikonfirmasi' },
      { booking_id: 'B03', user_id: 'U04', court_id: 'C03', tanggal: hari1, jam_mulai: '20:00', durasi_jam: 1, total_biaya: 200000, status: 'Menunggu Konfirmasi' },
    ],
    sessions: new Map(), // token -> { user_id, expires_at }
  };
}

/** ID berikutnya, misalnya U05 setelah U04. */
function nextId(list, key, prefix) {
  const max = list.reduce((acc, item) => {
    const n = Number(String(item[key]).slice(prefix.length));
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);
  return `${prefix}${String(max + 1).padStart(2, '0')}`;
}

module.exports = { createDb, nextId, DEMO_PASSWORD };
