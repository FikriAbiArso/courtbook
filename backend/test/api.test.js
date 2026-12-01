'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { createApp } = require('../src/app');
const { createDb, DEMO_PASSWORD } = require('../src/store');
const { dateWIB } = require('../src/utils/time');

let server;
let base;

before(async () => {
  const app = createApp({ db: createDb() });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

async function call(method, url, { token, body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

async function login(identifier) {
  const r = await call('POST', '/api/auth/login', { body: { identifier, password: DEMO_PASSWORD } });
  assert.equal(r.status, 200);
  return r.body.data.token;
}

test('health check', async () => {
  const r = await call('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, 'ok');
});

test('login berhasil (email dan nomor HP) dan gagal dengan sandi salah', async () => {
  assert.ok(await login('budi@courtbook.id'));
  assert.ok(await login('0812 9876 5432'));
  const bad = await call('POST', '/api/auth/login', { body: { identifier: 'budi@courtbook.id', password: 'salah-banget' } });
  assert.equal(bad.status, 401);
});

test('respons user tidak pernah membawa hash kata sandi', async () => {
  const token = await login('budi@courtbook.id');
  const me = await call('GET', '/api/auth/me', { token });
  assert.equal(me.body.data.password_hash, undefined);
  const users = await call('GET', '/api/users', { token });
  assert.ok(users.body.data.every((u) => u.password_hash === undefined));
});

test('register: validasi, duplikat, dan sukses', async () => {
  const payload = {
    nama: 'Sari Wulandari', no_hp: '+62 812-5550-9999', email: 'sari@example.com', peran: 'Pelanggan',
    password: 'rahasia123', konfirmasi_password: 'rahasia123',
  };
  const ok = await call('POST', '/api/auth/register', { body: payload });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.data.no_hp, '081255509999');

  const dup = await call('POST', '/api/auth/register', { body: payload });
  assert.equal(dup.status, 409);

  const beda = await call('POST', '/api/auth/register', { body: { ...payload, email: 'x@example.com', no_hp: '081255508888', konfirmasi_password: 'beda' } });
  assert.equal(beda.status, 422);
  assert.ok(beda.body.error.details.konfirmasi_password);

  const admin = await call('POST', '/api/auth/register', { body: { ...payload, email: 'y@example.com', no_hp: '081255507777', peran: 'Admin GOR' } });
  assert.equal(admin.status, 422);
  assert.ok(admin.body.error.details.kode_admin);
});

test('endpoint terproteksi menolak tanpa token dan pelanggan non-admin', async () => {
  assert.equal((await call('GET', '/api/bookings')).status, 401);
  const token = await login('dimas@example.com');
  assert.equal((await call('GET', '/api/users', { token })).status, 403);
  assert.equal((await call('POST', '/api/courts', { token, body: {} })).status, 403);
});

test('reservasi: hitung total, tolak bentrok, tolak jam di luar operasional', async () => {
  const token = await login('budi@courtbook.id');
  const besok = dateWIB(2);
  const base = { user_id: 'U01', court_id: 'C04', tanggal: besok, jam_mulai: '10:00', durasi_jam: 2 };

  const ok = await call('POST', '/api/bookings', { token, body: base });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.data.total_biaya, 300000); // 150.000 x 2 jam

  // beririsan (11:00-12:00 jatuh di dalam 10:00-12:00)
  const clash = await call('POST', '/api/bookings', { token, body: { ...base, jam_mulai: '11:00', durasi_jam: 1 } });
  assert.equal(clash.status, 409);

  // bersebelahan (12:00 tepat setelah selesai) boleh
  const adjacent = await call('POST', '/api/bookings', { token, body: { ...base, jam_mulai: '12:00', durasi_jam: 1 } });
  assert.equal(adjacent.status, 201);

  const late = await call('POST', '/api/bookings', { token, body: { ...base, court_id: 'C05', jam_mulai: '21:00', durasi_jam: 2 } });
  assert.equal(late.status, 422);

  const maintenance = await call('POST', '/api/bookings', { token, body: { ...base, court_id: 'C06' } });
  assert.equal(maintenance.status, 409);

  const lampau = await call('POST', '/api/bookings', { token, body: { ...base, tanggal: dateWIB(-1) } });
  assert.equal(lampau.status, 422);
});

test('booking yang dibatalkan membebaskan slot; update jadwal dicek ulang', async () => {
  const token = await login('budi@courtbook.id');
  const tgl = dateWIB(3);
  const a = await call('POST', '/api/bookings', { token, body: { user_id: 'U01', court_id: 'C01', tanggal: tgl, jam_mulai: '08:00', durasi_jam: 1 } });
  assert.equal(a.status, 201);

  await call('PUT', `/api/bookings/${a.body.data.booking_id}`, { token, body: { status: 'Dibatalkan' } });
  const b = await call('POST', '/api/bookings', { token, body: { user_id: 'U03', court_id: 'C01', tanggal: tgl, jam_mulai: '08:00', durasi_jam: 1 } });
  assert.equal(b.status, 201);

  // geser b ke 09:00 dan ubah durasi -> total dihitung ulang
  const moved = await call('PUT', `/api/bookings/${b.body.data.booking_id}`, { token, body: { jam_mulai: '09:00', durasi_jam: 3 } });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.data.total_biaya, 450000);
});

test('pelanggan hanya melihat dan membatalkan reservasinya sendiri', async () => {
  const token = await login('dimas@example.com');
  const list = await call('GET', '/api/bookings', { token });
  assert.ok(list.body.data.length >= 1);
  assert.ok(list.body.data.every((b) => b.user_id === 'U01'));

  const orangLain = await call('PUT', '/api/bookings/B01', { token, body: { status: 'Dibatalkan' } });
  assert.equal(orangLain.status, 403);

  const ubahStatusLain = await call('PUT', '/api/bookings/B02', { token, body: { status: 'Selesai' } });
  assert.equal(ubahStatusLain.status, 403);
});

test('CRUD lapangan oleh admin, termasuk blokir hapus saat masih ada reservasi aktif', async () => {
  const token = await login('budi@courtbook.id');
  const created = await call('POST', '/api/courts', { token, body: { nama_lapangan: 'Tenis 1', jenis_olahraga: 'Tenis', tarif_per_jam: 120000, status: 'Aktif' } });
  assert.equal(created.status, 201);
  const id = created.body.data.court_id;

  const upd = await call('PUT', `/api/courts/${id}`, { token, body: { tarif_per_jam: 130000 } });
  assert.equal(upd.body.data.tarif_per_jam, 130000);

  const bad = await call('POST', '/api/courts', { token, body: { nama_lapangan: 'X', jenis_olahraga: 'Tenis', tarif_per_jam: 5, status: 'Aktif' } });
  assert.equal(bad.status, 422);

  assert.equal((await call('DELETE', `/api/courts/${id}`, { token })).status, 200);
  assert.equal((await call('DELETE', '/api/courts/C01', { token })).status, 409); // C01 punya reservasi aktif
  assert.equal((await call('GET', `/api/courts/${id}`)).status, 404);
});

test('CRUD user oleh admin', async () => {
  const token = await login('budi@courtbook.id');
  const made = await call('POST', '/api/users', { token, body: { nama: 'Tamu Uji', no_hp: '081200001111', email: 'tamu@example.com', peran: 'Pelanggan', password: 'password123' } });
  assert.equal(made.status, 201);
  const id = made.body.data.user_id;
  const upd = await call('PUT', `/api/users/${id}`, { token, body: { nama: 'Tamu Uji Dua' } });
  assert.equal(upd.body.data.nama, 'Tamu Uji Dua');
  assert.equal((await call('DELETE', `/api/users/${id}`, { token })).status, 200);
  assert.equal((await call('DELETE', '/api/users/U02', { token })).status, 403); // tidak boleh hapus diri sendiri
});

test('dashboard summary dan JSON rusak ditolak dengan rapi', async () => {
  const token = await login('budi@courtbook.id');
  const s = await call('GET', '/api/dashboard/summary', { token });
  assert.equal(s.status, 200);
  assert.equal(s.body.data.lapangan.aktif, 5);
  assert.equal(s.body.data.lapangan.maintenance, 1);

  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{rusak' });
  assert.equal(res.status, 400);
  assert.equal((await call('GET', '/api/tidak-ada')).status, 404);
});
