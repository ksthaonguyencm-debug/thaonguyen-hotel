/* Khởi động ứng dụng: đăng nhập, bố cục, điều hướng, giao diện sáng/tối, cài đặt PWA */
import { DB, can, login, log, ROLES, esc, norm, fmtDT, VERSION, initial, hashPass, isRemote } from './core.js';
import { icon, $, $$, App, toast, sheet, closeAllSheets } from './ui.js';
import * as V from './views.js';
import { settings } from './settings.js';
import { openStayForm, openStay, searchStays, stayTitle } from './stays.js';
import { Remote } from './remote.js';

const ROUTES = {
  dashboard: { t: 'Tổng quan', ic: 'home', fn: V.dashboard },
  rooms: { t: 'Sơ đồ phòng', ic: 'key', fn: V.rooms },
  stays: { t: 'Khách lưu trú', ic: 'users', fn: V.stays },
  reports: { t: 'Báo cáo', ic: 'chart', fn: V.reports, perm: 'report.view' },
  shift: { t: 'Giao ca', ic: 'swap', fn: V.shift },
  history: { t: 'Lịch sử thao tác', ic: 'clock', fn: V.history, perm: 'log.view' },
  settings: { t: 'Cài đặt', ic: 'gear', fn: settings },
  more: { t: 'Thêm', ic: 'more', fn: V.more },
};

/* ---------- Giao diện sáng / tối ---------- */
const THEMES = { light: 'Sáng', dark: 'Tối', auto: 'Theo hệ thống' };
const mq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = localStorage.getItem('tn-theme') || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && mq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').setAttribute('content', dark ? '#1b120e' : '#faf3ee');
  $$('#theme-name').forEach(x => x.textContent = THEMES[pref]);
  $$('[data-theme-btn]').forEach(b => b.innerHTML = icon(dark ? 'moon' : 'sun'));
}
mq.addEventListener?.('change', applyTheme);
const setTheme = t => { localStorage.setItem('tn-theme', t); applyTheme(); };
App.themeSheet = () => {
  const cur = localStorage.getItem('tn-theme') || 'auto';
  const sh = sheet({ title: 'Giao diện', size: 'sm', body: `<div class="theme-pick">${Object.entries(THEMES).map(([k, l]) => `<button class="theme-opt theme-opt--${k} ${cur === k ? 'on' : ''}" data-t="${k}"><span class="theme-opt__sw"></span><b>${l}</b></button>`).join('')}</div>`,
    onMount: el => el.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { setTheme(b.dataset.t); sh.close(); } }) });
};
applyTheme();

/* ---------- Phiên đăng nhập ---------- */
const SESSION_KEY = 'tn-session';
function getSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } }
function setSession(u, remember) { const v = JSON.stringify({ id: u.id, at: Date.now() }); (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, v); }
function clearSession() { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); if (isRemote()) Remote.logout(); }

let fails = 0, lockUntil = 0;
function showLogin({ lockMode = false, notice = '' } = {}) {
  closeAllSheets();
  const box = $('#login'); box.hidden = false; $('#app').hidden = !lockMode ? true : $('#app').hidden;
  const u = DB.user;
  box.innerHTML = `<div class="login">
    <div class="login__brand"><span class="brand-logo" role="img" aria-label="Thảo Nguyên Hotel"></span></div>
    <form class="login__form" id="lg-form" autocomplete="on">
      <h1>${lockMode ? 'Màn hình đã khoá' : 'Sổ lưu trú'}</h1>
      <p class="muted">${lockMode ? `Nhập mật khẩu của ${esc(u.name)} để tiếp tục` : isRemote() ? 'Đăng nhập để làm việc trên sổ theo dõi của khách sạn (Google Sheet)' : 'Đăng nhập để ghi nhận khách và theo dõi phòng'}</p>
      ${notice ? `<p class="login__notice">${icon('info')} ${esc(notice)}</p>` : ''}
      <label class="field"><span>Tên đăng nhập</span><input class="inp inp--big" id="lg-u" name="username" autocomplete="username" autocapitalize="none" value="${lockMode ? esc(u.username) : esc(localStorage.getItem('tn-last-user') || '')}" ${lockMode ? 'readonly' : ''} required></label>
      <label class="field"><span>Mật khẩu</span><span class="pw"><input class="inp inp--big" id="lg-p" type="password" name="password" autocomplete="current-password" required><button type="button" class="icon-btn" id="lg-eye" aria-label="Hiện mật khẩu">${icon('eye')}</button></span></label>
      ${lockMode ? '' : `<label class="check"><input type="checkbox" id="lg-r" checked><span>Ghi nhớ đăng nhập trên máy này</span></label>`}
      <p class="login__err" id="lg-err" role="alert"></p>
      <button class="btn btn--brand btn--lg btn--block" type="submit">${icon(lockMode ? 'lock' : 'key')} ${lockMode ? 'Mở khoá' : 'Đăng nhập'}</button>
      ${lockMode ? `<button type="button" class="btn btn--ghost btn--block" id="lg-switch">Đăng nhập tài khoản khác</button>` : (isRemote() ? `<p class="muted small login__hint">${icon('cloud')} Dữ liệu nguồn: bảng tính Google của khách sạn</p>` : `<p class="muted small login__hint">Chế độ dùng thử: dữ liệu chỉ lưu trên máy này cho tới khi kết nối bảng tính nguồn (Cài đặt → Bảng tính nguồn).${DB.list('users').length === 1 ? ' Đăng nhập tài khoản <b>admin</b> để bắt đầu.' : ''}</p>`)}
    </form>
    <p class="login__ver">Thảo Nguyên Hotel · v${VERSION}</p></div>`;
  const f = $('#lg-form'); setTimeout(() => (lockMode || $('#lg-u').value ? $('#lg-p') : $('#lg-u')).focus(), 50);
  $('#lg-eye').onclick = () => { const p = $('#lg-p'); p.type = p.type === 'password' ? 'text' : 'password'; };
  $('#lg-switch')?.addEventListener('click', () => { clearSession(); DB.user = null; showLogin(); });
  f.onsubmit = async e => {
    e.preventDefault(); const err = $('#lg-err');
    if (Date.now() < lockUntil) { err.textContent = `Nhập sai nhiều lần — thử lại sau ${Math.ceil((lockUntil - Date.now()) / 1000)} giây`; return; }
    const btn = f.querySelector('button[type=submit]'); const uname = $('#lg-u').value, pw = $('#lg-p').value;
    let user = null;
    if (isRemote() && lockMode) {
      const v = localStorage.getItem('tn-lock-' + u.id);
      if (v && await hashPass(pw, 'lock-' + u.id) === v) user = u;
    } else if (isRemote()) {
      if (!navigator.onLine) { err.textContent = 'Cần kết nối mạng để đăng nhập'; return; }
      btn.disabled = true; btn.innerHTML = `${icon('sync')} Đang kết nối bảng tính…`; err.textContent = '';
      try { const ru = await Remote.login(uname, pw, $('#lg-r')?.checked); user = DB.get('users', ru.id) || ru; }
      catch (x) { err.textContent = x.message; btn.disabled = false; btn.innerHTML = `${icon('key')} Đăng nhập`; return; }
      localStorage.setItem('tn-lock-' + user.id, await hashPass(pw, 'lock-' + user.id));
    } else user = await login(uname, pw);
    if (!user) { fails++; if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; } err.textContent = 'Tên đăng nhập hoặc mật khẩu không đúng'; $('#lg-p').select(); return; }
    fails = 0; box.hidden = true; box.innerHTML = '';
    if (lockMode) { $('#app').hidden = false; resetIdle(); return; }
    DB.user = user; if (!isRemote()) setSession(user, $('#lg-r')?.checked); localStorage.setItem('tn-last-user', user.username);
    await log('login', 'user', `${user.name} đăng nhập`);
    startApp();
  };
}

/* ---------- Khoá tự động ---------- */
let idleT = null;
function resetIdle() {
  clearTimeout(idleT); const m = +DB.settings()?.autoLockMin || 0;
  if (m && DB.user && $('#login').hidden) idleT = setTimeout(() => showLogin({ lockMode: true }), m * 60000);
}
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, resetIdle, { passive: true }));

/* ---------- Bố cục ---------- */
function navItems() { return ['dashboard', 'rooms', 'stays', 'reports', 'shift', 'history', 'settings'].filter(k => !ROUTES[k].perm || can(ROUTES[k].perm)); }
function renderShell() {
  const u = DB.user;
  $('#side-nav').innerHTML = navItems().map(k => `<a href="#/${k}" data-nav="${k}">${icon(ROUTES[k].ic)}<span>${ROUTES[k].t}</span></a>`).join('');
  $('#side-user').innerHTML = `<span class="avatar">${esc(initial(u.name))}</span><span><b>${esc(u.name)}</b><small>${ROLES[u.role]}</small></span>`;
  $('#tabbar').innerHTML = `
    <a href="#/dashboard" data-nav="dashboard">${icon('home')}<span>Tổng quan</span></a>
    <a href="#/rooms" data-nav="rooms">${icon('key')}<span>Phòng</span></a>
    ${can('stay.create') ? `<button class="tab-fab" data-new aria-label="Nhận phòng">${icon('plus')}</button>` : ''}
    <a href="#/stays" data-nav="stays">${icon('users')}<span>Lưu trú</span></a>
    <a href="#/more" data-nav="more">${icon('menu')}<span>Thêm</span></a>`;
  $$('[data-new]').forEach(b => b.hidden = !can('stay.create'));
  applyTheme();
}

/* ---------- Điều hướng ---------- */
function parseHash() { const h = location.hash.replace(/^#\/?/, ''); const [p, qs] = h.split('?'); return { route: ROUTES[p] ? p : 'dashboard', q: new URLSearchParams(qs || '') }; }
function render({ keepScroll = false } = {}) {
  if (!DB.user) return;
  const { route, q } = parseHash(); const R = ROUTES[route];
  const y = window.scrollY;
  const el = document.createElement('div'); el.className = `page page--${route}`;
  const view = $('#view'); view.replaceChildren(el);
  $('#title').textContent = R.t; document.title = `${R.t} · Thảo Nguyên Hotel`;
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === route || (route === 'more' && false) || (['reports', 'shift', 'history', 'settings'].includes(route) && a.dataset.nav === 'more')));
  try { R.fn(el, q); } catch (e) { console.error(e); el.innerHTML = `<div class="empty">${icon('alert')}<h3>Không hiển thị được trang này</h3><p>${esc(e.message)}</p></div>`; }
  if (route === 'more') { applyTheme(); $('[data-install]', el) && ($('[data-install]', el).hidden = !deferredPrompt); }
  if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
}
App.go = path => { location.hash = '#/' + path; };
App.refresh = () => { renderShell(); render({ keepScroll: true }); };
addEventListener('hashchange', () => { closeAllSheets(); render(); });

/* ---------- Sự kiện toàn cục ---------- */
document.addEventListener('click', async e => {
  const s = e.target.closest('[data-stay]'); if (s && !e.target.closest('.sheet')) { openStay(s.dataset.stay); return; }
  if (s && e.target.closest('.sheet') && s.classList.contains('link')) { closeAllSheets(); openStay(s.dataset.stay); return; }
  if (e.target.closest('[data-new]')) return openStayForm();
  if (e.target.closest('[data-theme-btn]')) { const cur = document.documentElement.dataset.theme; return setTheme(cur === 'dark' ? 'light' : 'dark'); }
  if (e.target.closest('[data-theme-cycle]')) return App.themeSheet();
  if (e.target.closest('[data-logout]')) { await log('logout', 'user', `${DB.user.name} đăng xuất`); if (isRemote()) await Remote.flush(); clearSession(); DB.user = null; location.hash = ''; showLogin(); return; }
  if (e.target.closest('[data-lock]')) return showLogin({ lockMode: true });
  if (e.target.closest('[data-install]')) return installApp();
  if (e.target.closest('[data-sync]')) {
    if (!isRemote()) return toast('Chưa kết nối bảng tính nguồn — vào Cài đặt → Bảng tính nguồn', 'info');
    if (!navigator.onLine) return toast(`Đang mất mạng — ${Remote.pending} thay đổi sẽ tự gửi khi có mạng`, 'info');
    const ok = await Remote.pull({ force: true }); toast(ok ? 'Đã tải dữ liệu mới nhất từ bảng tính' : 'Chưa tải được: ' + (Remote.error || 'lỗi kết nối'), ok ? 'ok' : 'err');
  }
});
document.addEventListener('keydown', e => {
  if (!DB.user || !$('#login').hidden || e.target.matches('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'n' && can('stay.create') && !document.body.classList.contains('has-sheet')) { e.preventDefault(); openStayForm(); }
  if (e.key === '/') { e.preventDefault(); const i = $('#g-search'); if (i && i.offsetParent) i.focus(); else App.go('stays'); }
});

/* Tìm kiếm nhanh trên thanh trên cùng (máy tính) */
function bindSearch() {
  const inp = $('#g-search'), box = $('#g-results');
  const show = () => {
    const xs = searchStays(inp.value).slice(0, 7);
    box.hidden = !inp.value.trim();
    box.innerHTML = xs.length ? xs.map(s => `<button data-stay="${s.id}"><span class="fob-mini fob-mini--${s.status}">${esc(s.roomNo)}</span><span><b>${esc(stayTitle(s))}</b><small>${fmtDT(s.checkIn)} · ${esc(s.code || '')}</small></span></button>`).join('') + `<a href="#/stays?q=${encodeURIComponent(inp.value)}" class="g-all">Xem tất cả kết quả</a>` : `<p class="muted small">Không tìm thấy “${esc(inp.value)}”</p>`;
  };
  inp.addEventListener('input', show);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { App.go('stays?q=' + encodeURIComponent(inp.value)); box.hidden = true; inp.blur(); } if (e.key === 'Escape') { inp.value = ''; box.hidden = true; inp.blur(); } });
  document.addEventListener('click', e => { if (!e.target.closest('.top__search')) box.hidden = true; else if (e.target.closest('[data-stay],a')) { box.hidden = true; inp.value = ''; } });
}

/* ---------- Cài đặt PWA ---------- */
let deferredPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $$('[data-install]').forEach(b => b.hidden = false); });
addEventListener('appinstalled', () => { deferredPrompt = null; $$('[data-install]').forEach(b => b.hidden = true); toast('Đã cài ứng dụng lên màn hình chính'); });
async function installApp() {
  if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $$('[data-install]').forEach(b => b.hidden = true); }
  else toast('Trên iPhone: bấm Chia sẻ → “Thêm vào MH chính”', 'info', 4500);
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w); });
      });
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    } catch (e) { console.warn('SW', e); }
  });
  let reloading = false;
  navigator.serviceWorker?.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}
function showUpdate(w) {
  const bar = document.createElement('div'); bar.className = 'update-bar';
  bar.innerHTML = `${icon('sync')}<span>Đã có phiên bản mới</span><button class="btn btn--sm btn--brand">Cập nhật</button>`;
  bar.querySelector('button').onclick = () => w.postMessage('skipWaiting');
  document.body.appendChild(bar);
}

/* ---------- Khởi động ---------- */
function startApp() {
  $('#login').hidden = true; $('#app').hidden = false;
  renderShell(); render(); resetIdle();
  if (isRemote()) Remote.pull();
}
(async function boot() {
  try { await DB.init(); } catch (e) { document.body.innerHTML = `<p style="padding:24px">Không mở được bộ nhớ của trình duyệt: ${e.message}</p>`; return; }
  try { await navigator.storage?.persist?.(); } catch { }
  bindSearch();
  if (isRemote()) Remote.start();
  addEventListener('tn:synced', () => { if (DB.user && !document.body.classList.contains('has-sheet')) App.refresh(); else if (DB.user) renderShell(); });
  addEventListener('tn:auth', () => { if (DB.user) { DB.user = null; showLogin({ notice: 'Phiên đăng nhập đã hết hạn hoặc tài khoản bị khoá. Vui lòng đăng nhập lại.' }); } });
  addEventListener('tn:remote-error', e => toast('Bảng tính từ chối thay đổi: ' + e.detail, 'err', 4500));
  document.documentElement.classList.remove('booting');
  if (isRemote()) {
    const ses = Remote.session;
    if (ses?.token) { DB.user = DB.get('users', ses.user.id) || ses.user; startApp(); } else showLogin();
  } else {
    const ses = getSession(); const u = ses && DB.get('users', ses.id);
    if (u && u.active) { DB.user = u; startApp(); } else showLogin();
  }
  addEventListener('online', () => document.body.classList.remove('is-offline'));
  addEventListener('offline', () => document.body.classList.add('is-offline'));
  if (!navigator.onLine) document.body.classList.add('is-offline');
})();
