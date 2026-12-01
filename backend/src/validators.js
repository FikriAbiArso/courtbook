'use strict';

const { invalid } = require('./utils/errors');
const { toMinutes, isValidDate } = require('./utils/time');

const ROLES = ['Pelanggan', 'Admin GOR'];
const COURT_STATUS = ['Aktif', 'Maintenance'];
const BOOKING_STATUS = ['Menunggu Konfirmasi', 'Dikonfirmasi', 'Berlangsung', 'Selesai', 'Dibatalkan'];

const OPEN_MIN = 7 * 60;   // jam operasional 07:00
const CLOSE_MIN = 22 * 60; // sampai 22:00 WIB
const MAX_DURATION = 4;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const isStr = (v) => typeof v === 'string';

/** Nomor HP Indonesia -> bentuk 08xxxxxxxxxx. Mengembalikan null kalau tidak valid. */
function normalizePhone(raw) {
  if (!isStr(raw)) return null;
  let p = raw.replace(/[\s-]/g, '');
  if (p.startsWith('+62')) p = `0${p.slice(3)}`;
  else if (p.startsWith('62')) p = `0${p.slice(2)}`;
  return /^08\d{8,11}$/.test(p) ? p : null;
}

function finish(errors) {
  if (Object.keys(errors).length) throw invalid(errors);
}

/**
 * Validasi data user. partial=true dipakai untuk update (field boleh tidak dikirim).
 * Mengembalikan object bersih yang sudah dinormalisasi.
 */
function validateUser(body, { partial = false, requirePassword = true } = {}) {
  const b = body || {};
  const errors = {};
  const out = {};

  if (!partial || b.nama !== undefined) {
    const nama = isStr(b.nama) ? b.nama.trim() : '';
    if (nama.length < 3 || nama.length > 60) errors.nama = 'Nama lengkap 3-60 karakter.';
    else out.nama = nama;
  }
  if (!partial || b.no_hp !== undefined) {
    const hp = normalizePhone(b.no_hp);
    if (!hp) errors.no_hp = 'Nomor HP tidak valid (contoh: 081234567890).';
    else out.no_hp = hp;
  }
  if (!partial || b.email !== undefined) {
    const email = isStr(b.email) ? b.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(email) || email.length > 80) errors.email = 'Alamat email tidak valid.';
    else out.email = email;
  }
  if (!partial || b.peran !== undefined) {
    if (!ROLES.includes(b.peran)) errors.peran = `Peran harus salah satu dari: ${ROLES.join(', ')}.`;
    else out.peran = b.peran;
  }
  if ((!partial && requirePassword) || b.password !== undefined) {
    if (!isStr(b.password) || b.password.length < 8 || b.password.length > 72) {
      errors.password = 'Kata sandi minimal 8 karakter.';
    } else out.password = b.password;
  }

  finish(errors);
  return out;
}

function validateCourt(body, { partial = false } = {}) {
  const b = body || {};
  const errors = {};
  const out = {};

  if (!partial || b.nama_lapangan !== undefined) {
    const nama = isStr(b.nama_lapangan) ? b.nama_lapangan.trim() : '';
    if (nama.length < 2 || nama.length > 40) errors.nama_lapangan = 'Nama lapangan 2-40 karakter.';
    else out.nama_lapangan = nama;
  }
  if (!partial || b.jenis_olahraga !== undefined) {
    const jenis = isStr(b.jenis_olahraga) ? b.jenis_olahraga.trim() : '';
    if (jenis.length < 3 || jenis.length > 30) errors.jenis_olahraga = 'Jenis olahraga 3-30 karakter.';
    else out.jenis_olahraga = jenis;
  }
  if (!partial || b.tarif_per_jam !== undefined) {
    const t = b.tarif_per_jam;
    if (!Number.isInteger(t) || t < 10000 || t > 5000000) errors.tarif_per_jam = 'Tarif per jam harus bilangan bulat antara 10.000 dan 5.000.000.';
    else out.tarif_per_jam = t;
  }
  if (!partial || b.status !== undefined) {
    if (!COURT_STATUS.includes(b.status)) errors.status = `Status harus salah satu dari: ${COURT_STATUS.join(', ')}.`;
    else out.status = b.status;
  }

  finish(errors);
  return out;
}

/** Validasi field jadwal booking. Hanya mengecek bentuk data, bentrok dicek di service. */
function validateBookingSchedule(b, { partial = false } = {}) {
  const errors = {};
  const out = {};

  if (!partial || b.court_id !== undefined) {
    if (!isStr(b.court_id) || !b.court_id) errors.court_id = 'Lapangan wajib dipilih.';
    else out.court_id = b.court_id;
  }
  if (!partial || b.tanggal !== undefined) {
    if (!isValidDate(b.tanggal)) errors.tanggal = 'Tanggal tidak valid (format YYYY-MM-DD).';
    else out.tanggal = b.tanggal;
  }
  if (!partial || b.jam_mulai !== undefined) {
    const m = toMinutes(b.jam_mulai);
    if (Number.isNaN(m)) errors.jam_mulai = 'Jam mulai tidak valid (format HH:MM).';
    else out.jam_mulai = b.jam_mulai;
  }
  if (!partial || b.durasi_jam !== undefined) {
    const d = b.durasi_jam;
    if (!Number.isInteger(d) || d < 1 || d > MAX_DURATION) errors.durasi_jam = `Durasi 1-${MAX_DURATION} jam.`;
    else out.durasi_jam = d;
  }

  finish(errors);
  return out;
}

module.exports = {
  ROLES, COURT_STATUS, BOOKING_STATUS, OPEN_MIN, CLOSE_MIN, MAX_DURATION,
  normalizePhone, validateUser, validateCourt, validateBookingSchedule,
};
