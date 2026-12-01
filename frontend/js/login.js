import { api, session, setAlert, showFieldErrors, ApiError } from './api.js';

const form = document.getElementById('form');
const notice = document.getElementById('notice');
const submit = document.getElementById('submit');
const pass = document.getElementById('password');

// sudah login -> langsung ke dashboard
if (session.read()) location.replace('dashboard.html');

// pesan setelah berhasil mendaftar
if (new URLSearchParams(location.search).get('registered') === '1') {
  setAlert(notice, 'Akun berhasil dibuat. Silakan masuk.', 'ok');
}

document.getElementById('toggle').addEventListener('click', (e) => {
  const show = pass.type === 'password';
  pass.type = show ? 'text' : 'password';
  e.target.textContent = show ? 'Sembunyikan' : 'Tampilkan';
});

document.getElementById('lupa').addEventListener('click', () => {
  setAlert(notice, 'Fitur lupa kata sandi belum tersedia. Hubungi Admin GOR untuk reset.', 'info');
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  setAlert(notice, '');

  const identifier = form.identifier.value.trim();
  const password = form.password.value;

  // validasi ringan di sisi client; validasi sebenarnya tetap di server
  const errors = {};
  if (!identifier) errors.identifier = 'Email atau nomor HP wajib diisi.';
  if (!password) errors.password = 'Kata sandi wajib diisi.';
  if (showFieldErrors(form, errors)) return;

  submit.disabled = true;
  submit.textContent = 'Memproses...';
  try {
    const { data } = await api('POST', '/auth/login', { identifier, password });
    session.save({ token: data.token, expires_at: data.expires_at, user: data.user }, form.remember.checked);
    location.replace('dashboard.html');
  } catch (err) {
    if (err instanceof ApiError && err.status === 422) showFieldErrors(form, err.details);
    else setAlert(notice, err.message);
    submit.disabled = false;
    submit.textContent = 'Masuk';
  }
});
