let authMode = 'login';
let currentUser = null;
const TOKEN_KEY = 'warungotp_token';

// === GANTI INI SAMA URL BACKEND RAILWAY LU ===
// Contoh: https://warung-otp-xxx.up.railway.app
// Kalo frontend & backend jadi 1 di Railway, kosongin aja jadi ''
const API_BASE = "";

function apiUrl(path) {
  return API_BASE ? API_BASE + path : path;
}

function showAuth(mode) {
  authMode = mode;
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('dashboard').classList.add('hidden');
  document.getElementById('auth').classList.remove('hidden');
  document.getElementById('authTitle').textContent = mode === 'login' ? 'Login akun' : 'Buat akun baru';
  document.getElementById('authSub').textContent = mode === 'login' ? 'Masuk untuk lanjut ke dashboard.' : 'Daftar akun untuk mulai menggunakan platform.';
  document.getElementById('authSubmit').innerHTML = (mode === 'login' ? 'Masuk' : 'Daftar akun') + ' <span>↗</span>';
  document.getElementById('authExtra').classList.toggle('hidden', mode === 'login');
  document.getElementById('registerFields').classList.toggle('hidden', mode === 'login');
  document.getElementById('loginUserLabel').classList.toggle('hidden', mode === 'register');
  document.getElementById('authUser').classList.toggle('hidden', mode === 'register');
  document.getElementById('authUser').required = mode === 'login';
  ['authName', 'authUsername', 'authEmail', 'authConfirm'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.required = mode === 'register';
  });
  document.getElementById('authPass').minLength = 8;
  document.getElementById('authSwitch').innerHTML = mode === 'login' ? 'Belum punya akun? <a onclick="showAuth(\'register\')">Daftar sekarang</a>' : 'Sudah punya akun? <a onclick="showAuth(\'login\')">Login</a>';
}

function backLanding() {
  if (typeof stopTimers === 'function') stopTimers();
  localStorage.removeItem(TOKEN_KEY);
  currentUser = null;
  document.getElementById('auth').classList.add('hidden');
  document.getElementById('dashboard').classList.add('hidden');
  document.getElementById('landing').classList.remove('hidden');
}

async function submitAuth(e) {
  e.preventDefault();
  const submit = document.getElementById('authSubmit');
  submit.disabled = true;
  try {
    let payload;
    if (authMode === 'register') {
      const password = document.getElementById('authPass').value;
      if (password !== document.getElementById('authConfirm').value) { toast('Password dan konfirmasi tidak sama.'); return; }
      payload = { name: document.getElementById('authName').value, username: document.getElementById('authUsername').value, email: document.getElementById('authEmail').value, password };
    } else {
      payload = { usernameOrEmail: document.getElementById('authUser').value, password: document.getElementById('authPass').value };
    }
    // === FIX: pake API_BASE ===
    const res = await fetch(apiUrl(`/api/${authMode}`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({ message: 'Respons server tidak valid.' }));
    if (!res.ok) throw new Error(data.message || 'Permintaan gagal.');
    localStorage.setItem(TOKEN_KEY, data.token);
    currentUser = data.user;
    showDashboard(data.user);
    toast(authMode === 'register' ? 'Pendaftaran berhasil!' : 'Login berhasil!');
  } catch (err) {
    toast(err.message || 'Server tidak dapat dihubungi.');
  } finally { submit.disabled = false; }
}

function showDashboard(user) {
  currentUser = user;
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('auth').classList.add('hidden');
  document.getElementById('dashboard').classList.remove('hidden');
  const username = user.username || 'Member';
  document.getElementById('headerUsername').textContent = username;
  document.getElementById('profileName').textContent = user.name || username;
  document.getElementById('profileUsername').value = username;
  document.getElementById('profileEmail').value = user.email || '-';
  document.getElementById('profileAccountId').value = user.id || '-';
  document.getElementById('profileCreatedAt').value = user.createdAt ? new Date(user.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-';
  goPage('overview');
}

async function restoreSession() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try {
    // === FIX: pake API_BASE ===
    const res = await fetch(apiUrl('/api/me'), { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error('expired');
    const data = await res.json();
    showDashboard(data.user);
  } catch { localStorage.removeItem(TOKEN_KEY); }
}

function goPage(page) {
  document.querySelectorAll('.dash-view').forEach(v => v.classList.add('hidden'));
  const el = document.getElementById('view-' + page);
  if (el) el.classList.remove('hidden');
  document.querySelectorAll('.side-item[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  const labels = { overview: 'Dashboard', order: 'Order Nokos', active: 'Pesanan Aktif', history: 'Riwayat Pesanan', deposit: 'Deposit Saldo', deposits: 'Riwayat Deposit', profile: 'Profil Saya' };
  document.getElementById('crumb').textContent = labels[page] || page;
  document.getElementById('sidebar').classList.remove('open');
  onPageEnter(page);
}
function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open') }
function toggleMenu() { toast('Gunakan tombol Login atau Daftar untuk masuk.'); }
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => t.classList.remove('show'), 2700)
}


// ================= ORDER & DEPOSIT =================
const rupiah = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => { try { return new Date(d).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '-'; } };
const FINAL = ['received', 'cancelled', 'expired'];
const STATUS_LABEL = { waiting: 'Menunggu OTP', waitingcode: 'Menunggu kode', received: 'OTP masuk', cancelled: 'Dibatalkan', expired: 'Kedaluwarsa', pending: 'Menunggu bayar', success: 'Berhasil', failed: 'Gagal' };
const statusLabel = s => STATUS_LABEL[String(s || '').toLowerCase()] || s;
const emptyBox = (icon, title, text) => `<div class="empty-state"><div class="empty-icon">${icon}</div><b>${title}</b><p>${text}</p></div>`;

async function api(path, opts = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(apiUrl(path), { method: opts.method || 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (res.status === 401) { backLanding(); throw new Error('Sesi habis, silakan login lagi.'); }
  const data = await res.json().catch(() => ({ message: 'Respons server tidak valid.' }));
  if (!res.ok || data.success === false) { const e = new Error(data.message || 'Permintaan gagal.'); e.data = data; throw e; }
  return data;
}

function copyText(t) {
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('Disalin: ' + t), () => toast('Gagal menyalin.'));
  else toast('Salin manual: ' + t);
}

function setBalance(b) {
  document.getElementById('balanceAmount').textContent = rupiah(b);
  document.querySelectorAll('.balText').forEach(e => { e.textContent = rupiah(b); });
}
async function refreshBalance() { try { setBalance((await api('/api/balance')).balance); } catch (e) { } }

let activeTimer = null, cdTimer = null, depTimer = null, lastLive = {};
function stopTimers() {
  [activeTimer, cdTimer, depTimer].forEach(t => t && clearInterval(t));
  activeTimer = cdTimer = depTimer = null;
}
function onPageEnter(page) {
  stopTimers();
  if (page === 'overview') loadHome();
  else if (page === 'order') { refreshBalance(); loadServices(); }
  else if (page === 'active') startActive();
  else if (page === 'history') loadHistory();
  else if (page === 'deposit') { refreshBalance(); if (curDep && curDep.status === 'pending') { showDepositQr(); } else closeDepositQr(); }
  else if (page === 'deposits') loadDeposits();
}

// ---------- Order ----------
let allServices = [], offers = [], selService = null;
async function loadServices() {
  if (allServices.length) { filterServices(); return; }
  const sel = document.getElementById('svcSelect');
  sel.innerHTML = '<option disabled>Memuat layanan…</option>';
  try { allServices = (await api('/api/otp/services')).data || []; filterServices(); }
  catch (e) { sel.innerHTML = '<option disabled>Gagal memuat layanan</option>'; toast(e.message); }
}
function filterServices() {
  const q = document.getElementById('svcSearch').value.trim().toLowerCase();
  const list = allServices.filter(s => !q || String(s.name || '').toLowerCase().includes(q) || String(s.code || '').toLowerCase().includes(q)).slice(0, 200);
  document.getElementById('svcSelect').innerHTML = list.map(s => `<option value="${esc(s.code)}" data-name="${esc(s.name)}">${esc(s.name)}</option>`).join('') || '<option disabled>Layanan tidak ditemukan</option>';
}
async function onServiceChange() {
  const opt = document.getElementById('svcSelect').selectedOptions[0];
  if (!opt || !opt.value) return;
  selService = { id: opt.value, name: opt.dataset.name };
  const off = document.getElementById('offerSelect');
  off.disabled = true; off.innerHTML = '<option>Memuat negara…</option>';
  document.getElementById('opWrap').classList.add('hidden');
  document.getElementById('buyBtn').disabled = true;
  document.getElementById('orderHint').textContent = 'Memuat daftar negara dan harga…';
  try {
    const d = await api('/api/otp/countries?serviceId=' + encodeURIComponent(selService.id));
    offers = [];
    (d.data || []).forEach(c => (c.pricelist || []).forEach(o => { if (o.available && o.stock > 0) offers.push({ ...o, country: c.name }); }));
    offers.sort((a, b) => a.price - b.price);
    off.innerHTML = '<option value="">Pilih negara / server</option>' + offers.map((o, i) => `<option value="${i}">${esc(o.country)} · ${esc(o.label || '')} · ${rupiah(o.price)} · stok ${o.stock}</option>`).join('');
    off.disabled = !offers.length;
    document.getElementById('orderHint').textContent = offers.length ? 'Pilih negara untuk melihat harga.' : 'Stok untuk layanan ini sedang kosong.';
  } catch (e) { off.innerHTML = '<option>Gagal memuat</option>'; document.getElementById('orderHint').textContent = e.message; }
}
async function onOfferChange() {
  const i = document.getElementById('offerSelect').value;
  const btn = document.getElementById('buyBtn'), wrap = document.getElementById('opWrap'), opSel = document.getElementById('opSelect');
  if (i === '') { btn.disabled = true; wrap.classList.add('hidden'); return; }
  const o = offers[Number(i)];
  btn.disabled = false;
  document.getElementById('orderHint').textContent = `Harga ${rupiah(o.price)} akan dipotong dari saldo. Jika OTP tidak masuk, pesanan bisa dibatalkan (minimal 3 menit setelah order) dan saldo dikembalikan.`;
  opSel.innerHTML = '<option value="any">Acak (any)</option>';
  if (o.hasOperators) {
    wrap.classList.remove('hidden');
    try { const d = await api('/api/otp/operators?offerId=' + encodeURIComponent(o.offerId)); opSel.innerHTML = (d.data || ['any']).map(x => `<option value="${esc(x)}">${x === 'any' ? 'Acak (any)' : esc(x)}</option>`).join(''); } catch (e) { }
  } else wrap.classList.add('hidden');
}
async function buyNumber() {
  const i = document.getElementById('offerSelect').value;
  if (!selService || i === '') return;
  const o = offers[Number(i)];
  if (!confirm(`Beli nomor ${selService.name} (${o.country}) seharga ${rupiah(o.price)}?`)) return;
  const btn = document.getElementById('buyBtn');
  btn.disabled = true; btn.textContent = 'Memproses…';
  try {
    const d = await api('/api/order', { method: 'POST', body: { serviceId: selService.id, serviceName: selService.name, offerId: o.offerId, operator: document.getElementById('opSelect').value } });
    setBalance(d.balance);
    toast('Nomor berhasil dibeli. Menunggu OTP…');
    goPage('active');
  } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = 'Beli Nomor'; }
}

function orderRow(o) {
  const live = !FINAL.includes(o.status);
  const st = String(o.status || '').toLowerCase();
  return `<div class="row-item"><div class="row-main"><b>${esc(o.service)} · ${esc(o.country)}</b>
    <div class="row-sub"><span class="mono">${esc(o.phone)}</span><button class="mini" onclick="copyText('${esc(o.phone)}')">Salin</button></div>
    ${o.otpCode ? `<div class="otp-code">${esc(o.otpCode)}<button class="mini" onclick="copyText('${esc(o.otpCode)}')">Salin</button></div>` : ''}
    ${o.otpMsg && !o.otpCode ? `<div class="row-sub">${esc(o.otpMsg)}</div>` : ''}
    <small>${fmtDate(o.createdAt)} · ${rupiah(o.price)}${o.refunded ? ' · saldo dikembalikan' : ''}${live && o.expiredAt ? ` · sisa <span class="cd" data-exp="${esc(o.expiredAt)}"></span>` : ''}</small></div>
    <div class="row-side"><span class="badge ${esc(st)}">${esc(statusLabel(o.status))}</span>${live ? `<button class="btn outline sm" onclick="cancelOrder('${esc(o.id)}')">Batalkan</button>` : ''}</div></div>`;
}
function tickCountdown() {
  document.querySelectorAll('.cd').forEach(el => {
    const left = Math.max(0, Math.floor((Number(el.dataset.exp) - Date.now()) / 1000));
    el.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  });
}
async function cancelOrder(id) {
  if (!confirm('Batalkan pesanan ini? Saldo kembali hanya jika masih dalam jendela refund dan OTP belum masuk.')) return;
  try { const d = await api('/api/order/' + encodeURIComponent(id) + '/cancel', { method: 'POST' }); setBalance(d.balance); toast(d.message || 'Pesanan dibatalkan.'); }
  catch (e) { toast(e.message); }
  pollActive();
}
async function pollActive() {
  try {
    const d = await api('/api/orders');
    const live = d.orders.filter(o => !FINAL.includes(o.status));
    const fresh = await Promise.all(live.map(o => api('/api/order/' + encodeURIComponent(o.id)).then(r => r.order).catch(() => o)));
    fresh.forEach(o => { if (lastLive[o.id] && o.status === 'received') toast('OTP masuk untuk ' + o.phone); });
    lastLive = {}; fresh.forEach(o => { if (!FINAL.includes(o.status)) lastLive[o.id] = true; });
    const recentDone = d.orders.filter(o => FINAL.includes(o.status)).slice(0, 3);
    const rows = fresh.concat(recentDone);
    document.getElementById('activeList').innerHTML = rows.length ? rows.map(orderRow).join('') : emptyBox('◷', 'Tidak ada pesanan aktif', 'Pesanan aktif akan tampil di sini setelah kamu membeli nomor.') + '<div style="text-align:center"><button class="btn primary" onclick="goPage(\'order\')">Buat order</button></div>';
    tickCountdown();
    refreshBalance();
  } catch (e) { }
}
function startActive() {
  document.getElementById('activeList').innerHTML = emptyBox('◷', 'Memuat…', 'Mengambil pesanan terbaru.');
  pollActive();
  activeTimer = setInterval(pollActive, 5000);
  cdTimer = setInterval(tickCountdown, 1000);
}
async function loadHistory() {
  const box = document.getElementById('historyList');
  box.innerHTML = emptyBox('▤', 'Memuat…', 'Mengambil riwayat pesanan.');
  try { const d = await api('/api/orders'); box.innerHTML = d.orders.length ? d.orders.map(orderRow).join('') : emptyBox('▤', 'Riwayat masih kosong', 'Pesanan yang kamu buat akan muncul di sini.'); tickCountdown(); }
  catch (e) { box.innerHTML = emptyBox('!', 'Gagal memuat', esc(e.message)); }
}
async function loadHome() {
  refreshBalance();
  const box = document.getElementById('homePending');
  if (!box) return;
  try {
    const d = await api('/api/orders');
    const live = d.orders.filter(o => !FINAL.includes(o.status)).slice(0, 3);
    box.innerHTML = live.length ? live.map(orderRow).join('') : emptyBox('🕊', 'Belum ada pesanan', 'Pesanan aktif dan status OTP akan muncul di sini.') + '<div style="text-align:center"><button class="btn primary" onclick="goPage(\'order\')">＋ Buat Pesanan</button></div>';
    tickCountdown();
  } catch (e) { }
}

// ---------- Deposit ----------
let curDep = null, depList = [];
function setAmt(n) { document.getElementById('depAmount').value = n; }
async function createDeposit() {
  const amount = parseInt(document.getElementById('depAmount').value, 10);
  if (!amount || amount < 2000) { toast('Minimal deposit Rp2.000.'); return; }
  const btn = document.getElementById('depBtn');
  btn.disabled = true; btn.textContent = 'Membuat tagihan…';
  try { curDep = (await api('/api/deposit', { method: 'POST', body: { amount } })).deposit; showDepositQr(); }
  catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = 'Buat Deposit'; }
}
async function showDepositQr() {
  if (!curDep) return;
  document.getElementById('depForm').classList.add('hidden');
  document.getElementById('depQr').classList.remove('hidden');
  document.getElementById('depQrSub').textContent = `Total bayar ${rupiah(curDep.total)} (biaya admin ${rupiah(curDep.fee)})`;
  document.getElementById('depInfo').textContent = `ID ${curDep.id} · Saldo masuk ${rupiah(curDep.amount)}` + (curDep.expiredAt ? ` · Berlaku sampai ${fmtDate(curDep.expiredAt)}` : '') + '. Status dicek otomatis setiap 5 detik.';
  const img = document.getElementById('depQrImg'), fb = document.getElementById('depQrFallback');
  img.classList.add('hidden'); fb.classList.add('hidden');
  try {
    const res = await fetch(apiUrl('/api/deposit/' + encodeURIComponent(curDep.id) + '/qr'), { headers: { authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}` } });
    if (!res.ok) throw new Error('qr');
    img.src = URL.createObjectURL(await res.blob()); img.classList.remove('hidden');
  } catch (e) { fb.textContent = 'Gambar QR gagal dimuat. String QRIS: ' + (curDep.qrString || '-'); fb.classList.remove('hidden'); }
  if (depTimer) clearInterval(depTimer);
  depTimer = setInterval(checkDeposit, 5000);
}
function closeDepositQr() {
  if (depTimer) { clearInterval(depTimer); depTimer = null; }
  const f = document.getElementById('depForm'), q = document.getElementById('depQr');
  if (f) f.classList.remove('hidden');
  if (q) q.classList.add('hidden');
}
async function checkDeposit() {
  if (!curDep) return;
  try {
    const d = await api('/api/deposit/' + encodeURIComponent(curDep.id));
    curDep = d.deposit; setBalance(d.balance);
    if (curDep.status === 'success') { toast('Deposit berhasil! Saldo bertambah ' + rupiah(curDep.amount)); curDep = null; closeDepositQr(); }
    else if (curDep.status !== 'pending') { toast('Deposit ' + statusLabel(curDep.status).toLowerCase() + '.'); curDep = null; closeDepositQr(); }
  } catch (e) { }
}
async function loadDeposits() {
  const box = document.getElementById('depositList');
  box.innerHTML = emptyBox('▧', 'Memuat…', 'Mengambil riwayat deposit.');
  try {
    const d = await api('/api/deposits');
    depList = d.deposits; setBalance(d.balance);
    box.innerHTML = depList.length ? depList.map(x => `<div class="row-item"><div class="row-main"><b>${rupiah(x.amount)}</b><small>${fmtDate(x.createdAt)} · ID ${esc(x.id)}</small></div><div class="row-side"><span class="badge ${esc(x.status)}">${esc(statusLabel(x.status))}</span>${x.status === 'pending' ? `<button class="btn outline sm" onclick="openDeposit('${esc(x.id)}')">Bayar</button>` : ''}</div></div>`).join('') : emptyBox('▧', 'Belum ada deposit', 'Transaksi deposit akan tercatat di halaman ini.');
  } catch (e) { box.innerHTML = emptyBox('!', 'Gagal memuat', esc(e.message)); }
}
function openDeposit(id) { curDep = depList.find(x => x.id === id) || null; goPage('deposit'); }

document.addEventListener('DOMContentLoaded', restoreSession);
