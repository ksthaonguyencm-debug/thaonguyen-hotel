/* Các màn hình: Tổng quan, Sơ đồ phòng, Lưu trú, Báo cáo, Giao ca, Lịch sử, Thêm */
import { DB, can, esc, money, ymd, toLocal, parseLocal, fmtDT, fmtDate, fmtTime, addDays, calcStay, STATUS, stayAlerts, roomState, ROOM_STATE, sortRooms, ROLES, ACTIONS, log, norm, uid, monthKey, pad, initial, isRemote } from './core.js';
import { icon, sheet, toast, confirmBox, emptyState, pill, $, $$, App, bindMoney, moneyVal } from './ui.js';
import { stayCard, openStay, openStayForm, openCheckout, guestNames, stayTitle } from './stays.js';

const W = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const greet = () => { const h = new Date().getHours(); return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'; };
const inDay = (s, day) => (s || '').slice(0, 10) === day;
const ex = () => import('./export.js');

/* Biểu đồ cột SVG gọn nhẹ */
function barChart(data, { h = 160, fmt = money, label = '' } = {}) {
  const max = Math.max(1, ...data.map(d => d.v)); const w = 100 / data.length;
  const ticks = [0, .5, 1].map(t => max * t);
  return `<figure class="chart" role="img" aria-label="${esc(label)}"><div class="chart__plot" style="height:${h}px">
    ${ticks.map(t => `<span class="chart__grid" style="bottom:${t / max * 100}%"><i>${fmt(t)}</i></span>`).join('')}
    <div class="chart__bars">${data.map(d => `<span class="chart__bar ${d.hi ? 'hi' : ''}" style="height:${Math.max(d.v ? 2 : 0, d.v / max * 100)}%" title="${esc(d.l)}: ${fmt(d.v)}"><em>${d.v ? fmt(d.v) : ''}</em></span>`).join('')}</div></div>
    <div class="chart__x">${data.map((d, i) => `<span style="width:${w}%">${data.length > 16 && i % 2 ? '' : esc(d.s)}</span>`).join('')}</div></figure>`;
}
const kShort = v => v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.', ',') + 'tr' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : String(Math.round(v));

/* ---------- Tổng quan ---------- */
export function dashboard(el) {
  const now = new Date(); const today = ymd(now);
  const stays = DB.list('stays'); const rooms = sortRooms(DB.list('rooms'));
  const states = rooms.map(r => ({ r, ...roomState(r, now) }));
  const staying = stays.filter(s => s.status === 'staying');
  const guestsIn = staying.reduce((t, s) => t + (s.guests?.length || 0), 0);
  const ciToday = stays.filter(s => ['staying', 'out'].includes(s.status) && inDay(s.checkIn, today));
  const coToday = staying.filter(s => inDay(s.checkOutPlan, today));
  const outToday = stays.filter(s => s.status === 'out' && inDay(s.checkOut, today));
  const pays = stays.flatMap(s => (s.payments || []).map(p => ({ ...p, s })));
  const paidToday = pays.filter(p => inDay(p.at, today));
  const cashToday = paidToday.filter(p => p.method === 'cash').reduce((t, p) => t + p.amount, 0);
  const trToday = paidToday.filter(p => p.method !== 'cash').reduce((t, p) => t + p.amount, 0);
  const dueAll = stays.filter(s => ['staying', 'out'].includes(s.status)).reduce((t, s) => t + Math.max(0, calcStay(s).due), 0);
  const occ = states.filter(x => x.stay).length;
  const alerts = stays.filter(s => s.status !== 'cancelled' && (s.status === 'staying' || s.status === 'booked' || (s.checkOut || '') >= ymd(addDays(now, -30))))
    .flatMap(s => stayAlerts(s).filter(a => a.key !== 'foreign').map(a => ({ ...a, s })));
  const order = { declare: 0, overdue: 1, debt: 2, info: 3 };
  alerts.sort((a, b) => order[a.key] - order[b.key]);
  const dirty = states.filter(x => x.key === 'dirty');
  const foreign = staying.filter(s => stayAlerts(s).some(a => a.key === 'foreign'));
  const upcoming = stays.filter(s => s.status === 'booked').sort((a, b) => a.checkIn.localeCompare(b.checkIn)).slice(0, 6);
  const u = DB.user;

  let chart = '';
  if (can('report.view')) {
    const days = [...Array(14)].map((_, i) => addDays(now, i - 13));
    const data = days.map(d => { const k = ymd(d); return { l: fmtDate(k), s: String(d.getDate()), v: pays.filter(p => inDay(p.at, k)).reduce((t, p) => t + p.amount, 0), hi: k === today }; });
    chart = `<section class="panel"><header class="panel__h"><h2>Tiền đã thu 14 ngày qua</h2><a href="#/reports" class="link">Báo cáo chi tiết</a></header>${barChart(data, { fmt: kShort, label: 'Tiền đã thu theo ngày' })}</section>`;
  }
  el.innerHTML = `
  ${!isRemote() && u.role === 'admin' ? `<a class="banner" href="#/settings">${icon('cloud')}<span><b>Chưa kết nối bảng tính nguồn</b>Dữ liệu đang chỉ lưu trên máy này. Kết nối Google Sheet để bảng tính là nguồn dữ liệu chung cho mọi máy.</span>${icon('chevR')}</a>` : ''}
  <section class="today">
    <div class="today__hello"><p>${greet()}, ${esc(/^quản trị/i.test(u.name) ? u.name : u.name.split(' ').pop())}</p><h1>${W[now.getDay()]}, ${fmtDate(today)}</h1></div>
    <div class="today__occ">
      <div class="occ-head"><b>${occ}<small>/${rooms.length}</small></b><span>phòng có khách · ${guestsIn} khách đang lưu trú</span></div>
      <a class="occ-strip" href="#/rooms" aria-label="Xem sơ đồ phòng">${states.map(x => `<i class="st-${x.key}" title="Phòng ${esc(x.r.no)}: ${ROOM_STATE[x.key]}"></i>`).join('')}</a>
      <div class="legend">${['occupied', 'vacant', 'dirty', 'reserved', 'maintenance'].map(k => { const n = states.filter(x => x.key === k || (k === 'occupied' && x.key === 'overdue')).length; return n ? `<span><i class="st-${k}"></i>${ROOM_STATE[k]} ${n}</span>` : ''; }).join('')}</div>
    </div>
  </section>
  <div class="tiles">
    <a class="tile" href="#/stays?f=today"><span>${icon('key')}</span><b>${ciToday.length}</b><small>Nhận phòng hôm nay</small></a>
    <a class="tile" href="#/stays?f=staying"><span>${icon('door')}</span><b>${coToday.length}<em> / ${outToday.length} đã trả</em></b><small>Dự kiến trả phòng hôm nay</small></a>
    ${can('report.view') ? `<div class="tile"><span>${icon('wallet')}</span><b>${money(cashToday + trToday)}</b><small>Đã thu hôm nay · TM ${kShort(cashToday)} · CK ${kShort(trToday)}</small></div>
    <a class="tile ${dueAll ? 'tile--warn' : ''}" href="#/stays?f=debt"><span>${icon('receipt')}</span><b>${money(dueAll)}</b><small>Còn phải thu</small></a>` : ''}
  </div>
  <div class="cols">
    <section class="panel">
      <header class="panel__h"><h2>Cần xử lý</h2>${alerts.length ? `<span class="count">${alerts.length}</span>` : ''}</header>
      ${alerts.length || dirty.length ? `<ul class="todo">
        ${dirty.length ? `<li><a href="#/rooms?f=dirty" class="todo__i">${icon('broom', 't-amber')}<span><b>${dirty.length} phòng cần dọn</b><small>${dirty.map(x => esc(x.r.no)).join(', ')}</small></span>${icon('chevR')}</a></li>` : ''}
        ${alerts.slice(0, 8).map(a => `<li><button class="todo__i" data-stay="${a.s.id}">${icon(a.key === 'declare' ? 'shield' : a.key === 'overdue' ? 'clock' : a.key === 'debt' ? 'wallet' : 'alert', 't-' + a.tone)}<span><b>${esc(a.text)}</b><small>Phòng ${esc(a.s.roomNo)} · ${esc(stayTitle(a.s))}</small></span>${icon('chevR')}</button></li>`).join('')}
        ${alerts.length > 8 ? `<li><a class="link" href="#/stays?f=alert">Xem tất cả ${alerts.length} việc</a></li>` : ''}
      </ul>` : emptyState('check', 'Mọi thứ đã ổn', 'Không có lượt nào chưa khai báo, quá giờ hay còn nợ.')}
    </section>
    <section class="panel">
      <header class="panel__h"><h2>Đặt phòng sắp tới</h2>${can('stay.create') ? `<button class="btn btn--soft btn--sm" data-new-booking>${icon('plus')} Đặt phòng</button>` : ''}</header>
      ${upcoming.length ? `<div class="list">${upcoming.map(stayCard).join('')}</div>` : emptyState('calendar', 'Chưa có đặt phòng', 'Khách gọi đặt trước? Tạo lượt đặt để giữ phòng.')}
      ${foreign.length ? `<p class="note-line">${icon('globe', 't-brass')} ${foreign.length} phòng có khách nước ngoài đang lưu trú — nhớ khai báo tạm trú.</p>` : ''}
    </section>
  </div>
  ${chart}`;
  el.querySelector('[data-new-booking]')?.addEventListener('click', () => openStayForm(null, { status: 'booked' }));
}

/* ---------- Sơ đồ phòng (thẻ chìa khoá) ---------- */
export function rooms(el, q) {
  const f = q.get('f') || 'all';
  const all = sortRooms(DB.list('rooms')).map(r => ({ r, ...roomState(r) }));
  const match = x => f === 'all' || x.key === f || (f === 'occupied' && x.key === 'overdue');
  const floors = [...new Set(all.map(x => x.r.floor))];
  const chips = [['all', 'Tất cả', all.length], ...['vacant', 'occupied', 'dirty', 'reserved', 'maintenance'].map(k => [k, ROOM_STATE[k], all.filter(x => x.key === k || (k === 'occupied' && x.key === 'overdue')).length])];
  el.innerHTML = `
  <div class="toolbar"><div class="chips" role="tablist">${chips.map(([k, l, n]) => `<a role="tab" href="#/rooms?f=${k}" class="chip ${f === k ? 'on' : ''}" aria-selected="${f === k}">${k !== 'all' ? `<i class="dot st-${k}"></i>` : ''}${l}<b>${n}</b></a>`).join('')}</div></div>
  ${all.length ? floors.map(fl => { const xs = all.filter(x => x.r.floor === fl && match(x)); return xs.length ? `<section class="floor"><h2 class="floor__h">Tầng ${esc(fl)}</h2><div class="fobs">${xs.map(fob).join('')}</div></section>` : ''; }).join('') || emptyState('door', 'Không có phòng ở trạng thái này') : emptyState('door', 'Chưa có phòng', 'Vào Cài đặt → Phòng và giá để thêm phòng.', can('catalog.manage') ? '<a class="btn btn--brand" href="#/settings">Mở cài đặt</a>' : '')}`;
  el.onclick = e => { const b = e.target.closest('[data-room]'); if (b) roomActions(b.dataset.room); };
}
function fob(x) {
  const s = x.stay || x.booking; const c = x.stay ? calcStay(x.stay) : null;
  const sub = x.stay ? `${esc((x.stay.guests?.[0]?.name || '').split(' ').slice(-2).join(' '))}${x.stay.guests?.length > 1 ? ` +${x.stay.guests.length - 1}` : ''}` : x.booking ? `Đặt: ${esc((x.booking.guests?.[0]?.name || '').split(' ').pop())} ${fmtTime(x.booking.checkIn)}` : esc(x.r.type);
  return `<button class="fob fob--${x.key}" data-room="${x.r.id}" aria-label="Phòng ${esc(x.r.no)}, ${ROOM_STATE[x.key]}">
    <span class="fob__no">${esc(x.r.no)}</span><span class="fob__type">${sub}</span>
    <span class="fob__st">${x.stay ? `${x.key === 'overdue' ? 'Quá giờ · ' : ''}đến ${fmtTime(x.stay.checkOutPlan) || '—'}${c.due > 0 ? ` · nợ ${kShort(c.due)}` : ''}` : ROOM_STATE[x.key]}</span>
    ${x.stay && !x.stay.declared ? '<span class="fob__flag" title="Chưa khai báo lưu trú"></span>' : ''}
  </button>`;
}
function roomActions(id) {
  const r = DB.get('rooms', id); const x = roomState(r);
  if (x.stay) return openStay(x.stay.id);
  const acts = [];
  if (can('stay.create') && x.key !== 'maintenance') acts.push(['checkin', 'key', 'Nhận phòng', 'brand']);
  if (x.booking) acts.push(['booking', 'calendar', `Mở lượt đặt — ${esc(guestNames(x.booking))}`, 'soft']);
  if (can('stay.create')) acts.push(['book', 'calendar', 'Đặt phòng trước', 'soft']);
  if (can('room.status')) {
    if (x.key === 'dirty') acts.unshift(['clean', 'broom', 'Đã dọn xong', 'brand']);
    if (x.key === 'maintenance') acts.unshift(['clean', 'check', 'Hoàn tất bảo trì', 'brand']);
    else acts.push(['maint', 'wrench', 'Chuyển sang bảo trì', 'ghost']);
    if (x.key === 'vacant') acts.push(['dirty', 'broom', 'Đánh dấu cần dọn', 'ghost']);
  }
  const sh = sheet({
    title: `Phòng ${r.no}`, sub: `${esc(r.type)} · ${money(r.rate)} đ/đêm · ${ROOM_STATE[x.key]}`, size: 'sm',
    body: `<div class="action-list">${acts.map(([k, ic, l, t]) => `<button class="btn btn--${t} btn--block btn--lg" data-k="${k}">${icon(ic)} ${l}</button>`).join('')}</div>${r.note ? `<p class="note">${esc(r.note)}</p>` : ''}`,
    onMount: el => el.addEventListener('click', async e => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; sh.close();
      if (k === 'checkin') openStayForm(null, { roomId: r.id });
      if (k === 'book') openStayForm(null, { roomId: r.id, status: 'booked' });
      if (k === 'booking') openStay(x.booking.id);
      if (['clean', 'maint', 'dirty'].includes(k)) { r.status = k === 'clean' ? 'clean' : k === 'maint' ? 'maintenance' : 'dirty'; await DB.put('rooms', r); await log('room', 'room', `Phòng ${r.no}: ${k === 'clean' ? 'sẵn sàng' : k === 'maint' ? 'bảo trì' : 'cần dọn'}`); toast(`Phòng ${r.no} đã cập nhật`); App.refresh(); }
    }),
  });
}

/* ---------- Danh sách lưu trú ---------- */
const listState = { f: 'staying', month: ymd().slice(0, 7), from: ymd(addDays(new Date(), -6)), to: ymd(), q: '', limit: 60 };
export function stays(el, q) {
  if (q.get('f')) listState.f = q.get('f');
  if (q.get('q') !== null) listState.q = q.get('q');
  const L = listState;
  const filters = [['staying', 'Đang ở'], ['today', 'Hôm nay'], ['booked', 'Đặt trước'], ['month', 'Theo tháng'], ['range', 'Khoảng ngày'], ['alert', 'Cần xử lý'], ['debt', 'Còn nợ'], ['all', 'Tất cả']];
  el.innerHTML = `
  <div class="toolbar toolbar--stack">
    <label class="search">${icon('search')}<input type="search" id="st-q" placeholder="Tìm tên, CCCD, số phòng, SĐT…" value="${esc(L.q)}" autocomplete="off"></label>
    <div class="chips">${filters.map(([k, l]) => `<button class="chip ${L.f === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <div class="row-gap" id="st-range"></div>
  </div>
  <div id="st-sum" class="list-sum"></div>
  <div id="st-list"></div>`;
  const renderRange = () => {
    $('#st-range', el).innerHTML = L.f === 'month' ? `<label class="field field--inline"><span>Tháng</span><input class="inp" type="month" id="st-m" value="${L.month}"></label>` :
      L.f === 'range' ? `<label class="field field--inline"><span>Từ</span><input class="inp" type="date" id="st-from" value="${L.from}"></label><label class="field field--inline"><span>Đến</span><input class="inp" type="date" id="st-to" value="${L.to}"></label>` : '';
  };
  const pick = () => {
    const today = ymd(); let xs = DB.list('stays');
    const k = norm(L.q);
    if (k) xs = xs.filter(s => norm([s.code, s.roomNo, s.groupName, s.note, ...(s.guests || []).flatMap(g => [g.name, g.idNo, g.phone])].join(' ')).includes(k));
    else xs = xs.filter(s => ({
      staying: s.status === 'staying', booked: s.status === 'booked',
      today: inDay(s.checkIn, today) || inDay(s.checkOut, today) || (s.status === 'staying' && inDay(s.checkOutPlan, today)),
      month: monthKey(s.checkIn) === L.month, range: (s.checkIn || '').slice(0, 10) >= L.from && (s.checkIn || '').slice(0, 10) <= L.to,
      alert: stayAlerts(s).some(a => a.key !== 'foreign'), debt: s.status !== 'cancelled' && s.status !== 'booked' && calcStay(s).due > 0, all: true,
    })[L.f]);
    return xs.sort((a, b) => L.f === 'booked' ? a.checkIn.localeCompare(b.checkIn) : (b.checkIn || '').localeCompare(a.checkIn || ''));
  };
  const render = () => {
    const xs = pick();
    const tot = xs.filter(s => s.status !== 'cancelled').reduce((t, s) => { const c = calcStay(s); t.total += c.total; t.due += Math.max(0, c.due); t.g += s.guests?.length || 0; return t; }, { total: 0, due: 0, g: 0 });
    $('#st-sum', el).innerHTML = `<span><b>${xs.length}</b> lượt · <b>${tot.g}</b> khách</span>${can('report.view') ? `<span>Tổng <b>${money(tot.total)}</b> · còn <b class="${tot.due ? 't-rose' : ''}">${money(tot.due)}</b></span>` : ''}
      ${can('export') && xs.length ? `<span class="list-sum__act"><button class="btn btn--ghost btn--sm" data-x="xlsx">${icon('excel')} Excel</button><button class="btn btn--ghost btn--sm" data-x="pdf">${icon('pdf')} PDF</button></span>` : ''}`;
    const shown = xs.slice(0, L.limit);
    $('#st-list', el).innerHTML = xs.length ? `
      <div class="list list--cards">${shown.map(stayCard).join('')}</div>
      <table class="tbl"><thead><tr><th>Phòng</th><th>Khách</th><th>Nhận phòng</th><th>Trả phòng</th><th class="n">Tổng</th><th class="n">Còn lại</th><th>Tình trạng</th></tr></thead><tbody>
      ${shown.map(s => { const c = calcStay(s); const al = stayAlerts(s); return `<tr data-stay="${s.id}" tabindex="0"><td><span class="fob-mini fob-mini--${s.status}">${esc(s.roomNo)}</span></td><td><b>${esc(stayTitle(s))}</b><small>${esc((s.guests || []).map(g => g.idNo).filter(Boolean).join(', ') || '— chưa có số giấy tờ')}</small></td><td>${fmtDT(s.checkIn)}</td><td>${s.checkOut ? fmtDT(s.checkOut) : `<span class="muted">${fmtDT(s.checkOutPlan)}</span>`}</td><td class="n">${money(c.total)}</td><td class="n ${c.due > 0 ? 't-rose' : ''}">${money(c.due)}</td><td><div class="pills">${pill(STATUS[s.status].label, STATUS[s.status].tone)}${al.slice(0, 2).map(a => pill(a.text, a.tone)).join('')}</div></td></tr>`; }).join('')}</tbody></table>
      ${xs.length > L.limit ? `<button class="btn btn--soft btn--block" id="st-more">Xem thêm ${Math.min(60, xs.length - L.limit)} lượt</button>` : ''}`
      : emptyState('users', L.q ? 'Không tìm thấy khách phù hợp' : 'Chưa có lượt lưu trú', L.q ? 'Thử tìm bằng số phòng, 4 số cuối CCCD hoặc tên không dấu.' : 'Bấm “Nhận phòng” để ghi lượt khách đầu tiên.', can('stay.create') && !L.q ? `<button class="btn btn--brand" data-newstay>${icon('plus')} Nhận phòng</button>` : '');
    $('#st-more', el)?.addEventListener('click', () => { L.limit += 60; render(); });
    $('[data-newstay]', el)?.addEventListener('click', () => openStayForm());
  };
  renderRange(); render();
  $('#st-q', el).addEventListener('input', e => { L.q = e.target.value; L.limit = 60; render(); });
  el.addEventListener('click', async e => {
    const c = e.target.closest('[data-f]'); if (c) { L.f = c.dataset.f; L.q = ''; $('#st-q', el).value = ''; L.limit = 60; $$('.chip', el).forEach(x => x.classList.toggle('on', x === c)); renderRange(); render(); return; }
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x) { const xs = pick(); const m = await ex(); const label = L.f === 'month' ? `Tháng ${L.month.slice(5)}/${L.month.slice(0, 4)}` : L.f === 'range' ? `${fmtDate(L.from)} - ${fmtDate(L.to)}` : filters.find(f => f[0] === L.f)[1] + ' ' + fmtDate(ymd()); const t = `${DB.settings().bookTitle} — ${label.toUpperCase()}`; x === 'xlsx' ? m.exportBookExcel(xs, { title: t, period: label }) : m.exportBookPDF(xs, { title: t, period: label }); }
  });
  el.addEventListener('change', e => { if (e.target.id === 'st-m') L.month = e.target.value; if (e.target.id === 'st-from') L.from = e.target.value; if (e.target.id === 'st-to') L.to = e.target.value; render(); });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr[data-stay]')) openStay(e.target.dataset.stay); });
}

/* ---------- Báo cáo ---------- */
const rep = { mode: 'month', month: ymd().slice(0, 7), from: ymd().slice(0, 8) + '01', to: ymd() };
export function reports(el) {
  if (!can('report.view')) return el.innerHTML = emptyState('lock', 'Bạn chưa được cấp quyền xem báo cáo', 'Liên hệ quản trị viên để được cấp quyền.');
  const R = rep;
  const range = () => R.mode === 'month' ? [R.month + '-01', ymd(new Date(+R.month.slice(0, 4), +R.month.slice(5), 0))] : [R.from, R.to];
  const [a, b] = range();
  const period = R.mode === 'month' ? `Tháng ${R.month.slice(5)}/${R.month.slice(0, 4)}` : `${fmtDate(a)} - ${fmtDate(b)}`;
  const xs = DB.list('stays').filter(s => s.status !== 'cancelled' && s.status !== 'booked' && (s.checkIn || '').slice(0, 10) >= a && (s.checkIn || '').slice(0, 10) <= b);
  const t = { guests: 0, nights: 0, room: 0, items: 0, sur: 0, disc: 0, total: 0, cash: 0, tr: 0, due: 0, und: 0, foreign: 0 };
  const byRoom = {}, byProd = {}, byStaff = {};
  for (const s of xs) {
    const c = calcStay(s); t.guests += s.guests?.length || 0; t.nights += c.nights; t.room += c.roomCharge; t.items += c.itemsTotal; t.sur += +s.surcharge || 0; t.disc += +s.discount || 0; t.total += c.total; t.cash += c.cash; t.tr += c.transfer; t.due += c.due; if (!s.declared) t.und++;
    t.foreign += (s.guests || []).filter(g => g.nationality && norm(g.nationality) !== 'viet nam').length;
    (byRoom[s.roomNo] ||= { n: 0, v: 0, nights: 0 }); byRoom[s.roomNo].n++; byRoom[s.roomNo].v += c.total; byRoom[s.roomNo].nights += c.nights;
    for (const i of s.items || []) if (i.qty) { (byProd[i.name] ||= { q: 0, v: 0 }); byProd[i.name].q += i.qty; byProd[i.name].v += i.qty * i.price; }
    (byStaff[s.createdBy || '—'] ||= { n: 0, v: 0 }); byStaff[s.createdBy || '—'].n++; byStaff[s.createdBy || '—'].v += c.total;
  }
  const days = []; for (let d = parseLocal(a + 'T00:00'); ymd(d) <= b && days.length < 62; d = addDays(d, 1)) days.push(ymd(d));
  const roomsN = DB.list('rooms').length || 1;
  const occData = days.map(k => ({ k, n: DB.list('stays').filter(s => ['staying', 'out'].includes(s.status) && (s.checkIn || '').slice(0, 10) <= k && ((s.checkOut || s.checkOutPlan || '9999').slice(0, 10) > k || (s.status === 'staying' && k <= ymd()))).length }));
  const past = occData.filter(d => d.k <= ymd()); const avgOcc = past.length ? Math.round(past.reduce((t2, d) => t2 + d.n, 0) / past.length / roomsN * 100) : 0;
  const users = Object.fromEntries(DB.list('users').map(u => [u.username, u.name]));
  el.innerHTML = `
  <div class="toolbar toolbar--stack">
    <div class="seg seg--sm" id="rp-mode"><button class="${R.mode === 'month' ? 'on' : ''}" data-v="month">Theo tháng</button><button class="${R.mode === 'range' ? 'on' : ''}" data-v="range">Khoảng ngày</button></div>
    <div class="row-gap">${R.mode === 'month' ? `<label class="field field--inline"><span>Tháng</span><input class="inp" type="month" id="rp-m" value="${R.month}"></label>` : `<label class="field field--inline"><span>Từ</span><input class="inp" type="date" id="rp-a" value="${R.from}"></label><label class="field field--inline"><span>Đến</span><input class="inp" type="date" id="rp-b" value="${R.to}"></label>`}
    ${can('export') ? `<span class="spacer"></span><button class="btn btn--brand btn--sm" data-x="xlsx">${icon('excel')} Xuất Excel sổ</button><button class="btn btn--soft btn--sm" data-x="pdf">${icon('pdf')} PDF</button><button class="btn btn--soft btn--sm" data-x="print">${icon('print')} In</button>` : ''}</div>
  </div>
  <section class="ledger">
    <header><h2>Tổng hợp tình hình khách lưu trú</h2><p>${period} · ${xs.length} lượt phòng · công suất bình quân ${avgOcc}%</p></header>
    <dl class="ledger__grid">
      <div><dt>Lượt khách</dt><dd>${t.guests}</dd></div><div><dt>Số đêm lưu trú</dt><dd>${t.nights}</dd></div><div><dt>Khách nước ngoài</dt><dd>${t.foreign}</dd></div><div class="${t.und ? 'warn' : ''}"><dt>Lượt chưa khai báo</dt><dd>${t.und}</dd></div>
      <div><dt>Tiền phòng</dt><dd>${money(t.room)}</dd></div><div><dt>Nước, mì, dịch vụ</dt><dd>${money(t.items)}</dd></div><div><dt>Phụ thu</dt><dd>${money(t.sur)}</dd></div><div><dt>Giảm giá</dt><dd>${money(t.disc)}</dd></div>
      <div class="big"><dt>Tổng phải thu</dt><dd>${money(t.total)}</dd></div><div><dt>Tiền mặt</dt><dd>${money(t.cash)}</dd></div><div><dt>Chuyển khoản</dt><dd>${money(t.tr)}</dd></div><div class="big ${t.due > 0 ? 'warn' : ''}"><dt>Còn phải thu</dt><dd>${money(t.due)}</dd></div>
    </dl>
  </section>
  <section class="panel"><header class="panel__h"><h2>Phải thu theo ngày nhận phòng</h2></header>${barChart(days.map(k => ({ l: fmtDate(k), s: k.slice(8), v: xs.filter(s => inDay(s.checkIn, k)).reduce((t2, s) => t2 + calcStay(s).total, 0) })), { fmt: kShort, label: 'Phải thu theo ngày' })}</section>
  <section class="panel"><header class="panel__h"><h2>Số phòng có khách mỗi đêm</h2><span class="muted small">trên ${roomsN} phòng</span></header>${barChart(occData.map(d => ({ l: fmtDate(d.k), s: d.k.slice(8), v: d.n })), { fmt: v => String(Math.round(v)), h: 120, label: 'Số phòng có khách' })}</section>
  <div class="cols">
    <section class="panel"><header class="panel__h"><h2>Theo phòng</h2></header><table class="tbl tbl--plain"><thead><tr><th>Phòng</th><th class="n">Lượt</th><th class="n">Đêm</th><th class="n">Phải thu</th></tr></thead><tbody>${Object.entries(byRoom).sort((x, y) => y[1].v - x[1].v).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.n}</td><td class="n">${v.nights}</td><td class="n">${money(v.v)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Chưa có số liệu</td></tr>'}</tbody></table></section>
    <section class="panel"><header class="panel__h"><h2>Nước, mì, dịch vụ</h2></header><table class="tbl tbl--plain"><thead><tr><th>Mặt hàng</th><th class="n">SL</th><th class="n">Thành tiền</th></tr></thead><tbody>${Object.entries(byProd).sort((x, y) => y[1].v - x[1].v).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.q}</td><td class="n">${money(v.v)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Chưa bán mặt hàng nào</td></tr>'}</tbody></table>
    <h3 class="h-sec">Theo người nhận phòng</h3><table class="tbl tbl--plain"><tbody>${Object.entries(byStaff).map(([k, v]) => `<tr><td>${esc(users[k] || k)}</td><td class="n">${v.n} lượt</td><td class="n">${money(v.v)}</td></tr>`).join('') || '<tr><td class="muted">—</td></tr>'}</tbody></table></section>
  </div>`;
  el.onclick = async e => {
    const m = e.target.closest('#rp-mode button'); if (m) { R.mode = m.dataset.v; return reports(el); }
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    const mod = await ex(); const title = `${DB.settings().bookTitle} ${R.mode === 'month' ? 'THÁNG ' + R.month.slice(5) + '/' + R.month.slice(0, 4) : 'TỪ ' + fmtDate(a) + ' ĐẾN ' + fmtDate(b)}`;
    if (x === 'xlsx') mod.exportBookExcel(xs, { title, period }); if (x === 'pdf') mod.exportBookPDF(xs, { title, period }); if (x === 'print') mod.printBook(xs, { title, period });
  };
  el.onchange = e => { if (e.target.id === 'rp-m') R.month = e.target.value; if (e.target.id === 'rp-a') R.from = e.target.value; if (e.target.id === 'rp-b') R.to = e.target.value; reports(el); };
}

/* ---------- Giao ca ---------- */
export function shift(el) {
  const shifts = DB.list('shifts').sort((a, b) => b.to.localeCompare(a.to));
  const last = shifts[0];
  const from = last?.to || ymd() + 'T00:00'; const to = toLocal();
  const stays = DB.list('stays');
  const pays = stays.flatMap(s => (s.payments || []).filter(p => p.at > from && p.at <= to).map(p => ({ ...p, s })));
  const cashIn = pays.filter(p => p.method === 'cash').reduce((t, p) => t + p.amount, 0);
  const transferIn = pays.filter(p => p.method !== 'cash').reduce((t, p) => t + p.amount, 0);
  const checkins = stays.filter(s => ['staying', 'out'].includes(s.status) && s.checkIn > from && s.checkIn <= to).length;
  const checkouts = stays.filter(s => s.status === 'out' && s.checkOut > from && s.checkOut <= to).length;
  const occupied = stays.filter(s => s.status === 'staying').length;
  const cashStart = last?.cashHanded || 0;
  const users = DB.list('users').filter(u => u.active && u.id !== DB.user.id);
  el.innerHTML = `
  <div class="cols cols--shift">
  <section class="panel">
    <header class="panel__h"><h2>Ca hiện tại</h2><span class="muted small">từ ${fmtDT(from)}</span></header>
    <dl class="ledger__grid ledger__grid--3">
      <div><dt>Nhận phòng</dt><dd>${checkins}</dd></div><div><dt>Trả phòng</dt><dd>${checkouts}</dd></div><div><dt>Phòng đang có khách</dt><dd>${occupied}</dd></div>
      <div><dt>Tiền mặt đầu ca</dt><dd>${money(cashStart)}</dd></div><div><dt>Thu tiền mặt</dt><dd>${money(cashIn)}</dd></div><div><dt>Thu chuyển khoản</dt><dd>${money(transferIn)}</dd></div>
      <div class="big"><dt>Tiền mặt phải có</dt><dd>${money(cashStart + cashIn)}</dd></div>
    </dl>
    ${pays.length ? `<details class="disclose"><summary>${pays.length} khoản thu trong ca</summary><ul class="mini-list">${pays.map(p => `<li><span>${fmtTime(p.at)} · P${esc(p.s.roomNo)} · ${p.method === 'cash' ? 'TM' : 'CK'} · ${esc(p.byName || p.by)}</span><b>${money(p.amount)}</b></li>`).join('')}</ul></details>` : ''}
    ${can('shift.handover') ? `<form class="form" id="sh-form">
      <div class="grid g2">
        <label class="field"><span>Người nhận ca</span><select class="inp" id="sh-r"><option value="">— Chọn —</option>${users.map(u => `<option value="${u.username}">${esc(u.name)}</option>`).join('')}<option value="__other">Người khác…</option></select></label>
        <label class="field"><span>Tiền mặt thực tế bàn giao</span><input class="inp" id="sh-cash" inputmode="numeric" data-money value="${cashStart + cashIn}"></label>
      </div>
      <p class="diff" id="sh-diff"></p>
      <label class="field"><span>Ghi chú giao ca</span><textarea class="inp" id="sh-note" rows="3" placeholder="Phòng cần lưu ý, khách hẹn trả trễ, đồ thất lạc…"></textarea></label>
      <button class="btn btn--brand btn--lg" type="submit">${icon('swap')} Giao ca</button>
    </form>` : ''}
  </section>
  <section class="panel"><header class="panel__h"><h2>Các ca trước</h2></header>
    ${shifts.length ? `<ul class="todo">${shifts.slice(0, 40).map(s => `<li><button class="todo__i" data-shift="${s.id}">${icon('swap')}<span><b>${esc(s.byName)} → ${esc(s.receiverName || '—')}</b><small>${fmtDT(s.to)} · bàn giao ${money(s.cashHanded)} đ${s.cashHanded !== s.cashExpected ? ` · <span class="t-rose">lệch ${money(s.cashHanded - s.cashExpected)}</span>` : ''}</small></span>${icon('chevR')}</button></li>`).join('')}</ul>` : emptyState('swap', 'Chưa có ca nào được giao', 'Cuối ca, kiểm đếm tiền mặt rồi bấm “Giao ca” để lưu biên bản.')}
  </section></div>`;
  bindMoney(el);
  const diff = () => { const i = $('#sh-cash', el); if (!i) return; const d = moneyVal(i) - (cashStart + cashIn); $('#sh-diff', el).innerHTML = d ? `<span class="t-rose">${icon('alert')} Chênh lệch ${d > 0 ? '+' : ''}${money(d)} đ so với sổ</span>` : `<span class="t-sage">${icon('check')} Khớp với sổ</span>`; };
  diff(); $('#sh-cash', el)?.addEventListener('input', diff);
  $('#sh-form', el)?.addEventListener('submit', async e => {
    e.preventDefault();
    let rv = $('#sh-r', el).value, rn = users.find(u => u.username === rv)?.name || '';
    if (rv === '__other') { rn = await confirmBox({ title: 'Người nhận ca', input: { label: 'Họ tên' }, ok: 'Tiếp tục' }); if (!rn) return; rv = ''; }
    if (!rn && !(await confirmBox({ title: 'Chưa chọn người nhận ca', text: 'Vẫn lưu biên bản giao ca?', ok: 'Lưu' }))) return;
    const rec = { id: uid(), from, to: toLocal(), by: DB.user.username, byName: DB.user.name, receiver: rv, receiverName: rn, checkins, checkouts, occupied, cashStart, cashIn, transferIn, cashExpected: cashStart + cashIn, cashHanded: moneyVal($('#sh-cash', el)), note: $('#sh-note', el).value.trim() };
    await DB.put('shifts', rec); await log('handover', 'shift', `Giao ca cho ${rn || '—'}: tiền mặt ${money(rec.cashHanded)} đ${rec.cashHanded !== rec.cashExpected ? ` (lệch ${money(rec.cashHanded - rec.cashExpected)})` : ''}`);
    toast('Đã lưu biên bản giao ca'); App.refresh(); openShift(rec.id);
  });
  el.onclick = e => { const b = e.target.closest('[data-shift]'); if (b) openShift(b.dataset.shift); };
}
function openShift(id) {
  const s = DB.get('shifts', id);
  import('./export.js').then(m => {
    const sh = sheet({ title: 'Biên bản giao ca', sub: fmtDT(s.to), size: 'sm', body: `<div class="doc-preview">${m.shiftHTML(s)}</div>`,
      foot: can('export') ? `<button class="btn btn--soft" id="sp-pdf">${icon('pdf')} Tải PDF</button><button class="btn btn--brand" id="sp-print">${icon('print')} In</button>` : '',
      onMount: el => { $('#sp-pdf', el)?.addEventListener('click', () => m.shiftPDF(s)); $('#sp-print', el)?.addEventListener('click', () => { sh.close(); m.printShift(s); }); } });
  });
}

/* ---------- Lịch sử thao tác ---------- */
const hs = { q: '', user: '', action: '', limit: 100 };
export function history(el) {
  if (!can('log.view')) return el.innerHTML = emptyState('lock', 'Bạn chưa được cấp quyền xem lịch sử', 'Liên hệ quản trị viên để được cấp quyền.');
  const users = DB.list('users');
  el.innerHTML = `<div class="toolbar toolbar--stack">
    <label class="search">${icon('search')}<input type="search" id="h-q" placeholder="Tìm trong lịch sử: số phòng, tên khách, mã lượt…" value="${esc(hs.q)}"></label>
    <div class="row-gap"><select class="inp inp--sm" id="h-u"><option value="">Tất cả người dùng</option>${users.map(u => `<option value="${u.username}" ${hs.user === u.username ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
    <select class="inp inp--sm" id="h-a"><option value="">Mọi thao tác</option>${Object.entries(ACTIONS).map(([k, v]) => `<option value="${k}" ${hs.action === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    ${can('export') ? `<span class="spacer"></span><button class="btn btn--soft btn--sm" id="h-x">${icon('excel')} Xuất Excel</button>` : ''}</div></div><div id="h-list"></div>`;
  const pick = () => { const k = norm(hs.q); return DB.list('logs').filter(l => (!hs.user || l.user === hs.user) && (!hs.action || l.action === hs.action) && (!k || norm(l.summary + ' ' + (l.changes || []).join(' ')).includes(k))).sort((a, b) => b.at.localeCompare(a.at)); };
  const render = () => {
    const xs = pick(); let day = '';
    $('#h-list', el).innerHTML = xs.length ? `<ol class="timeline timeline--full">${xs.slice(0, hs.limit).map(l => { const d = new Date(l.at); const dk = d.toLocaleDateString('vi-VN'); const head = dk !== day ? (day = dk, `<li class="timeline__day">${W[d.getDay()]}, ${dk}</li>`) : ''; return head + `<li class="act-${l.action}"><span class="timeline__t">${pad(d.getHours())}:${pad(d.getMinutes())}</span><div><b>${esc(l.summary)}</b><small>${esc(l.userName)} · ${ACTIONS[l.action] || l.action}</small>${(l.changes || []).length ? `<ul>${l.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}${l.entityId && DB.get('stays', l.entityId) ? `<button class="link" data-stay="${l.entityId}">Mở lượt lưu trú</button>` : ''}</div></li>`; }).join('')}</ol>${xs.length > hs.limit ? `<button class="btn btn--soft btn--block" id="h-more">Xem thêm</button>` : ''}` : emptyState('clock', 'Chưa có thao tác phù hợp');
    $('#h-more', el)?.addEventListener('click', () => { hs.limit += 100; render(); });
  };
  render();
  $('#h-q', el).oninput = e => { hs.q = e.target.value; render(); };
  $('#h-u', el).onchange = e => { hs.user = e.target.value; render(); };
  $('#h-a', el).onchange = e => { hs.action = e.target.value; render(); };
  $('#h-x', el)?.addEventListener('click', async () => (await ex()).exportLogsExcel(pick()));
}

/* ---------- Thêm (điện thoại) ---------- */
export function more(el) {
  const u = DB.user;
  const links = [['reports', 'chart', 'Báo cáo, xuất sổ', 'report.view'], ['shift', 'swap', 'Giao ca'], ['history', 'clock', 'Lịch sử thao tác', 'log.view'], ['settings', 'gear', 'Cài đặt và tuỳ biến']].filter(x => !x[3] || can(x[3]));
  el.innerHTML = `<section class="me"><span class="avatar avatar--lg">${esc(initial(u.name))}</span><div><b>${esc(u.name)}</b><small>${ROLES[u.role]} · @${esc(u.username)}</small></div></section>
    <nav class="menu">${links.map(([k, ic, l]) => `<a href="#/${k}">${icon(ic)}<span>${l}</span>${icon('chevR')}</a>`).join('')}</nav>
    <nav class="menu"><button data-theme-cycle>${icon('moon')}<span>Giao diện: <b id="theme-name"></b></span>${icon('chevR')}</button>
    <button data-install hidden>${icon('install')}<span>Cài ứng dụng lên màn hình chính</span>${icon('chevR')}</button>
    <button data-lock>${icon('lock')}<span>Khoá màn hình</span>${icon('chevR')}</button>
    <button data-logout class="t-rose">${icon('logout')}<span>Đăng xuất</span></button></nav>`;
}
