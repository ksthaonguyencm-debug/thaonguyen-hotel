/* Thảo Nguyên Hotel — lõi dữ liệu: tiện ích, lưu trữ IndexedDB, tài khoản, phân quyền, tính tiền */
export const VERSION = '2.0.0';
export const ADMIN_DEFAULT_PASS = 'Thaonguyen@2026';

/* ---------- Tiện ích ---------- */
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const pad = n => String(n).padStart(2, '0');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => (Math.round(+n || 0)).toLocaleString('vi-VN');
export const num = v => { const n = +String(v ?? '').replace(/[^\d-]/g, ''); return isFinite(n) ? n : 0; };
export const initial = n => { n = String(n || '?').trim(); return (/^quản trị/i.test(n) ? n[0] : n.split(/\s+/).pop()[0] || '?').toUpperCase(); };
export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

/* Thời gian lưu dạng chuỗi giờ địa phương 'YYYY-MM-DDTHH:MM' để tránh lệch múi giờ */
export const toLocal = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const stamp = (d = new Date()) => `${toLocal(d)}:${pad(d.getSeconds())}`;
export const ymd = (d = new Date()) => toLocal(d).slice(0, 10);
export const parseLocal = s => { if (!s) return null; const [a, b = '00:00'] = String(s).split('T'); const [y, m, d] = a.split('-').map(Number); const [h, mi] = b.split(':').map(Number); return new Date(y, m - 1, d, h || 0, mi || 0); };
export const fmtDate = s => { if (!s) return ''; const d = typeof s === 'string' ? parseLocal(s) : s; return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const fmtDT = s => { if (!s) return ''; const d = typeof s === 'string' ? parseLocal(s) : s; return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const fmtTime = s => { if (!s) return ''; const d = typeof s === 'string' ? parseLocal(s) : s; return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const dayDiff = (a, b) => Math.round((dayStart(b) - dayStart(a)) / 864e5);
export const monthKey = s => String(s || '').slice(0, 7);
export const relTime = iso => {
  const d = typeof iso === 'string' && iso.includes('Z') ? new Date(iso) : (typeof iso === 'string' ? parseLocal(iso) : iso);
  const s = (Date.now() - d) / 1000;
  if (s < 60) return 'vừa xong'; if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`; if (s < 86400 * 7) return `${Math.floor(s / 86400)} ngày trước`;
  return fmtDT(toLocal(d));
};
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* CCCD: 12 chữ số, 3 số đầu là mã tỉnh 001–096 */
export function checkIdNo(v, type = 'CCCD') {
  v = String(v || '').trim();
  if (!v) return { ok: false, msg: 'Chưa có số giấy tờ' };
  if (type === 'CCCD') {
    if (!/^\d{12}$/.test(v)) return { ok: false, msg: 'Số CCCD phải gồm 12 chữ số' };
    const p = +v.slice(0, 3); if (p < 1 || p > 96) return { ok: false, msg: 'Mã tỉnh trên CCCD không hợp lệ' };
  }
  return { ok: true };
}

/* ---------- IndexedDB ---------- */
export const COLS = ['stays', 'rooms', 'products', 'users', 'shifts', 'logs', 'settings'];
let idb = null;
const mem = {};
function openDB() {
  return new Promise((res) => {
    if (!('indexedDB' in window)) return res(null);
    const r = indexedDB.open('thaonguyen-hotel', 1);
    r.onupgradeneeded = () => { [...COLS, 'meta'].forEach(c => { if (!r.result.objectStoreNames.contains(c)) r.result.createObjectStore(c, { keyPath: 'id' }); }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  });
}
const tx = (col, mode, fn) => new Promise((res, rej) => {
  if (!idb) return res(null);
  const t = idb.transaction(col, mode); const st = t.objectStore(col); const out = fn(st);
  t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error);
});
const idbAll = col => new Promise(res => { if (!idb) return res([]); const r = idb.transaction(col).objectStore(col).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });

/* ---------- Kho dữ liệu trong bộ nhớ ---------- */
const listeners = new Set();
export const DB = {
  data: {}, meta: {}, user: null,
  async init() {
    idb = await openDB();
    for (const c of COLS) { this.data[c] = new Map((await idbAll(c)).map(r => [r.id, r])); }
    (await idbAll('meta')).forEach(m => this.meta[m.id] = m.value);
    await seed(isRemote());
  },
  /* hook: lớp đồng bộ từ xa đăng ký để nhận mọi thay đổi (remote.js) */
  hook: null,
  list(col, withDeleted = false) { return [...(this.data[col]?.values() || [])].filter(r => withDeleted || !r.deleted); },
  get(col, id) { const r = this.data[col]?.get(id); return r && !r.deleted ? r : null; },
  async put(col, rec, { silent = false, keepStamp = false, local = false } = {}) {
    if (!rec.id) rec.id = uid();
    if (!keepStamp) { rec.updatedAt = new Date().toISOString(); rec.updatedBy = this.user?.username || rec.updatedBy || 'system'; if (!rec.createdAt) { rec.createdAt = rec.updatedAt; rec.createdBy = rec.updatedBy; } }
    if (rec.deleted && this.hook && !local) this.data[col].delete(rec.id); else this.data[col].set(rec.id, rec);
    try { await tx(col, 'readwrite', st => rec.deleted && this.hook && !local ? st.delete(rec.id) : st.put(rec)); } catch (e) { console.error(e); }
    if (this.hook && !local) this.hook(rec.deleted ? 'del' : 'put', col, rec);
    if (!silent) emit(col, rec);
    return rec;
  },
  /* thay toàn bộ một bộ dữ liệu (khi tải từ bảng tính nguồn) */
  async replaceAll(col, recs) {
    this.data[col] = new Map(recs.map(r => [r.id, r]));
    try { await tx(col, 'readwrite', st => { st.clear(); recs.forEach(r => st.put(r)); }); } catch (e) { console.error(e); }
  },
  async remove(col, id) { const r = this.data[col].get(id); if (!r) return; r.deleted = true; await this.put(col, r); },
  async setMeta(id, value) { this.meta[id] = value; try { await tx('meta', 'readwrite', st => st.put({ id, value })); } catch { } },
  async wipe() { for (const c of COLS) { this.data[c].clear(); try { await tx(c, 'readwrite', st => st.clear()); } catch { } } await tx('meta', 'readwrite', st => st.clear()).catch(() => { }); this.meta = {}; },
  settings() { return this.data.settings.get('main'); },
  async saveSettings(patch) { const s = { ...this.settings(), ...patch }; await this.put('settings', s); return s; },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
function emit(col, rec) { listeners.forEach(fn => { try { fn(col, rec); } catch (e) { console.error(e); } }); }

/* ---------- Phân quyền ---------- */
export const ROLES = { admin: 'Quản trị viên', manager: 'Quản lý', staff: 'Lễ tân' };
export const PERMS = [
  ['stay.create', 'Nhận phòng, tạo lượt lưu trú'],
  ['stay.edit', 'Sửa lượt lưu trú đang ở'],
  ['stay.editClosed', 'Sửa lượt đã trả phòng'],
  ['stay.delete', 'Xoá lượt lưu trú'],
  ['stay.payment', 'Thu tiền, trả phòng'],
  ['stay.price', 'Giảm giá, sửa tiền phòng thủ công'],
  ['room.status', 'Đổi trạng thái phòng (dọn, bảo trì)'],
  ['shift.handover', 'Giao ca'],
  ['report.view', 'Xem báo cáo doanh thu'],
  ['export', 'Xuất Excel, PDF, in ấn'],
  ['log.view', 'Xem lịch sử thao tác'],
  ['catalog.manage', 'Quản lý phòng, giá, dịch vụ'],
  ['user.manage', 'Quản lý tài khoản'],
];
const DEFAULT_PERMS = {
  manager: PERMS.map(p => p[0]).filter(p => p !== 'user.manage'),
  staff: ['stay.create', 'stay.edit', 'stay.payment', 'room.status', 'shift.handover', 'export'],
};
export const can = perm => { const u = DB.user; if (!u) return false; if (u.role === 'admin') return true; return (DB.settings()?.perms?.[u.role] || []).includes(perm); };

/* ---------- Mật khẩu ---------- */
export async function hashPass(pass, salt) {
  const data = new TextEncoder().encode(`${salt}::${pass}::thaonguyen`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function makeUser({ username, name, role, password }) {
  const salt = uid();
  return { id: uid(), username: username.trim().toLowerCase(), name, role, salt, passHash: await hashPass(password, salt), active: true };
}
export async function login(username, password) {
  const u = DB.list('users').find(x => x.username === String(username).trim().toLowerCase());
  if (!u || !u.active) return null;
  if (await hashPass(password, u.salt) !== u.passHash) return null;
  return u;
}

/* ---------- Dữ liệu khởi tạo ---------- */
export const DEFAULT_SETTINGS = {
  id: 'main',
  hotel: { name: 'Thảo Nguyên Hotel', address: '', phone: '', email: '' },
  checkInHour: '14:00', checkOutHour: '12:00', lateGraceMin: 30,
  hourBlock: 2,
  roomTypes: ['Phòng đơn', 'Phòng đôi', 'Phòng gia đình', 'VIP'],
  bookTitle: 'SỔ THEO DÕI KHÁCH LƯU TRÚ',
  bookNote: 'Ghi đầy đủ thông tin từng khách lưu trú; kiểm tra ngày giờ nhận/trả phòng, khoản thu và đối chiếu thanh toán trước khi kết ca.',
  bank: { bin: '', account: '', holder: '' },
  perms: DEFAULT_PERMS,
  requireIdNo: true,
  autoLockMin: 0,
};
export const isRemote = () => !!String(DB.meta.apiUrl || window.TN_CONFIG?.api || '').trim();
export function withDefaults(s) { s = s || { id: 'main' }; for (const k in DEFAULT_SETTINGS) if (s[k] === undefined || s[k] === '') s[k] = structuredClone(DEFAULT_SETTINGS[k]); s.id = 'main'; return s; }
async function seed(remote = false) {
  const cur = DB.data.settings.get('main');
  const s = withDefaults(cur ? { ...cur } : null);
  if (!cur || JSON.stringify(s) !== JSON.stringify(cur)) await DB.put('settings', s, { silent: true, local: true, keepStamp: !!cur });
  if (remote) return; // chế độ bảng tính nguồn: phòng, dịch vụ, tài khoản lấy từ Google Sheet
  if (!DB.list('users').some(u => u.role === 'admin')) {
    const admin = await makeUser({ username: 'admin', name: 'Quản trị viên', role: 'admin', password: ADMIN_DEFAULT_PASS });
    admin.id = 'u-admin'; await DB.put('users', admin, { silent: true, local: true });
  }
  if (!DB.data.products.size) {
    const items = [['Nước suối', 10000], ['Trà xanh', 15000], ['Sting', 15000], ['Pepsi', 15000], ['Mì ly', 15000]];
    for (const [i, [name, price]] of items.entries()) await DB.put('products', { id: 'p' + (i + 1), slot: i + 1, name, price, active: true, sort: i }, { silent: true, local: true });
  }
  if (!DB.data.rooms.size) {
    let i = 0;
    for (const f of [1, 2, 3]) for (const n of [1, 2, 3, 4, 5]) {
      const type = n === 5 ? 'Phòng gia đình' : (n % 2 ? 'Phòng đơn' : 'Phòng đôi');
      const rate = type === 'Phòng đơn' ? 300000 : type === 'Phòng đôi' ? 400000 : 550000;
      await DB.put('rooms', { id: 'r' + f + '0' + n, no: `${f}0${n}`, floor: f, type, rate, hourFirst: Math.round(rate * 0.4 / 10000) * 10000, hourNext: 30000, status: 'clean', sort: i++ }, { silent: true, local: true });
    }
  }
}

/* ---------- Nhật ký (lịch sử) ---------- */
export const ACTIONS = { create: 'Tạo mới', update: 'Cập nhật', delete: 'Xoá', checkin: 'Nhận phòng', checkout: 'Trả phòng', payment: 'Thu tiền', login: 'Đăng nhập', logout: 'Đăng xuất', export: 'Xuất file', handover: 'Giao ca', settings: 'Cài đặt', room: 'Phòng', sync: 'Đồng bộ', restore: 'Khôi phục' };
export async function log(action, entity, summary, extra = {}) {
  const u = DB.user;
  await DB.put('logs', { id: uid(), at: stamp(), user: u?.username || 'system', userName: u?.name || 'Hệ thống', action, entity, summary, ...extra }, { silent: true });
}
const DIFF_FIELDS = { roomNo: 'Phòng', checkIn: 'Nhận phòng', checkOut: 'Trả phòng', checkOutPlan: 'Dự kiến trả', rate: 'Giá', surcharge: 'Phụ thu', discount: 'Giảm giá', status: 'Trạng thái', note: 'Ghi chú', declared: 'Khai báo', type: 'Loại khách', groupName: 'Tên đoàn', roomCharge: 'Tiền phòng' };
export function diffStay(a, b) {
  const out = [];
  for (const k in DIFF_FIELDS) if (JSON.stringify(a?.[k] ?? '') !== JSON.stringify(b?.[k] ?? '')) out.push(`${DIFF_FIELDS[k]}: ${fmtVal(a?.[k])} → ${fmtVal(b?.[k])}`);
  const gn = s => (s?.guests || []).map(g => g.name).join(', ');
  if (gn(a) !== gn(b)) out.push(`Khách: ${gn(a) || '—'} → ${gn(b) || '—'}`);
  const it = s => (s?.items || []).filter(i => i.qty).map(i => `${i.name}×${i.qty}`).join(', ');
  if (it(a) !== it(b)) out.push(`Dịch vụ: ${it(a) || '—'} → ${it(b) || '—'}`);
  return out;
}
const fmtVal = v => v === undefined || v === '' || v === null ? '—' : typeof v === 'boolean' ? (v ? 'Có' : 'Không') : typeof v === 'number' ? money(v) : /^\d{4}-\d\d-\d\dT/.test(v) ? fmtDT(v) : (STATUS[v]?.label || v);

/* ---------- Lượt lưu trú: trạng thái & tính tiền ---------- */
export const STATUS = {
  booked: { label: 'Đặt trước', tone: 'brass' },
  staying: { label: 'Đang ở', tone: 'brand' },
  out: { label: 'Đã trả phòng', tone: 'muted' },
  cancelled: { label: 'Đã huỷ', tone: 'rose' },
};
export function calcStay(s, at = new Date()) {
  const st = DB.settings();
  const ci = parseLocal(s.checkIn) || at;
  const co = parseLocal(s.checkOut) || parseLocal(s.checkOutPlan) || (s.status === 'staying' ? at : ci);
  const ms = Math.max(0, co - ci);
  let nights = Math.max(0, dayDiff(ci, co)), hours = Math.ceil(ms / 36e5), roomCharge = 0;
  if (s.rateType === 'hour') {
    const block = st.hourBlock || 2;
    roomCharge = hours <= 0 ? 0 : (+s.hourFirst || 0) + Math.max(0, hours - block) * (+s.hourNext || 0);
    nights = 0;
  } else {
    nights = Math.max(1, nights);
    roomCharge = nights * (+s.rate || 0);
  }
  if (s.roomChargeManual) roomCharge = +s.roomCharge || 0;
  const itemsTotal = (s.items || []).reduce((t, i) => t + (+i.qty || 0) * (+i.price || 0), 0);
  const total = roomCharge + itemsTotal + (+s.surcharge || 0) - (+s.discount || 0);
  const cash = (s.payments || []).filter(p => p.method === 'cash').reduce((t, p) => t + (+p.amount || 0), 0);
  const transfer = (s.payments || []).filter(p => p.method !== 'cash').reduce((t, p) => t + (+p.amount || 0), 0);
  const paid = cash + transfer;
  // trả phòng trễ so với giờ quy định
  let lateMin = 0;
  if (s.rateType !== 'hour') {
    const [h, m] = (st.checkOutHour || '12:00').split(':').map(Number);
    const ref = new Date(co); ref.setHours(h, m, 0, 0);
    if (dayDiff(ci, co) >= 1 || co > ref) lateMin = Math.max(0, Math.round((co - ref) / 6e4) - (st.lateGraceMin || 0));
  }
  return { nights, hours, roomCharge, itemsTotal, total, cash, transfer, paid, due: total - paid, lateMin };
}
export const isForeign = g => g?.nationality && norm(g.nationality) !== 'viet nam' && norm(g.nationality) !== 'vn';
export function stayAlerts(s) {
  const a = [];
  if (s.status === 'cancelled') return a;
  if (!s.declared && s.status !== 'booked') a.push({ key: 'declare', tone: 'rose', text: 'Chưa khai báo lưu trú' });
  if ((s.guests || []).some(isForeign)) a.push({ key: 'foreign', tone: 'brass', text: 'Có khách nước ngoài' });
  if ((s.guests || []).some(g => !g.idNo || !g.dob)) a.push({ key: 'info', tone: 'amber', text: 'Thiếu CCCD hoặc ngày sinh' });
  if (s.status === 'staying' && s.checkOutPlan && parseLocal(s.checkOutPlan) < new Date()) a.push({ key: 'overdue', tone: 'amber', text: 'Quá giờ trả phòng dự kiến' });
  if (s.status === 'out' && calcStay(s).due > 0) a.push({ key: 'debt', tone: 'rose', text: 'Còn nợ ' + money(calcStay(s).due) + ' đ' });
  return a;
}
export function nextCode(checkIn) {
  const d = parseLocal(checkIn) || new Date();
  const pre = `TN${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}`;
  const n = DB.list('stays', true).filter(s => s.code?.startsWith(pre)).length + 1;
  return `${pre}-${String(n).padStart(3, '0')}`;
}

/* Trạng thái thực tế của phòng */
export function roomState(room, now = new Date()) {
  const stays = DB.list('stays');
  const cur = stays.find(s => s.roomId === room.id && s.status === 'staying');
  if (cur) return { key: (cur.checkOutPlan && parseLocal(cur.checkOutPlan) < now) ? 'overdue' : 'occupied', stay: cur };
  const today = ymd(now);
  const bk = stays.find(s => s.roomId === room.id && s.status === 'booked' && (s.checkIn || '').slice(0, 10) <= today);
  if (room.status === 'maintenance') return { key: 'maintenance' };
  if (room.status === 'dirty') return { key: 'dirty', booking: bk };
  if (bk) return { key: 'reserved', booking: bk };
  return { key: 'vacant' };
}
export const ROOM_STATE = {
  vacant: 'Trống, sẵn sàng', occupied: 'Có khách', overdue: 'Quá giờ trả', dirty: 'Cần dọn', maintenance: 'Bảo trì', reserved: 'Đặt trước hôm nay',
};
export const sortRooms = rs => rs.sort((a, b) => (a.floor - b.floor) || String(a.no).localeCompare(String(b.no), 'vi', { numeric: true }));

/* Khách quen: tìm theo CCCD */
export function findGuestHistory(idNo) {
  if (!idNo) return null;
  const hits = [];
  for (const s of DB.list('stays')) for (const g of s.guests || []) if (g.idNo && g.idNo === idNo) hits.push({ s, g });
  if (!hits.length) return null;
  hits.sort((a, b) => (b.s.checkIn || '').localeCompare(a.s.checkIn || ''));
  return { count: new Set(hits.map(h => h.s.id)).size, last: hits[0] };
}

/* Thu thập toàn bộ dữ liệu để sao lưu */
export function snapshot() {
  const out = { app: 'thaonguyen-hotel', version: VERSION, exportedAt: new Date().toISOString(), data: {} };
  for (const c of COLS) out.data[c] = DB.list(c, true);
  return out;
}
export async function restore(snap) {
  if (snap?.app !== 'thaonguyen-hotel') throw new Error('File không phải bản sao lưu của ứng dụng');
  await DB.wipe();
  for (const c of COLS) for (const r of snap.data[c] || []) await DB.put(c, r, { silent: true, keepStamp: true });
  await seed();
}
