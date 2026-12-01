import { api, session, setAlert, showFieldErrors, ApiError } from './api.js';

const form = document.getElementById('form');
const notice = document.getElementById('notice');
const submit = document.getElementById('submit');
const kodeField = document.getElementById('kode-field');

if (session.read()) location.replace('dashboard.html');

// kolom kode hanya muncul kalau mendaftar sebagai Admin GOR
form.peran.addEventListener('change', () => {
  kodeField.hidden = form.peran.value !== 'Admin GOR';
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(v) {
  const e = {};
  if (v.nama.length < 3) e.nama = 'Nama lengkap minimal 3 karakter.';
  if (!/^(\+62|62|0)8[\d\s-]{8,14}$/.test(v.no_hp)) e.no_hp = 'Nomor HP tidak valid (contoh: 081234567890).';
  if (!EMAIL_RE.test(v.email)) e.email = 'Alamat email tidak valid.';
  if (v.password.length < 8) e.password = 'Kata sandi minimal 8 karakter.';
  if (v.konfirmasi_password !== v.password) e.konfirmasi_password = 'Konfirmasi kata sandi tidak sama.';
  if (v.peran === 'Admin GOR' && !v.kode_admin) e.kode_admin = 'Kode Admin GOR wajib diisi.';
  if (!form.setuju.checked) e.setuju = 'Anda harus menyetujui syarat dan ketentuan.';
  return e;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  setAlert(notice, '');

  const values = {
    nama: form.nama.value.trim(),
    no_hp: form.no_hp.value.trim(),
    email: form.email.value.trim(),
    peran: form.peran.value,
    password: form.password.value,
    konfirmasi_password: form.konfirmasi_password.value,
    kode_admin: form.kode_admin.value.trim(),
  };

  if (showFieldErrors(form, validate(values))) return;

  submit.disabled = true;
  submit.textContent = 'Memproses...';
  try {
    await api('POST', '/auth/register', values);
    location.replace('login.html?registered=1');
  } catch (err) {
    const shown = err instanceof ApiError && showFieldErrors(form, err.details);
    if (!shown) setAlert(notice, err.message);
    submit.disabled = false;
    submit.textContent = 'Daftar Akun';
  }
});
