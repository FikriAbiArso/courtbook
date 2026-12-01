import {
  api, session, requireLogin, ApiError, el, rupiah, formatTanggal, jamRentang, initials, slug,
  showFieldErrors, setAlert,
} from './api.js';

const $ = (id) => document.getElementById(id);
const modalRoot = $('modal-root');

let me = null;
let isAdmin = false;
const state = {
  booking: { page: 1, q: '', tanggal: '', status: '' },
  court: { page: 1 },
};

/* ====================== util UI ====================== */

function toast(message, type = 'ok') {
  const t = el('div', { class: `toast ${type === 'error' ? 'error' : ''}`, role: 'status' }, message);
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

function badge(text) {
  return el('span', { class: `badge badge-${slug(text)}` }, text);
}

function openModal(content) {
  const overlay = el('div', { class: 'overlay' }, el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, content));
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  modalRoot.append(overlay);
  const first = overlay.querySelector('input:not([readonly]), select, button');
  if (first) first.focus();
  return close;
}

function confirmDialog(title, message, okLabel = 'Ya, hapus') {
  return new Promise((resolve) => {
    let close;
    const done = (v) => { close(); resolve(v); };
    close = openModal([
      el('h2', {}, title),
      el('p', { class: 'lead' }, message),
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn', type: 'button', onclick: () => done(false) }, 'Batal'),
        el('button', { class: 'btn btn-primary', type: 'button', onclick: () => done(true) }, okLabel)),
    ]);
  });
}

function field(label, control, { required = false } = {}) {
  const id = control.id;
  return el('div', { class: 'field' },
    el('label', { for: id }, label, required ? el('span', { class: 'req' }, ' *') : null),
    control,
    el('span', { class: 'error-text' }));
}

function pager(container, meta, onPage) {
  container.replaceChildren();
  const btn = (label, page, { current = false, disabled = false, aria } = {}) =>
    el('button', { type: 'button', disabled, 'aria-label': aria, 'aria-current': current ? 'page' : false, onclick: () => onPage(page) }, label);
  container.append(btn('<', meta.page - 1, { disabled: meta.page <= 1, aria: 'Halaman sebelumnya' }));
  for (let p = 1; p <= meta.total_pages; p += 1) container.append(btn(String(p), p, { current: p === meta.page }));
  container.append(btn('>', meta.page + 1, { disabled: meta.page >= meta.total_pages, aria: 'Halaman berikutnya' }));
}

/* ---------- menu aksi "..." ---------- */
let openMenu = null;
function closeMenu() {
  if (openMenu) { openMenu.remove(); openMenu = null; }
}
document.addEventListener('click', (e) => { if (!e.target.closest('.menu') && !e.target.closest('[data-menu-btn]')) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

function actionCell(items, label) {
  const td = el('td', { class: 'actions' });
  if (!items.length) { td.append(el('span', { class: 'help-text' }, '–')); return td; }
  const btn = el('button', {
    class: 'btn btn-icon', type: 'button', 'data-menu-btn': true, 'aria-haspopup': 'menu', 'aria-label': label,
    onclick: (e) => {
      e.stopPropagation();
      const wasMine = openMenu && openMenu.parentElement === td;
      closeMenu();
      if (wasMine) return;
      openMenu = el('div', { class: 'menu', role: 'menu' }, items.map((it) =>
        el('button', { type: 'button', role: 'menuitem', class: it.danger ? 'danger' : '', onclick: () => { closeMenu(); it.run(); } }, it.label)));
      td.append(openMenu);
    },
  }, '...');
  td.append(btn);
  return td;
}

/* ====================== ringkasan ====================== */

async function loadSummary() {
  const { data } = await api('GET', '/dashboard/summary');
  $('s-total').textContent = data.lapangan.total;
  $('s-total-sub').textContent = `${data.lapangan.aktif} Aktif • ${data.lapangan.maintenance} Maintenance`;

  $('s-hari-label').textContent = `Reservasi Hari Ini (${formatTanggal(data.tanggal_hari_ini).slice(0, -5)})`;
  $('s-hari').textContent = data.reservasi_hari_ini.total;
  $('s-hari-sub').textContent = `${data.reservasi_hari_ini.berlangsung} Berlangsung • ${data.reservasi_hari_ini.mulai_kurang_1_jam} mulai < 1 jam`;

  $('s-wait').textContent = data.menunggu_konfirmasi.total;
  $('s-wait-sub').textContent = data.menunggu_konfirmasi.tanggal_terdekat
    ? `${data.menunggu_konfirmasi.total} reservasi, terdekat ${formatTanggal(data.menunggu_konfirmasi.tanggal_terdekat)}`
    : 'Tidak ada yang menunggu';
}

function renderMeta() {
  const now = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
  $('meta').textContent = `${now} | Jam Operasional: 07.00 – 22.00 WIB`;
}

/* ====================== reservasi ====================== */

async function changeStatus(b, status, msg) {
  try {
    await api('PUT', `/bookings/${b.booking_id}`, { status });
    toast(msg);
    await refreshAll();
  } catch (err) { toast(err.message, 'error'); }
}

function bookingActions(b) {
  const items = [];
  const active = !['Selesai', 'Dibatalkan'].includes(b.status);
  if (isAdmin) {
    if (b.status === 'Menunggu Konfirmasi') items.push({ label: 'Konfirmasi', run: () => changeStatus(b, 'Dikonfirmasi', 'Reservasi dikonfirmasi.') });
    if (b.status === 'Dikonfirmasi') items.push({ label: 'Mulai bermain', run: () => changeStatus(b, 'Berlangsung', 'Reservasi dimulai.') });
    if (b.status === 'Berlangsung') items.push({ label: 'Tandai selesai', run: () => changeStatus(b, 'Selesai', 'Reservasi selesai.') });
  }
  if (active) items.push({ label: 'Batalkan', danger: true, run: () => changeStatus(b, 'Dibatalkan', 'Reservasi dibatalkan.') });
  if (isAdmin) {
    items.push({
      label: 'Hapus data', danger: true,
      run: async () => {
        if (!(await confirmDialog('Hapus reservasi?', `Data reservasi ${b.booking_id} (${b.nama_pelanggan}) akan dihapus permanen.`))) return;
        try { await api('DELETE', `/bookings/${b.booking_id}`); toast('Reservasi dihapus.'); await refreshAll(); } catch (err) { toast(err.message, 'error'); }
      },
    });
  }
  return items;
}

async function loadBookings() {
  const s = state.booking;
  const qs = new URLSearchParams({ aktif: '1', limit: '5', page: s.page });
  if (s.q) qs.set('q', s.q);
  if (s.tanggal) qs.set('tanggal', s.tanggal);
  if (s.status) qs.set('status', s.status);

  const { data, meta } = await api('GET', `/bookings?${qs}`);
  const tb = $('tb-booking');
  tb.replaceChildren();

  if (!data.length) {
    tb.append(el('tr', {}, el('td', { class: 'empty', colspan: '6' }, 'Belum ada reservasi yang cocok.')));
  }
  for (const b of data) {
    tb.append(el('tr', {},
      el('td', {}, b.nama_pelanggan),
      el('td', {}, b.nama_lapangan),
      el('td', {}, `${formatTanggal(b.tanggal)}, ${jamRentang(b.jam_mulai, b.durasi_jam)}`),
      el('td', { class: 'num' }, rupiah(b.total_biaya)),
      el('td', {}, badge(b.status)),
      actionCell(bookingActions(b), `Aksi untuk reservasi ${b.booking_id}`)));
  }
  const from = meta.total ? (meta.page - 1) * meta.limit + 1 : 0;
  $('info-booking').textContent = `Menampilkan ${from}–${from + data.length - (meta.total ? 1 : 0)} dari ${meta.total} reservasi aktif & mendatang`;
  pager($('pager-booking'), meta, (p) => { state.booking.page = p; loadBookings(); });
}

/* ====================== lapangan ====================== */

function courtActions(c) {
  const items = [];
  if (c.status === 'Aktif') items.push({ label: 'Pesan lapangan ini', run: () => openBookingForm(c.court_id) });
  if (isAdmin) {
    items.push({ label: 'Ubah data', run: () => openCourtForm(c) });
    items.push({
      label: c.status === 'Aktif' ? 'Set Maintenance' : 'Set Aktif',
      run: async () => {
        try { await api('PUT', `/courts/${c.court_id}`, { status: c.status === 'Aktif' ? 'Maintenance' : 'Aktif' }); toast('Status lapangan diperbarui.'); await refreshAll(); } catch (err) { toast(err.message, 'error'); }
      },
    });
    items.push({
      label: 'Hapus lapangan', danger: true,
      run: async () => {
        if (!(await confirmDialog('Hapus lapangan?', `${c.nama_lapangan} akan dihapus permanen.`))) return;
        try { await api('DELETE', `/courts/${c.court_id}`); toast('Lapangan dihapus.'); await refreshAll(); } catch (err) { toast(err.message, 'error'); }
      },
    });
  }
  return items;
}

async function loadCourts() {
  const { data, meta } = await api('GET', `/courts?limit=3&page=${state.court.page}`);
  const tb = $('tb-court');
  tb.replaceChildren();
  for (const c of data) {
    tb.append(el('tr', {},
      el('td', {}, c.nama_lapangan),
      el('td', {}, c.jenis_olahraga),
      el('td', { class: 'num' }, `${rupiah(c.tarif_per_jam)}/jam`),
      el('td', {}, badge(c.status)),
      actionCell(courtActions(c), `Aksi untuk ${c.nama_lapangan}`)));
  }
  const from = meta.total ? (meta.page - 1) * meta.limit + 1 : 0;
  $('info-court').textContent = `Menampilkan ${from}–${from + data.length - (meta.total ? 1 : 0)} dari ${meta.total} lapangan`;
  pager($('pager-court'), meta, (p) => { state.court.page = p; loadCourts(); });
}

/* ====================== form reservasi ====================== */

async function openBookingForm(presetCourtId) {
  const [courts, users] = await Promise.all([
    api('GET', '/courts?status=Aktif&limit=50'),
    isAdmin ? api('GET', '/users?peran=Pelanggan&limit=50') : Promise.resolve(null),
  ]).catch((err) => { toast(err.message, 'error'); return []; });
  if (!courts) return;

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const hours = Array.from({ length: 15 }, (_, i) => `${String(7 + i).padStart(2, '0')}:00`);

  const userCtl = isAdmin
    ? el('select', { class: 'select', id: 'b-user', name: 'user_id' },
      el('option', { value: '' }, 'Pilih pelanggan'),
      users.data.map((u) => el('option', { value: u.user_id }, `${u.nama} (${u.no_hp})`)))
    : el('input', { class: 'input', id: 'b-user', name: 'user_id', value: me.nama, readonly: true });

  const courtCtl = el('select', { class: 'select', id: 'b-court', name: 'court_id' },
    el('option', { value: '' }, 'Pilih lapangan'),
    courts.data.map((c) => el('option', { value: c.court_id, 'data-tarif': c.tarif_per_jam, selected: c.court_id === presetCourtId },
      `${c.nama_lapangan} – ${rupiah(c.tarif_per_jam)}/jam`)));
  const dateCtl = el('input', { class: 'input', type: 'date', id: 'b-tanggal', name: 'tanggal', min: today, value: today });
  const timeCtl = el('select', { class: 'select', id: 'b-jam', name: 'jam_mulai' }, hours.slice(0, 15).map((h) => el('option', { value: h }, h)));
  timeCtl.value = '19:00';
  const durCtl = el('select', { class: 'select', id: 'b-durasi', name: 'durasi_jam' }, [1, 2, 3, 4].map((d) => el('option', { value: d }, `${d} jam`)));

  const totalEl = el('strong', {}, 'Rp 0');
  const calc = () => {
    const opt = courtCtl.selectedOptions[0];
    const tarif = Number(opt && opt.dataset.tarif) || 0;
    totalEl.textContent = rupiah(tarif * Number(durCtl.value));
  };
  courtCtl.addEventListener('change', calc);
  durCtl.addEventListener('change', calc);
  calc();

  const alertBox = el('div', { hidden: true, role: 'alert' });
  const submit = el('button', { class: 'btn btn-primary', type: 'submit' }, 'Simpan Reservasi');
  let close;
  const form = el('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    setAlert(alertBox, '');
    const body = {
      court_id: courtCtl.value, tanggal: dateCtl.value, jam_mulai: timeCtl.value, durasi_jam: Number(durCtl.value),
      ...(isAdmin ? { user_id: userCtl.value } : {}),
    };
    const errors = {};
    if (isAdmin && !body.user_id) errors.user_id = 'Pelanggan wajib dipilih.';
    if (!body.court_id) errors.court_id = 'Lapangan wajib dipilih.';
    if (showFieldErrors(form, errors)) return;

    submit.disabled = true;
    try {
      await api('POST', '/bookings', body);
      close();
      toast('Reservasi berhasil disimpan.');
      await refreshAll();
    } catch (err) {
      const shown = err instanceof ApiError && showFieldErrors(form, err.details);
      if (!shown || err.status === 409) setAlert(alertBox, err.message);
      submit.disabled = false;
    }
  } },
  field('Pelanggan', userCtl, { required: true }),
  field('Lapangan', courtCtl, { required: true }),
  el('div', { class: 'row-2' }, field('Tanggal Main', dateCtl, { required: true }), field('Jam Mulai', timeCtl, { required: true })),
  field('Durasi', durCtl, { required: true }),
  el('div', { class: 'total-box' }, el('span', {}, 'Estimasi Total Biaya'), totalEl),
  alertBox,
  el('div', { class: 'modal-actions' },
    el('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Batal'), submit));

  close = openModal([
    el('h2', {}, 'Buat Reservasi'),
    el('p', { class: 'lead' }, 'Sistem otomatis mengecek bentrok jadwal sebelum menyimpan.'),
    form,
  ]);
}

/* ====================== form lapangan (admin) ====================== */

function openCourtForm(court = null) {
  const nama = el('input', { class: 'input', id: 'c-nama', name: 'nama_lapangan', value: court ? court.nama_lapangan : '', placeholder: 'Contoh: Padel C' });
  const jenis = el('input', { class: 'input', id: 'c-jenis', name: 'jenis_olahraga', value: court ? court.jenis_olahraga : '', list: 'jenis-list', placeholder: 'Padel, Badminton, Futsal...' });
  const tarif = el('input', { class: 'input', id: 'c-tarif', name: 'tarif_per_jam', type: 'number', min: '10000', step: '5000', value: court ? court.tarif_per_jam : '', placeholder: '150000' });
  const status = el('select', { class: 'select', id: 'c-status', name: 'status' },
    ['Aktif', 'Maintenance'].map((s) => el('option', { value: s, selected: court && court.status === s }, s)));
  const alertBox = el('div', { hidden: true, role: 'alert' });
  const submit = el('button', { class: 'btn btn-primary', type: 'submit' }, court ? 'Simpan Perubahan' : 'Tambah Lapangan');
  let close;

  const form = el('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    setAlert(alertBox, '');
    showFieldErrors(form, {});
    const body = { nama_lapangan: nama.value.trim(), jenis_olahraga: jenis.value.trim(), tarif_per_jam: Number(tarif.value), status: status.value };
    submit.disabled = true;
    try {
      if (court) await api('PUT', `/courts/${court.court_id}`, body);
      else await api('POST', '/courts', body);
      close();
      toast(court ? 'Lapangan diperbarui.' : 'Lapangan ditambahkan.');
      await refreshAll();
    } catch (err) {
      const shown = err instanceof ApiError && showFieldErrors(form, err.details);
      if (!shown) setAlert(alertBox, err.message);
      submit.disabled = false;
    }
  } },
  field('Nama Lapangan', nama, { required: true }),
  el('div', { class: 'row-2' }, field('Jenis Olahraga', jenis, { required: true }), field('Tarif per Jam (Rp)', tarif, { required: true })),
  el('datalist', { id: 'jenis-list' }, ['Padel', 'Badminton', 'Futsal', 'Basket', 'Tenis'].map((j) => el('option', { value: j }))),
  field('Status', status, { required: true }),
  alertBox,
  el('div', { class: 'modal-actions' }, el('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Batal'), submit));

  close = openModal([el('h2', {}, court ? 'Ubah Lapangan' : 'Tambah Lapangan'), el('p', { class: 'lead' }, 'Data lapangan dipakai untuk katalog dan perhitungan tarif.'), form]);
}

/* ====================== init ====================== */

async function refreshAll() {
  await Promise.all([loadSummary(), loadBookings(), loadCourts()]);
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

async function init() {
  me = await requireLogin();
  if (!me) return;
  isAdmin = me.peran === 'Admin GOR';

  $('user-name').textContent = me.nama;
  $('user-role').textContent = me.peran;
  $('avatar').textContent = initials(me.nama);
  $('btn-kelola').hidden = !isAdmin;
  $('nav-pelanggan').hidden = !isAdmin;
  renderMeta();

  $('btn-booking').addEventListener('click', () => openBookingForm());
  $('btn-kelola').addEventListener('click', () => openCourtForm());
  $('logout').addEventListener('click', async () => {
    try { await api('POST', '/auth/logout'); } catch { /* tetap keluar */ }
    session.clear();
    location.replace('login.html');
  });

  const reload = () => { state.booking.page = 1; loadBookings().catch((e) => toast(e.message, 'error')); };
  $('f-q').addEventListener('input', debounce((e) => { state.booking.q = e.target.value.trim(); reload(); }, 300));
  $('f-tanggal').addEventListener('change', (e) => { state.booking.tanggal = e.target.value; reload(); });
  $('f-status').addEventListener('change', (e) => { state.booking.status = e.target.value; reload(); });

  try {
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

init();
