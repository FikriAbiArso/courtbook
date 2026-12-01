'use strict';

/**
 * Logika bisnis reservasi (fitur Tugas 9 yang melibatkan 3 entitas):
 *  - hitung total biaya = tarif lapangan (Courts) x durasi (Bookings)
 *  - deteksi bentrok jadwal pada lapangan, tanggal, dan jam yang sama
 */

const { toMinutes, toHHMM, formatTanggal } = require('../utils/time');
const { OPEN_MIN, CLOSE_MIN } = require('../validators');
const { conflict, invalid, notFound } = require('../utils/errors');

const INACTIVE = ['Dibatalkan', 'Selesai'];

function computeTotal(court, durasiJam) {
  return court.tarif_per_jam * durasiJam;
}

/** Cari booking lain yang jamnya beririsan di lapangan dan tanggal yang sama. */
function findConflict(db, { court_id, tanggal, jam_mulai, durasi_jam }, ignoreBookingId = null) {
  const start = toMinutes(jam_mulai);
  const end = start + durasi_jam * 60;
  return db.bookings.find((b) => {
    if (b.booking_id === ignoreBookingId) return false;
    if (b.court_id !== court_id || b.tanggal !== tanggal) return false;
    if (b.status === 'Dibatalkan') return false;
    const bStart = toMinutes(b.jam_mulai);
    const bEnd = bStart + b.durasi_jam * 60;
    return start < bEnd && bStart < end; // dua rentang beririsan
  }) || null;
}

/**
 * Pastikan jadwal bisa dipakai: lapangan ada & aktif, masih dalam jam operasional,
 * dan tidak bentrok. Mengembalikan { court, total_biaya }.
 */
function assertSlotAvailable(db, schedule, ignoreBookingId = null) {
  const court = db.courts.find((c) => c.court_id === schedule.court_id);
  if (!court) throw notFound('Lapangan tidak ditemukan.');
  if (court.status !== 'Aktif') {
    throw conflict(`${court.nama_lapangan} sedang ${court.status.toLowerCase()} dan belum bisa dipesan.`);
  }

  const start = toMinutes(schedule.jam_mulai);
  const end = start + schedule.durasi_jam * 60;
  if (start < OPEN_MIN || end > CLOSE_MIN) {
    throw invalid({ jam_mulai: `Reservasi harus di dalam jam operasional ${toHHMM(OPEN_MIN)}-${toHHMM(CLOSE_MIN)} WIB.` });
  }

  const clash = findConflict(db, schedule, ignoreBookingId);
  if (clash) {
    const clashEnd = toHHMM(toMinutes(clash.jam_mulai) + clash.durasi_jam * 60);
    throw conflict(
      `Jadwal bentrok: ${court.nama_lapangan} sudah dipesan pukul ${clash.jam_mulai}-${clashEnd} pada ${formatTanggal(clash.tanggal)}.`,
      { booking_id: clash.booking_id },
    );
  }

  return { court, total_biaya: computeTotal(court, schedule.durasi_jam) };
}

/** Gabungkan data booking dengan nama pelanggan dan lapangan untuk ditampilkan. */
function toView(db, booking) {
  const user = db.users.find((u) => u.user_id === booking.user_id);
  const court = db.courts.find((c) => c.court_id === booking.court_id);
  return {
    ...booking,
    nama_pelanggan: user ? user.nama : '(pengguna dihapus)',
    nama_lapangan: court ? court.nama_lapangan : '(lapangan dihapus)',
    jenis_olahraga: court ? court.jenis_olahraga : null,
  };
}

const isActive = (b) => !INACTIVE.includes(b.status);

module.exports = { computeTotal, findConflict, assertSlotAvailable, toView, isActive };
