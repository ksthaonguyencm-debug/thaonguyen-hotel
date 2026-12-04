/* Thành phần giao diện dùng chung: biểu tượng, thông báo, bảng trượt, hộp xác nhận */
import { esc } from './core.js';

const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.2-8.2"/><path d="m16 7 3 3"/><path d="m14 9 2 2"/>',
  bed: '<path d="M3 18V6"/><path d="M3 14h18v4"/><path d="M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h13"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  logout: '<path d="M15 4h4v16h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
  excel: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="m9 13 4 5"/><path d="m13 13-4 5"/>',
  pdf: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 17v-4h1.5a1.5 1.5 0 0 1 0 3H8"/><path d="M13 13v4h1a2 2 0 0 0 0-4z"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 15h10l1-15"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevR: '<path d="m9 5 7 7-7 7"/>', chevL: '<path d="m15 5-7 7 7 7"/>', chevD: '<path d="m5 9 7 7 7-7"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.01"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><path d="M16 14h.01"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z"/>',
  sync: '<path d="M20 11A8 8 0 0 0 5.3 6.3L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.7 4.7L21 15"/><path d="M21 20v-5h-5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  door: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><path d="M15 12h.01"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  broom: '<path d="M14 4 20 10"/><path d="m13 11 5-5"/><path d="M4 20c1-4 3-8 7-9l3 3c-1 4-5 6-9 7z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0 5 5L21 13l-8 8-3-3 6.6-6.6a4 4 0 0 1-5-5L13 5z" transform="translate(-2 0)"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3v3M12 3v3"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  install: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 7v7"/><path d="m9 11 3 3 3-3"/>',
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

/* Cầu nối điều hướng — app.js gán go(), refresh() */
export const App = { go() { }, refresh() { } };

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* Thông báo ngắn */
export function toast(msg, tone = 'ok', ms = 2600) {
  const root = $('#toast-root'); const el = document.createElement('div');
  el.className = `toast toast--${tone}`; el.setAttribute('role', 'status');
  el.innerHTML = `${icon(tone === 'err' ? 'alert' : tone === 'info' ? 'info' : 'check')}<span>${esc(msg)}</span>`;
  root.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 300); }, ms);
}

/* Bảng trượt: điện thoại trượt từ dưới, máy tính mở ngăn bên phải */
const stack = [];
export function sheet({ title, sub = '', body = '', foot = '', size = 'md', onMount, onClose, cls = '' }) {
  const root = $('#sheet-root');
  const wrap = document.createElement('div');
  wrap.className = `sheet-wrap ${cls}`;
  wrap.innerHTML = `<div class="sheet-scrim" data-close></div>
  <section class="sheet sheet--${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header class="sheet-head"><span class="grab" aria-hidden="true"></span>
      <div class="sheet-title"><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
      <button class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></header>
    <div class="sheet-body">${body}</div>
    ${foot ? `<footer class="sheet-foot">${foot}</footer>` : ''}
  </section>`;
  root.appendChild(wrap);
  document.body.classList.add('has-sheet');
  const api = {
    el: wrap.querySelector('.sheet'), wrap,
    close() {
      if (api.closed) return; api.closed = true; wrap.classList.remove('in');
      setTimeout(() => { wrap.remove(); if (!$('#sheet-root').children.length) document.body.classList.remove('has-sheet'); }, 260);
      stack.splice(stack.indexOf(api), 1); onClose?.();
    },
    setBody(html) { wrap.querySelector('.sheet-body').innerHTML = html; },
    setFoot(html) { const f = wrap.querySelector('.sheet-foot'); if (f) f.innerHTML = html; },
  };
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) api.close(); });
  stack.push(api);
  requestAnimationFrame(() => wrap.classList.add('in'));
  onMount?.(api.el, api);
  setTimeout(() => { const f = api.el.querySelector('[autofocus]'); if (f && matchMedia('(min-width: 1024px)').matches) f.focus(); }, 280);
  return api;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });
export const closeAllSheets = () => [...stack].forEach(s => s.close());

export function confirmBox({ title, text = '', ok = 'Đồng ý', danger = false, input = null }) {
  return new Promise(res => {
    let done = false;
    const s = sheet({
      title, size: 'sm', cls: 'is-dialog',
      body: `${text ? `<p class="muted">${text}</p>` : ''}${input ? `<label class="field"><span>${esc(input.label)}</span><input class="inp" id="cf-in" type="${input.type || 'text'}" autocomplete="off" autofocus></label>` : ''}`,
      foot: `<button class="btn btn--ghost" data-close>Huỷ</button><button class="btn ${danger ? 'btn--danger' : 'btn--brand'}" id="cf-ok">${esc(ok)}</button>`,
      onClose: () => { if (!done) res(input ? null : false); },
      onMount: el => {
        const go = () => { done = true; const v = input ? el.querySelector('#cf-in').value : true; s.close(); res(v); };
        el.querySelector('#cf-ok').onclick = go;
        el.querySelector('#cf-in')?.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      },
    });
  });
}

/* Ô nhập tiền: hiển thị dấu chấm ngăn cách hàng nghìn */
export function bindMoney(root) {
  $$('input[data-money]', root).forEach(inp => {
    const f = () => { const raw = inp.value.replace(/\D/g, ''); inp.value = raw ? (+raw).toLocaleString('vi-VN') : ''; };
    inp.addEventListener('input', () => { const pos = inp.value.length - inp.selectionStart; f(); const p = Math.max(0, inp.value.length - pos); try { inp.setSelectionRange(p, p); } catch { } });
    f();
  });
}
export const moneyVal = inp => +String(inp?.value || '').replace(/\D/g, '') || 0;

export function emptyState(ic, title, text = '', action = '') {
  return `<div class="empty">${icon(ic)}<h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ''}${action}</div>`;
}
export const pill = (text, tone = 'muted') => `<span class="pill pill--${tone}">${esc(text)}</span>`;

/* Tải file xuống thiết bị */
export function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
const loaded = {};
export function loadScript(src) {
  if (!loaded[src]) loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Không tải được thư viện ' + src)); }; document.head.appendChild(s); });
  return loaded[src];
}
