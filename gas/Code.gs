/**
 * THẢO NGUYÊN HOTEL — MÁY CHỦ DỮ LIỆU (Google Apps Script)
 * Google Sheet "Sổ theo dõi khách lưu trú" là NGUỒN DỮ LIỆU DUY NHẤT của ứng dụng.
 *
 * Cách cài (chi tiết trong HUONG-DAN-TRIEN-KHAI):
 *   1. Mở Google Sheet nguồn → Tiện ích mở rộng → Apps Script → xoá mã mẫu → dán toàn bộ file này → Lưu.
 *   2. Chọn hàm "caiDat" trên thanh công cụ → Chạy → cấp quyền (chỉ làm 1 lần).
 *   3. Triển khai → Tùy chọn triển khai mới → Ứng dụng web; Thực thi với tư cách: Tôi; Ai có quyền truy cập: Bất kỳ ai.
 *   4. Sao chép URL kết thúc bằng /exec, dán vào file config.js của ứng dụng.
 * Người dùng vẫn phải đăng nhập bằng tài khoản trong sheet "Tài khoản" mới đọc/ghi được dữ liệu.
 */
const APP = 'thaonguyen-hotel';
const VERSION = '2.0.0';
const TZ = 'Asia/Ho_Chi_Minh';
const BOOK = 'Sổ theo dõi';
const FIRST = 6;          // dòng dữ liệu đầu tiên của sổ
const NCOL = 33;          // A → AG
const SESSION_DAYS = 30;
const LOG_LIMIT = 1500;   // số dòng lịch sử gửi về máy

// Vị trí cột trong sổ (1 = cột A)
const C = { stt: 1, type: 2, name: 3, dob: 4, addr: 5, room: 6, ci: 7, co: 8, nights: 9, roomCharge: 10, p1: 11, sur: 16, total: 17, cash: 18, tr: 19, due: 20, note: 21, staff: 22, disc: 23, decl: 24, status: 25, plan: 26, gender: 27, nat: 28, idType: 29, phone: 30, code: 31, json: 32, id: 33 };
const STATUS_VI = { booked: 'Đặt trước', staying: 'Đang ở', out: 'Đã trả phòng', cancelled: 'Đã huỷ' };

const TABLES = {
  rooms: { sheet: 'Phòng', fields: [['no', 'Số phòng', 's'], ['floor', 'Tầng', 'n'], ['type', 'Loại phòng', 's'], ['rate', 'Giá mỗi đêm', 'n'], ['hourFirst', 'Giá các giờ đầu', 'n'], ['hourNext', 'Giá mỗi giờ tiếp theo', 'n'], ['status', 'Trạng thái', 'e', { clean: 'Sẵn sàng', dirty: 'Cần dọn', maintenance: 'Bảo trì' }], ['note', 'Ghi chú', 's'], ['sort', 'Thứ tự', 'n'], ['id', 'Mã (không sửa)', 's']] },
  products: { sheet: 'Dịch vụ', fields: [['slot', 'Cột trong sổ (1=K … 5=O)', 'n'], ['name', 'Tên mặt hàng', 's'], ['price', 'Đơn giá', 'n'], ['active', 'Đang bán', 'b'], ['sort', 'Thứ tự', 'n'], ['id', 'Mã (không sửa)', 's']] },
  users: { sheet: 'Tài khoản', fields: [['username', 'Tên đăng nhập', 's'], ['name', 'Họ tên', 's'], ['role', 'Vai trò', 'e', { admin: 'Quản trị viên', manager: 'Quản lý', staff: 'Lễ tân' }], ['active', 'Được đăng nhập', 'b'], ['salt', 'salt (không sửa)', 's'], ['passHash', 'Mật khẩu đã mã hoá (không sửa)', 's'], ['id', 'Mã (không sửa)', 's']] },
  shifts: { sheet: 'Giao ca', fields: [['from', 'Từ', 'd'], ['to', 'Đến', 'd'], ['byName', 'Người giao', 's'], ['receiverName', 'Người nhận', 's'], ['checkins', 'Lượt nhận phòng', 'n'], ['checkouts', 'Lượt trả phòng', 'n'], ['occupied', 'Phòng có khách', 'n'], ['cashStart', 'Tiền mặt đầu ca', 'n'], ['cashIn', 'Thu tiền mặt', 'n'], ['transferIn', 'Thu chuyển khoản', 'n'], ['cashExpected', 'Tiền mặt phải có', 'n'], ['cashHanded', 'Tiền mặt bàn giao', 'n'], ['note', 'Ghi chú', 's'], ['by', 'TK người giao', 's'], ['receiver', 'TK người nhận', 's'], ['id', 'Mã', 's']] },
  logs: { sheet: 'Lịch sử', fields: [['at', 'Thời gian', 't'], ['userName', 'Người thực hiện', 's'], ['user', 'Tài khoản', 's'], ['action', 'Thao tác', 's'], ['summary', 'Nội dung', 's'], ['changes', 'Chi tiết thay đổi', 'l'], ['entityId', 'Mã đối tượng', 's'], ['id', 'Mã', 's']] },
};
const SETTINGS_SHEET = 'Cài đặt';

/* ================= Cửa vào ================= */
function doGet() { return out({ ok: true, app: APP, version: VERSION, message: 'Máy chủ dữ liệu Thảo Nguyên Hotel đang hoạt động' }); }

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return out({ ok: false, error: 'Yêu cầu không hợp lệ' }); }
  try {
    switch (req.action) {
      case 'ping': return out({ ok: true, app: APP, version: VERSION });
      case 'login': return out(withLock(() => login(req)));
    }
    const me = auth(req.session);
    if (!me) return out({ ok: false, error: 'AUTH' });
    switch (req.action) {
      case 'rev': return out({ ok: true, rev: rev() });
      case 'pull': return out(withLock(() => ({ ok: true, rev: rev(), data: pullAll(), user: clean(me), sheetUrl: SpreadsheetApp.getActive().getUrl() })));
      case 'push': return out(withLock(() => push(me, req.ops || [])));
      case 'password': return out(withLock(() => changePassword(me, req)));
      case 'logout': PropertiesService.getScriptProperties().deleteProperty('s_' + req.session); return out({ ok: true });
    }
    return out({ ok: false, error: 'Thao tác không được hỗ trợ' });
  } catch (err) {
    return out({ ok: false, error: String((err && err.message) || err) });
  }
}

/** Tự chạy khi ai đó sửa trực tiếp trên bảng tính: báo cho các máy tải lại. */
function onEdit() { bumpRev(); }

/** Chạy 1 lần sau khi dán mã: đặt múi giờ, tạo sheet còn thiếu, kiểm tra tài khoản admin. */
function caiDat() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);
  if (!ss.getSheetByName(BOOK)) throw new Error('Không thấy sheet "' + BOOK + '". Hãy dùng file Excel nguồn đã cung cấp.');
  Object.keys(TABLES).forEach(tableSheet);
  settingsSheet();
  const users = readTable('users');
  if (!users.some(u => u.role === 'admin')) {
    const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    putTable('users', { id: 'u-admin', username: 'admin', name: 'Quản trị viên', role: 'admin', active: true, salt: salt, passHash: hash('Thaonguyen@2026', salt) });
  }
  bumpRev();
  Logger.log('Đã cài đặt xong. Tiếp theo: Triển khai → Tùy chọn triển khai mới → Ứng dụng web.');
}

/* ================= Đăng nhập & phiên ================= */
function login(req) {
  const username = String(req.username || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  const failKey = 'f_' + username;
  const fails = +(cache.get(failKey) || 0);
  if (fails >= 5) return { ok: false, error: 'Nhập sai quá 5 lần — thử lại sau 1 phút' };
  const u = readTable('users').find(x => x.username === username);
  if (!u || !u.active || !u.salt || hash(String(req.password || ''), u.salt) !== u.passHash) {
    cache.put(failKey, String(fails + 1), 60);
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng' };
  }
  cache.remove(failKey);
  const props = PropertiesService.getScriptProperties();
  cleanSessions(props);
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  props.setProperty('s_' + token, JSON.stringify({ uid: u.id, exp: Date.now() + SESSION_DAYS * 864e5 }));
  return { ok: true, session: token, user: clean(u), rev: rev(), data: pullAll(), sheetUrl: SpreadsheetApp.getActive().getUrl() };
}
function auth(token) {
  if (!token) return null;
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty('s_' + token);
  if (!raw) return null;
  const s = JSON.parse(raw);
  if (s.exp < Date.now()) { props.deleteProperty('s_' + token); return null; }
  const u = readTable('users').find(x => x.id === s.uid);
  return u && u.active ? u : null;
}
function cleanSessions(props) {
  const all = props.getProperties(); const now = Date.now();
  Object.keys(all).forEach(k => { if (k.indexOf('s_') === 0) { try { if (JSON.parse(all[k]).exp < now) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); } } });
}
function changePassword(me, req) {
  const u = readTable('users').find(x => x.id === me.id);
  if (hash(String(req.old || ''), u.salt) !== u.passHash) return { ok: false, error: 'Mật khẩu hiện tại không đúng' };
  if (String(req.next || '').length < 6) return { ok: false, error: 'Mật khẩu mới cần ít nhất 6 ký tự' };
  u.salt = Utilities.getUuid().replace(/-/g, '').slice(0, 12); u.passHash = hash(String(req.next), u.salt);
  putTable('users', u); bumpRev();
  return { ok: true };
}
function hash(pass, salt) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '::' + pass + '::thaonguyen', Utilities.Charset.UTF_8);
  return bytes.map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}
function clean(u) { const o = Object.assign({}, u); delete o.salt; delete o.passHash; return o; }

/* ================= Quyền ================= */
function can(me, perm) {
  if (me.role === 'admin') return true;
  const p = (readSettings().perms || {})[me.role] || [];
  return p.indexOf(perm) >= 0;
}
function allowed(me, op) {
  const c = op.col, del = op.op === 'del';
  if (c === 'logs') return true;
  if (c === 'stays') return del ? can(me, 'stay.delete') : (can(me, 'stay.create') || can(me, 'stay.edit') || can(me, 'stay.payment') || can(me, 'stay.editClosed'));
  if (c === 'rooms') return del ? can(me, 'catalog.manage') : (can(me, 'catalog.manage') || can(me, 'room.status'));
  if (c === 'products') return can(me, 'catalog.manage') && !del;
  if (c === 'users') return can(me, 'user.manage') && !(op.rec && op.rec.role === 'admin' && me.role !== 'admin');
  if (c === 'shifts') return can(me, 'shift.handover');
  if (c === 'settings') return me.role === 'admin';
  return false;
}

/* ================= Đọc toàn bộ ================= */
function pullAll() {
  const rooms = readTable('rooms'), products = readTable('products');
  return {
    stays: readStays(rooms, products), rooms: rooms, products: products,
    users: readTable('users').map(clean), shifts: readTable('shifts'), logs: readTable('logs', LOG_LIMIT),
    settings: [Object.assign({ id: 'main' }, readSettings())],
  };
}

/* ================= Ghi ================= */
function push(me, ops) {
  const results = [];
  ops.forEach(op => {
    try {
      if (!allowed(me, op)) { results.push({ ok: false, col: op.col, id: op.id, error: 'Tài khoản không có quyền thực hiện' }); return; }
      if (op.col === 'stays') results.push(Object.assign({ ok: true, col: 'stays' }, op.op === 'del' ? delStay(op.id) : putStay(op.rec)));
      else if (op.col === 'settings') { putSettings(op.rec); results.push({ ok: true, col: 'settings', id: 'main' }); }
      else if (op.col === 'logs') { appendLog(op.rec); results.push({ ok: true, col: 'logs', id: op.rec.id }); }
      else if (op.op === 'del') { delTable(op.col, op.id); results.push({ ok: true, col: op.col, id: op.id }); }
      else {
        const rec = op.rec;
        if (op.col === 'users') { const old = readTable('users').find(x => x.id === rec.id); if (old && !rec.passHash) { rec.salt = old.salt; rec.passHash = old.passHash; } if (old && old.id === 'u-admin') { rec.role = 'admin'; rec.active = true; } }
        putTable(op.col, rec);
        if (op.col === 'products') productHeader(rec);
        results.push({ ok: true, col: op.col, id: rec.id });
      }
    } catch (err) { results.push({ ok: false, col: op.col, id: op.id, error: String(err.message || err) }); }
  });
  return { ok: true, results: results, rev: bumpRev() };
}

/* ================= Sổ theo dõi ⇄ lượt lưu trú ================= */
function book() { return SpreadsheetApp.getActive().getSheetByName(BOOK); }
function readBook(sh) {
  const last = lastDataRow(sh);
  if (last < FIRST) return [];
  return sh.getRange(FIRST, 1, last - FIRST + 1, NCOL).getValues().map((v, i) => ({ row: FIRST + i, v: v }));
}
function lastDataRow(sh) {
  const max = sh.getLastRow(); if (max < FIRST) return FIRST - 1;
  const cols = [C.name, C.room, C.ci, C.code, C.id];
  const vals = sh.getRange(FIRST, 1, max - FIRST + 1, NCOL).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (cols.some(c => vals[i][c - 1] !== '' && vals[i][c - 1] !== null)) return FIRST + i;
  return FIRST - 1;
}
function readStays(rooms, products) {
  const sh = book(); const rows = readBook(sh);
  const byNo = {}; rooms.forEach(r => byNo[String(r.no)] = r);
  const groups = {}, order = [], fixes = [];
  rows.forEach(r => {
    const v = r.v;
    if (![C.name, C.room, C.ci].some(c => v[c - 1] !== '')) return;
    let id = String(v[C.id - 1] || ''), code = String(v[C.code - 1] || '');
    if (!code) { code = 'SO-' + Utilities.getUuid().slice(0, 6).toUpperCase(); fixes.push([r.row, C.code, code]); }
    if (!id) { id = 'sh-' + code; fixes.push([r.row, C.id, id]); }
    v[C.code - 1] = code; v[C.id - 1] = id;
    if (!groups[id]) { groups[id] = []; order.push(id); }
    groups[id].push(v);
  });
  fixes.forEach(f => sh.getRange(f[0], f[1]).setValue(f[2]));
  return order.map(id => rowsToStay(id, groups[id], byNo, products));
}
function rowsToStay(id, rows, byNo, products) {
  const f = rows[0];
  let base = {}; try { base = JSON.parse(f[C.json - 1] || '{}'); } catch (e) { base = {}; }
  const s = Object.assign({}, base);
  s.id = id; s.code = String(f[C.code - 1]);
  s.type = /đoàn/i.test(String(f[C.type - 1])) ? 'doan' : 'le';
  s.groupName = s.type === 'doan' ? (base.groupName || '') : '';
  s.roomNo = String(f[C.room - 1]).trim();
  const room = byNo[s.roomNo];
  if (room) { s.roomId = room.id; s.roomType = base.roomType || room.type; if (base.rate === undefined) { s.rate = room.rate; s.hourFirst = room.hourFirst; s.hourNext = room.hourNext; } }
  else if (!base.roomNo || base.roomNo !== s.roomNo) s.roomId = '';
  s.checkIn = dt(f[C.ci - 1]); s.checkOut = dt(f[C.co - 1]);
  s.checkOutPlan = dt(f[C.plan - 1]) || base.checkOutPlan || '';
  const st = String(f[C.status - 1] || '');
  s.status = Object.keys(STATUS_VI).find(k => STATUS_VI[k].toLowerCase() === st.toLowerCase()) || (s.checkOut ? 'out' : 'staying');
  s.declared = /^(đã|có|x|yes|true)/i.test(String(f[C.decl - 1]).trim());
  s.note = String(f[C.note - 1] || ''); s.discount = num(f[C.disc - 1]); s.surcharge = num(f[C.sur - 1]);
  s.rateType = base.rateType || 'night'; s.items = base.items || []; s.payments = base.payments || [];
  s.guests = rows.map((r, i) => {
    const bg = (base.guests || [])[i] || {}; const nm = splitName(r[C.name - 1]);
    return Object.assign({}, bg, {
      id: bg.id || (id + '-g' + i), name: nm.name, idNo: nm.idNo, dob: d(r[C.dob - 1]), address: String(r[C.addr - 1] || ''),
      gender: String(r[C.gender - 1] || ''), nationality: String(r[C.nat - 1] || '') || 'Việt Nam',
      idType: String(r[C.idType - 1] || '') || (nm.idNo && /^\d{12}$/.test(nm.idNo) ? 'CCCD' : (bg.idType || 'CCCD')), phone: String(r[C.phone - 1] || ''),
    });
  });
  s._sheet = { roomCharge: num(f[C.roomCharge - 1]), items: [0, 1, 2, 3, 4].map(k => num(f[C.p1 - 1 + k])), cash: num(f[C.cash - 1]), transfer: num(f[C.tr - 1]) };
  return s;
}
function putStay(rec) {
  const sh = book(); let rows = readBook(sh);
  const mine = rows.filter(r => r.v[C.id - 1] === rec.id).map(r => r.row);
  if (rows.some(r => r.v[C.code - 1] === rec.code && r.v[C.id - 1] !== rec.id)) rec.code = newCode(rows, rec.code);
  const vals = stayToRows(rec); const n = vals.length;
  let start;
  const contiguous = mine.length && mine[mine.length - 1] - mine[0] === mine.length - 1;
  if (contiguous) {
    start = mine[0];
    if (n > mine.length) sh.insertRowsAfter(start + mine.length - 1, n - mine.length);
    if (n < mine.length) sh.deleteRows(start + n, mine.length - n);
  } else {
    mine.slice().reverse().forEach(r => sh.deleteRow(r));
    start = lastDataRow(sh) + 1;
    const need = start + n - 1 - sh.getMaxRows();
    if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
  }
  writeRows(sh, start, vals);
  return { id: rec.id, code: rec.code };
}
function delStay(id) {
  const sh = book();
  readBook(sh).filter(r => r.v[C.id - 1] === id).map(r => r.row).reverse().forEach(r => sh.deleteRow(r));
  return { id: id };
}
function newCode(rows, code) {
  const pre = String(code || 'TN').replace(/-\d+$/, '');
  let n = 0; rows.forEach(r => { const m = String(r.v[C.code - 1]).match(new RegExp('^' + pre + '-(\\d+)$')); if (m) n = Math.max(n, +m[1]); });
  return pre + '-' + String(n + 1).padStart(3, '0');
}
function stayToRows(rec) {
  const o = rec._out || {};
  const guests = rec.guests && rec.guests.length ? rec.guests : [{ name: '' }];
  const json = Object.assign({}, rec); delete json._out; delete json._sheet;
  const mz = x => (+x ? +x : '');
  return guests.map((g, i) => {
    const v = new Array(NCOL).fill('');
    v[C.stt - 1] = '=IF(C{r}="","",ROW()-' + (FIRST - 1) + ')';
    v[C.type - 1] = rec.type === 'doan' ? 'Đoàn khách' : 'Khách lẻ';
    v[C.name - 1] = String(g.name || '') + (g.idNo ? '\n' + g.idNo : '');
    v[C.dob - 1] = serial(g.dob); v[C.addr - 1] = g.address || '';
    v[C.room - 1] = rec.roomNo || ''; v[C.ci - 1] = serial(rec.checkIn); v[C.co - 1] = serial(rec.checkOut);
    v[C.nights - 1] = '=IF(OR(G{r}="",H{r}=""),"",MAX(0,INT(H{r})-INT(G{r})))';
    v[C.total - 1] = '=IF(C{r}="","",SUM(J{r}:P{r})-N(W{r}))';
    v[C.due - 1] = '=IF(C{r}="","",Q{r}-SUM(R{r}:S{r}))';
    if (i === 0) {
      v[C.roomCharge - 1] = mz(o.roomCharge);
      for (let k = 0; k < 5; k++) v[C.p1 - 1 + k] = mz((o.items || [])[k]);
      v[C.sur - 1] = mz(rec.surcharge); v[C.cash - 1] = mz(o.cash); v[C.tr - 1] = mz(o.transfer); v[C.disc - 1] = mz(rec.discount);
      v[C.note - 1] = rec.note || ''; v[C.staff - 1] = o.staff || rec.createdBy || '';
      v[C.json - 1] = JSON.stringify(json);
    }
    v[C.decl - 1] = rec.declared ? 'Đã khai báo' : 'Chưa';
    v[C.status - 1] = STATUS_VI[rec.status] || '';
    v[C.plan - 1] = serial(rec.checkOutPlan);
    v[C.gender - 1] = g.gender || ''; v[C.nat - 1] = g.nationality || 'Việt Nam'; v[C.idType - 1] = g.idType || ''; v[C.phone - 1] = g.phone || '';
    v[C.code - 1] = rec.code || ''; v[C.id - 1] = rec.id;
    return v;
  });
}
function writeRows(sh, start, vals) {
  const rows = vals.map((v, i) => v.map(x => typeof x === 'string' && x.charAt(0) === '=' ? x.replace(/\{r\}/g, start + i) : x));
  sh.getRange(start, 1, rows.length, NCOL).setValues(rows);
  const n = rows.length;
  sh.getRange(start, C.ci, n, 2).setNumberFormat('dd/mm/yyyy hh:mm');
  sh.getRange(start, C.plan, n, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  sh.getRange(start, C.dob, n, 1).setNumberFormat('dd/mm/yyyy');
  sh.getRange(start, C.roomCharge, n, 11).setNumberFormat('#,##0;[Red]-#,##0;-');
  sh.getRange(start, C.disc, n, 1).setNumberFormat('#,##0;[Red]-#,##0;-');
  sh.getRange(start, C.name, n, 1).setWrap(true);
}

/* ================= Bảng phụ ================= */
function tableSheet(name) {
  const t = TABLES[name]; const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(t.sheet);
  if (!sh) { sh = ss.insertSheet(t.sheet); sh.getRange(1, 1, 1, t.fields.length).setValues([t.fields.map(f => f[1])]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function readTable(name, limit) {
  const t = TABLES[name]; const sh = tableSheet(name);
  const last = sh.getLastRow(); if (last < 2) return [];
  const from = limit ? Math.max(2, last - limit + 1) : 2;
  const vals = sh.getRange(from, 1, last - from + 1, t.fields.length).getValues();
  const idx = t.fields.findIndex(f => f[0] === 'id');
  const out = [];
  vals.forEach((r, i) => {
    if (!r.some(x => x !== '' && x !== null)) return;
    if (!r[idx]) { r[idx] = name.slice(0, 1) + '-' + Utilities.getUuid().slice(0, 8); sh.getRange(from + i, idx + 1).setValue(r[idx]); }
    const o = {}; t.fields.forEach((f, k) => o[f[0]] = fromCell(f, r[k])); out.push(o);
  });
  return out;
}
function findRow(name, id) {
  const t = TABLES[name]; const sh = tableSheet(name); const last = sh.getLastRow(); if (last < 2) return -1;
  const idx = t.fields.findIndex(f => f[0] === 'id') + 1;
  const ids = sh.getRange(2, idx, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}
function putTable(name, rec) {
  const t = TABLES[name]; const sh = tableSheet(name);
  const row = t.fields.map(f => toCell(f, rec[f[0]]));
  let at = findRow(name, rec.id);
  if (at > 0) sh.getRange(at, 1, 1, row.length).setValues([row]); else { sh.appendRow(row); at = sh.getLastRow(); }
  dateFormats(t, sh, at);
}
function dateFormats(t, sh, at) {
  t.fields.forEach((f, k) => { if (f[2] === 'd' || f[2] === 't') sh.getRange(at, k + 1).setNumberFormat(f[2] === 't' ? 'dd/mm/yyyy hh:mm:ss' : 'dd/mm/yyyy hh:mm'); });
}
function delTable(name, id) { const at = findRow(name, id); if (at > 0) tableSheet(name).deleteRow(at); }
function appendLog(rec) { const t = TABLES.logs; const sh = tableSheet('logs'); sh.appendRow(t.fields.map(f => toCell(f, rec[f[0]]))); dateFormats(t, sh, sh.getLastRow()); }
function productHeader(p) { if (p.slot >= 1 && p.slot <= 5) book().getRange(5, C.p1 + p.slot - 1).setValue(String(p.name || '').toUpperCase()); }

function fromCell(f, x) {
  switch (f[2]) {
    case 'n': return num(x);
    case 'b': return x === true || /^(có|co|x|true|1|yes)$/i.test(String(x).trim());
    case 'e': { const s = String(x).trim(); return Object.keys(f[3]).find(k => f[3][k].toLowerCase() === s.toLowerCase() || k === s) || s; }
    case 'd': return dt(x);
    case 't': return dts(x);
    case 'l': return String(x || '') ? String(x).split('\n') : [];
    default: return x === null ? '' : String(x);
  }
}
function toCell(f, x) {
  switch (f[2]) {
    case 'n': return x === '' || x === undefined || x === null ? '' : +x || 0;
    case 'b': return x ? 'Có' : 'Không';
    case 'e': return f[3][x] || x || '';
    case 'd': return serial(x);
    case 't': return serial(x, true);
    case 'l': return (x || []).join('\n');
    default: return x === undefined || x === null ? '' : String(x);
  }
}

/* ================= Cài đặt ================= */
function settingsSheet() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) { sh = ss.insertSheet(SETTINGS_SHEET); sh.getRange(1, 1, 1, 3).setValues([['Khoá', 'Giá trị', 'Ghi chú']]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function readSettings() {
  const sh = settingsSheet(); const last = sh.getLastRow(); const o = {};
  if (last < 2) return o;
  sh.getRange(2, 1, last - 1, 2).getValues().forEach(r => { if (!r[0]) return; let v = r[1]; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { } } o[r[0]] = v; });
  return o;
}
function putSettings(rec) {
  const sh = settingsSheet(); const last = sh.getLastRow();
  const keys = last >= 2 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => r[0]) : [];
  Object.keys(rec).forEach(k => {
    if (['id', 'updatedAt', 'updatedBy', 'createdAt', 'createdBy'].indexOf(k) >= 0) return;
    const val = typeof rec[k] === 'string' ? rec[k] : JSON.stringify(rec[k]);
    const i = keys.indexOf(k);
    if (i >= 0) sh.getRange(i + 2, 2).setValue(val); else { sh.appendRow([k, val, '']); keys.push(k); }
  });
}

/* ================= Tiện ích ================= */
function withLock(fn) { const l = LockService.getScriptLock(); l.waitLock(25000); try { return fn(); } finally { l.releaseLock(); } }
function rev() { return +(PropertiesService.getScriptProperties().getProperty('rev') || 1); }
function bumpRev() { const p = PropertiesService.getScriptProperties(); const r = rev() + 1; p.setProperty('rev', String(r)); return r; }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function num(x) { if (typeof x === 'number') return x; const s = String(x || '').replace(/[^\d-]/g, ''); return s ? +s || 0 : 0; }
function pad(n) { return String(n).padStart(2, '0'); }
/* ngày giờ: lưu số sê-ri của bảng tính (không lệch múi giờ) */
function serial(s, withSec) {
  if (!s) return '';
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return '';
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), withSec ? +(m[6] || 0) : 0) / 864e5 + 25569;
}
function parts(x) {
  if (x === '' || x === null || x === undefined) return null;
  if (Object.prototype.toString.call(x) === '[object Date]') {
    const s = Utilities.formatDate(x, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd-HH-mm-ss').split('-');
    return s.map(Number);
  }
  if (typeof x === 'number') { const d = new Date(Math.round((x - 25569) * 864e5)); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()]; }
  const m = String(x).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) return [+m[3], +m[2], +m[1], +(m[4] || 0), +(m[5] || 0), 0];
  const m2 = String(x).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m2) return [+m2[1], +m2[2], +m2[3], +(m2[4] || 0), +(m2[5] || 0), +(m2[6] || 0)];
  return null;
}
function dt(x) { const p = parts(x); return p ? p[0] + '-' + pad(p[1]) + '-' + pad(p[2]) + 'T' + pad(p[3]) + ':' + pad(p[4]) : ''; }
function dts(x) { const p = parts(x); return p ? p[0] + '-' + pad(p[1]) + '-' + pad(p[2]) + 'T' + pad(p[3]) + ':' + pad(p[4]) + ':' + pad(p[5]) : ''; }
function d(x) { const p = parts(x); return p ? p[0] + '-' + pad(p[1]) + '-' + pad(p[2]) : ''; }
function splitName(x) {
  const s = String(x || '').trim();
  const lines = s.split(/\n/).map(t => t.trim()).filter(Boolean);
  if (lines.length > 1) return { name: lines[0].toUpperCase(), idNo: lines.slice(1).join(' ').replace(/^(cccd|cmnd|hc|hộ chiếu)[:\s-]*/i, '').trim() };
  const m = s.match(/(\d{9,12})/);
  if (m) return { name: s.replace(m[1], '').replace(/[-–,:;|]+\s*$/, '').replace(/(cccd|cmnd)[:\s]*$/i, '').trim().toUpperCase(), idNo: m[1] };
  return { name: s.toUpperCase(), idNo: '' };
}
