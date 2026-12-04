/* Kết nối Google Sheet nguồn (qua Google Apps Script).
   - Bảng tính là nguồn dữ liệu duy nhất; máy chỉ giữ bản sao để mở nhanh và dùng khi mất mạng.
   - Mọi thay đổi được xếp hàng (outbox) rồi gửi lên; mất mạng thì tự gửi lại khi có mạng. */
import { DB, COLS, calcStay, withDefaults, isRemote } from './core.js';

const KEY = 'tn-remote-session';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let flushing = null, pulling = null, timer = null;

export const Remote = {
  rev: 0, sheetUrl: '', lastPull: 0, error: '',
  get url() { return String(DB.meta.apiUrl || window.TN_CONFIG?.api || '').trim(); },
  get on() { return isRemote(); },
  get session() { try { return JSON.parse(localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || 'null'); } catch { return null; } },
  saveSession(s, remember) { this.clearSession(); (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s)); },
  clearSession() { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); },
  get outbox() { return DB.meta.outbox || []; },
  get pending() { return this.outbox.length; },

  async call(action, body = {}, timeout = 45000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(this.url, { method: 'POST', redirect: 'follow', signal: ctl.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, session: this.session?.token, ...body }) });
      const j = await res.json();
      if (!j.ok && j.error === 'AUTH') { this.clearSession(); window.dispatchEvent(new CustomEvent('tn:auth')); }
      return j;
    } catch (e) {
      throw new Error(e.name === 'AbortError' ? 'Máy chủ phản hồi quá lâu' : 'Không kết nối được máy chủ bảng tính');
    } finally { clearTimeout(t); }
  },

  async login(username, password, remember) {
    const j = await this.call('login', { username, password });
    if (!j.ok) throw new Error(j.error || 'Đăng nhập không thành công');
    this.saveSession({ token: j.session, user: j.user }, remember);
    await DB.setMeta('outbox', []);
    await applySnapshot(j);
    return j.user;
  },
  async logout() { try { if (navigator.onLine) await this.call('logout', {}, 8000); } catch { } this.clearSession(); },

  /* tải toàn bộ dữ liệu từ bảng tính */
  async pull({ force = false } = {}) {
    if (!this.on || !this.session) return false;
    if (pulling) return pulling;
    pulling = (async () => {
      try {
        await this.flush();
        if (this.pending && !force) return false;
        setBusy(true);
        const j = await this.call('pull');
        if (!j.ok) { this.error = j.error; return false; }
        await applySnapshot(j); this.error = '';
        return true;
      } catch (e) { this.error = e.message; return false; }
      finally { setBusy(false); pulling = null; }
    })();
    return pulling;
  },

  /* xếp một thay đổi vào hàng đợi */
  async queue(op, col, rec) {
    if (!this.on || !this.session) return;
    const item = { op, col, id: rec.id, rec: op === 'del' ? null : prepare(col, rec), t: Date.now() };
    let box = this.outbox.slice();
    if (col !== 'logs') box = box.filter(x => !(x.col === col && x.id === rec.id));
    box.push(item);
    await DB.setMeta('outbox', box); badge();
    clearTimeout(timer); timer = setTimeout(() => this.flush(), 300);
  },

  /* gửi hàng đợi lên bảng tính */
  async flush() {
    if (!this.on || !this.session || !this.pending || !navigator.onLine) return;
    if (flushing) return flushing;
    flushing = (async () => {
      setBusy(true);
      try {
        let guard = 0;
        while (this.pending && guard++ < 50) {
          const batch = this.outbox.slice(0, 15);
          const j = await this.call('push', { ops: batch.map(({ op, col, id, rec }) => ({ op, col, id, rec })) });
          if (!j.ok) { this.error = j.error; break; }
          const sent = new Set(batch.map(b => b.t + b.col + b.id));
          await DB.setMeta('outbox', this.outbox.filter(b => !sent.has(b.t + b.col + b.id)));
          for (const r of j.results || []) {
            if (!r.ok) { window.dispatchEvent(new CustomEvent('tn:remote-error', { detail: r.error })); continue; }
            if (r.col === 'stays' && r.code) { const s = DB.get('stays', r.id); if (s && s.code !== r.code) { s.code = r.code; await DB.put('stays', s, { local: true, keepStamp: true, silent: true }); } }
          }
          if (j.rev) this.rev = j.rev;
          this.error = '';
          if ((j.results || []).some(r => !r.ok)) { setTimeout(() => this.pull({ force: true }), 200); }
        }
      } catch (e) { this.error = e.message; await sleep(10); }
      finally { setBusy(false); badge(); flushing = null; }
    })();
    return flushing;
  },

  /* kiểm tra bảng tính có thay đổi không (rẻ), có thì tải lại */
  async check() {
    if (!this.on || !this.session || !navigator.onLine || document.visibilityState !== 'visible') return;
    try {
      if (this.pending) return this.flush();
      if (Date.now() - this.lastPull > 5 * 60000) return this.pull();
      const j = await this.call('rev', {}, 15000);
      if (j.ok && j.rev !== this.rev) await this.pull();
    } catch { }
  },

  start() {
    DB.hook = (op, col, rec) => this.queue(op, col, rec);
    setInterval(() => this.check(), 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.check(); });
    addEventListener('online', () => { this.flush().then(() => this.check()); });
    badge();
  },
};

/* chuẩn bị bản ghi trước khi gửi: lượt lưu trú kèm số tiền từng cột của sổ */
function prepare(col, rec) {
  const r = structuredClone(rec);
  delete r._sheet;
  if (col === 'stays') {
    const c = calcStay(r);
    const prods = DB.list('products').sort((a, b) => (a.slot || 99) - (b.slot || 99));
    const amounts = [0, 0, 0, 0, 0];
    for (const it of r.items || []) {
      const p = prods.find(x => x.id === it.productId); const slot = p?.slot || (prods.indexOf(p) + 1);
      if (slot >= 1 && slot <= 5) amounts[slot - 1] += (+it.qty || 0) * (+it.price || 0);
    }
    const free = r.status === 'booked' || r.status === 'cancelled';
    const staff = DB.list('users').find(u => u.username === r.createdBy)?.name || r.createdBy || '';
    r._out = { roomCharge: free ? 0 : c.roomCharge, items: free ? [0, 0, 0, 0, 0] : amounts, cash: c.cash, transfer: c.transfer, staff };
  }
  if (col === 'users') { if (!r.passHash) { delete r.passHash; delete r.salt; } }
  return r;
}

/* đối chiếu lượt lưu trú đọc từ sổ: số liệu trên bảng tính luôn thắng */
function normalizeStay(s, prods) {
  const sh = s._sheet; delete s._sheet;
  s.items = (s.items || []).map(i => ({ ...i }));
  s.payments = (s.payments || []).filter(p => !String(p.id || '').startsWith('adj-'));
  if (!sh) return s;
  const free = s.status === 'booked' || s.status === 'cancelled';
  if (!free) {
    prods.forEach((p, k) => {
      const slot = p.slot || k + 1; const amt = sh.items[slot - 1] || 0;
      let it = s.items.find(i => i.productId === p.id);
      if (!it) { if (!amt) return; it = { productId: p.id, name: p.name, price: p.price, qty: 0 }; s.items.push(it); }
      if ((+it.qty || 0) * (+it.price || 0) !== amt) {
        if (!amt) it.qty = 0;
        else if (it.price && amt % it.price === 0) it.qty = amt / it.price;
        else { it.price = amt; it.qty = 1; }
      }
    });
    if (s.roomChargeManual) s.roomCharge = sh.roomCharge;
    else { const auto = calcStay({ ...s, roomChargeManual: false }).roomCharge; if (auto !== sh.roomCharge) { s.roomChargeManual = true; s.roomCharge = sh.roomCharge; } }
  }
  for (const [m, val] of [['cash', sh.cash], ['transfer', sh.transfer]]) {
    const have = s.payments.filter(p => (p.method === 'cash') === (m === 'cash')).reduce((t, p) => t + (+p.amount || 0), 0);
    if (have !== val) s.payments.push({ id: `adj-${m}`, method: m, amount: val - have, at: s.checkOut || s.checkIn || '', by: 'sheet', byName: 'Điều chỉnh trên bảng tính', saved: true });
  }
  return s;
}

async function applySnapshot(j) {
  if (j.rev) Remote.rev = j.rev;
  if (j.sheetUrl) Remote.sheetUrl = j.sheetUrl;
  const data = j.data || {};
  const prods = (data.products || []).slice().sort((a, b) => (a.slot || 99) - (b.slot || 99));
  if (data.settings) data.settings = [withDefaults(data.settings[0])];
  for (const c of COLS) {
    if (!data[c]) continue;
    let recs = data[c];
    if (c === 'stays') recs = recs.map(s => normalizeStay(s, prods));
    await DB.replaceAll(c, recs);
  }
  // các thay đổi chưa gửi được vẫn hiển thị trên máy
  for (const b of Remote.outbox) {
    if (b.op === 'del') DB.data[b.col]?.delete(b.id);
    else if (b.rec) { const r = structuredClone(b.rec); delete r._out; DB.data[b.col]?.set(r.id, r); }
  }
  Remote.lastPull = Date.now();
  await DB.setMeta('lastSyncAt', new Date().toISOString());
  if (DB.user) { const u = DB.get('users', DB.user.id); if (u) DB.user = { ...DB.user, ...u }; }
  window.dispatchEvent(new CustomEvent('tn:synced'));
}

function setBusy(on) { document.body.classList.toggle('is-syncing', on); }
function badge() { document.querySelectorAll('.sync-btn').forEach(b => { const n = Remote.pending; b.dataset.pending = n || ''; b.title = n ? `${n} thay đổi chưa gửi lên bảng tính` : 'Đồng bộ với bảng tính'; }); }
export { applySnapshot };
