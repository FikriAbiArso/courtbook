# CourtBook

Sistem reservasi lapangan olahraga (padel, badminton, futsal). Dibuat untuk Tugas 11 mata kuliah Komputasi Awan dan Terdistribusi , lanjutan dari Tugas 9 dan 10.

- **Front-end:** HTML, CSS, JavaScript (tanpa framework)
- **Back-end:** Node.js + Express, REST API berformat JSON
- **Komunikasi:** HTTP (`fetch` dari front-end ke `/api/...`)
- **Data:** disimpan di memori server sebagai JSON/object, tanpa database (ketentuan Tugas 9). Data kembali ke data awal saat server dimulai ulang.

## Menjalankan

Butuh Node.js 18 atau lebih baru.

```bash
cd backend
npm install
npm start
```

Buka http://localhost:3000/login.html

Express juga melayani folder `frontend/`, jadi cukup satu server.

Akun contoh (kata sandi semua: `password123`):

| Email | Peran |
|---|---|
| budi@courtbook.id | Admin GOR |
| dimas@example.com | Pelanggan |

Tes otomatis API: `npm test` (di folder `backend`).

### Pengaturan (opsional)

| Variabel | Default | Fungsi |
|---|---|---|
| `PORT` | `3000` | Port server |
| `ADMIN_CODE` | `COURTBOOK-ADMIN` | Kode yang diminta saat mendaftar sebagai Admin GOR |
| `CORS_ORIGIN` | (kosong) | Isi dengan alamat front-end bila dihosting di domain lain, lalu ubah `frontend/js/config.js` |

## Struktur

```
courtbook/
+-- backend/
|   +-- server.js
|   +-- src/
|   |   +-- app.js            susunan Express dan error handler
|   |   +-- store.js          data JSON in-memory
|   |   +-- validators.js     validasi input
|   |   +-- middleware.js     sesi, hak akses, CORS, pagination
|   |   +-- services/bookings.js   deteksi bentrok + hitung biaya
|   |   +-- routes/           auth, users, courts, bookings, dashboard
|   +-- test/api.test.js
+-- frontend/
    +-- login.html, register.html, dashboard.html
    +-- css/style.css
    +-- js/                   api.js, login.js, register.js, dashboard.js
```

## Endpoint API

Semua respons berupa JSON: `{ "data": ... }` atau `{ "error": { "message", "details" } }`.
Setelah login, kirim token lewat header `Authorization: Bearer <token>`.

| Metode | Endpoint | Fungsi | Akses |
|---|---|---|---|
| POST | `/api/auth/register` | Daftar akun | Publik |
| POST | `/api/auth/login` | Login (email atau nomor HP) | Publik |
| GET | `/api/auth/me` | Profil pengguna | Login |
| POST | `/api/auth/logout` | Keluar | Login |
| GET | `/api/dashboard/summary` | Data kartu ringkasan | Login |
| GET | `/api/bookings` | Daftar reservasi (`q`, `tanggal`, `status`, `aktif=1`, `page`, `limit`) | Login |
| POST | `/api/bookings` | Buat reservasi (cek bentrok + hitung total) | Login |
| GET / PUT | `/api/bookings/:id` | Detail / ubah jadwal atau status | Login (pelanggan: milik sendiri, hanya batalkan) |
| DELETE | `/api/bookings/:id` | Hapus reservasi | Admin GOR |
| GET | `/api/courts`, `/api/courts/:id` | Daftar dan detail lapangan | Publik |
| POST / PUT / DELETE | `/api/courts`, `/api/courts/:id` | Tambah, ubah, hapus lapangan | Admin GOR |
| GET / POST / PUT / DELETE | `/api/users`, `/api/users/:id` | CRUD pengguna | Admin GOR |

Aturan reservasi: jam operasional 07:00-22:00 WIB, durasi 1-4 jam, lapangan berstatus Maintenance tidak bisa dipesan, dan jadwal yang beririsan di lapangan dan tanggal yang sama ditolak dengan status 409. Total biaya = tarif per jam x durasi.


## Status fitur

- [x] Register, Login, Logout
- [x] Dashboard (ringkasan, tabel reservasi, tabel lapangan)
- [x] CRUD Users, Courts, Bookings (API)
- [x] Buat reservasi dengan deteksi bentrok dan hitung tarif
- [x] Kelola lapangan dan proses reservasi dari Dashboard
- [ ] Halaman terpisah untuk Pelanggan, Lapangan, dan Reservasi (API sudah ada)
