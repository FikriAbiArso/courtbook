// Helper bersama: komunikasi HTTP ke back-end, sesi login, format tampilan, dan pembuat elemen DOM.

const BASE = (window.COURTBOOK_API_BASE || '').replace(/\/$/, '');
const KEY = 'courtbook.session';

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || {};
  }
}

/* ---------- sesi login ---------- */
export const session = {
  read() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || 'null');
    } catch {
      return null;
    }
  },
  save(data, remember) {
    this.clear();
    (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(data));
  },
  clear() {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  },
};

/* ---------- request HTTP ---------- */
export async function api(method, path, body) {
  const s = session.read();
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(s ? { Authorization: `Bearer ${s.token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Periksa koneksi atau alamat back-end.');
  }

  let json = null;
  try {
    json = await res.json();
  } catch { /* respons bukan JSON */ }

  if (!res.ok) {
    const err = json && json.error ? json.error : {};
    throw new ApiError(res.status, err.message || `Permintaan gagal (${res.status}).`, err.details);
  }
  return json;
}

/** Halaman yang butuh login: kalau sesi tidak ada/kedaluwarsa, kembali ke login. */
export async function requireLogin() {
  if (!session.read()) {
    location.replace('login.html');
    return null;
  }
  try {
    const { data } = await api('GET', '/auth/me');
    return data;
  } catch (err) {
    if (err.status === 401) {
      session.clear();
      location.replace('login.html');
      return null;
    }
    throw err;
  }
}

/* ---------- format ---------- */
export const rupiah = (n) => `Rp ${Number(n).toLocaleString('id-ID')}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export function formatTanggal(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function jamRentang(jamMulai, durasi) {
  const [h, m] = jamMulai.split(':').map(Number);
  const end = h * 60 + m + durasi * 60;
  const hh = String(Math.floor(end / 60)).padStart(2, '0');
  const mm = String(end % 60).padStart(2, '0');
  return `${jamMulai}–${hh}:${mm}`;
}

export function initials(nama) {
  return nama.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

export const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');

/* ---------- DOM aman (selalu textContent, tidak pernah innerHTML) ---------- */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

/** Tampilkan pesan error per-field dari respons 422/409. */
export function showFieldErrors(form, details = {}) {
  form.querySelectorAll('.field').forEach((f) => {
    f.classList.remove('has-error');
    const t = f.querySelector('.error-text');
    if (t) t.textContent = '';
  });
  let first = null;
  for (const [name, msg] of Object.entries(details)) {
    const input = form.elements[name];
    const field = input && input.closest('.field');
    if (!field) continue;
    field.classList.add('has-error');
    const t = field.querySelector('.error-text');
    if (t) t.textContent = msg;
    first = first || input;
  }
  if (first) first.focus();
  return Boolean(first);
}

export function setAlert(node, message, type = 'error') {
  node.className = `alert alert-${type}`;
  node.textContent = message;
  node.hidden = !message;
}
