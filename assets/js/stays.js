/* Lượt lưu trú: biểu mẫu nhận phòng, chi tiết, thu tiền, trả phòng */
import { DB, can, uid, esc, money, num, toLocal, parseLocal, fmtDT, fmtDate, addDays, ymd, calcStay, STATUS, stayAlerts, nextCode, log, diffStay, roomState, sortRooms, checkIdNo, findGuestHistory, isForeign, norm, ROOM_STATE , initial } from './core.js';
import { icon, sheet, toast, confirmBox, bindMoney, moneyVal, pill, $, $$, App } from './ui.js';

const ID_TYPES = ['CCCD', 'Hộ chiếu', 'CMND', 'Giấy tờ khác'];
const blankGuest = () => ({ id: uid(), name: '', idType: 'CCCD', idNo: '', dob: '', gender: '', nationality: 'Việt Nam', address: '', phone: '' });

export const roomOf = s => DB.get('rooms', s.roomId);
export const guestNames = s => (s.guests || []).map(g => g.name).filter(Boolean).join(', ') || 'Chưa có tên khách';
export const stayTitle = s => s.type === 'doan' && s.groupName ? s.groupName : guestNames(s);

/* ---------- Thẻ hiển thị ---------- */
export function stayCard(s) {
  const c = calcStay(s); const st = STATUS[s.status];
  const al = stayAlerts(s);
  return `<button class="stay-card" data-stay="${s.id}">
    <span class="fob-mini fob-mini--${s.status}">${esc(s.roomNo || '—')}</span>
    <span class="stay-card__main">
      <span class="stay-card__title">${esc(stayTitle(s))}</span>
      <span class="stay-card__meta">${s.type === 'doan' ? `${(s.guests || []).length} khách · ` : ''}${fmtDT(s.checkIn)} → ${s.checkOut ? fmtDT(s.checkOut) : (s.checkOutPlan ? fmtDT(s.checkOutPlan) : '…')}</span>
      <span class="stay-card__tags">${pill(st.label, st.tone)}${al.slice(0, 2).map(a => pill(a.text, a.tone)).join('')}</span>
    </span>
    <span class="stay-card__money"><b>${money(c.total)}</b>${c.due > 0 && s.status !== 'cancelled' ? `<small class="t-rose">Còn ${money(c.due)}</small>` : `<small class="t-sage">${c.total ? 'Đã đủ' : ''}</small>`}</span>
  </button>`;
}

/* ---------- Biểu mẫu nhận phòng / sửa ---------- */
export function openStayForm(stay = null, opts = {}) {
  const st = DB.settings();
  const isNew = !stay;
  const now = new Date();
  const d = stay ? structuredClone(stay) : {
    type: 'le', groupName: '', status: opts.status || 'staying', roomId: opts.roomId || '', checkIn: toLocal(now),
    checkOutPlan: (() => { const x = addDays(now, 1); const [h, m] = st.checkOutHour.split(':'); x.setHours(+h, +m, 0, 0); return toLocal(x); })(),
    rateType: 'night', rate: 0, hourFirst: 0, hourNext: 0, guests: [blankGuest()], items: [], surcharge: 0, surchargeNote: '', discount: 0, payments: [], declared: false, note: '',
  };
  if (opts.status === 'booked' && isNew) { const x = addDays(now, 1); const [h, m] = st.checkInHour.split(':'); x.setHours(+h, +m, 0, 0); d.checkIn = toLocal(x); const y = addDays(x, 1); const [h2, m2] = st.checkOutHour.split(':'); y.setHours(+h2, +m2, 0, 0); d.checkOutPlan = toLocal(y); }
  const products = DB.list('products').filter(p => p.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  // giữ dịch vụ cũ + bổ sung dịch vụ mới
  for (const p of products) if (!d.items.find(i => i.productId === p.id)) d.items.push({ productId: p.id, name: p.name, price: p.price, qty: 0 });
  if (isNew && d.roomId) applyRoom(d, d.roomId);
  const rooms = sortRooms(DB.list('rooms'));
  const priceLock = !can('stay.price');

  const roomOpts = rooms.map(r => { const rs = roomState(r); const busy = rs.stay && rs.stay.id !== d.id; return `<option value="${r.id}" ${r.id === d.roomId ? 'selected' : ''}>${esc(r.no)} · ${esc(r.type)} · ${busy ? 'Có khách' : ROOM_STATE[rs.key]}</option>`; }).join('');

  const body = `<form class="form" id="stay-form" novalidate>
    ${isNew ? `<div class="seg" role="tablist" data-seg="status">
      <button type="button" class="${d.status === 'staying' ? 'on' : ''}" data-v="staying">${icon('key')} Nhận phòng ngay</button>
      <button type="button" class="${d.status === 'booked' ? 'on' : ''}" data-v="booked">${icon('calendar')} Đặt phòng trước</button></div>` : ''}
    <fieldset class="fs"><legend>Phòng và thời gian</legend>
      <div class="grid g2">
        <label class="field"><span>Số phòng *</span><select class="inp" data-f="roomId" required><option value="">Chọn phòng…</option>${roomOpts}</select></label>
        <label class="field"><span>Đối tượng</span><select class="inp" data-f="type"><option value="le" ${d.type === 'le' ? 'selected' : ''}>Khách lẻ</option><option value="doan" ${d.type === 'doan' ? 'selected' : ''}>Đoàn khách</option></select></label>
        <label class="field ${d.type === 'doan' ? '' : 'hide'}" data-show="doan" style="grid-column:1/-1"><span>Tên đoàn / công ty</span><input class="inp" data-f="groupName" value="${esc(d.groupName)}" placeholder="Ví dụ: Đoàn Công ty ABC"></label>
        <label class="field"><span>${d.status === 'booked' ? 'Dự kiến nhận phòng' : 'Ngày, giờ nhận phòng'} *</span><input class="inp" type="datetime-local" data-f="checkIn" value="${d.checkIn}"></label>
        <label class="field"><span>Dự kiến trả phòng</span><input class="inp" type="datetime-local" data-f="checkOutPlan" value="${d.checkOutPlan || ''}"></label>
        ${d.status === 'out' ? `<label class="field"><span>Ngày, giờ trả phòng thực tế</span><input class="inp" type="datetime-local" data-f="checkOut" value="${d.checkOut || ''}"></label>` : ''}
      </div>
      <div class="room-warn" id="room-warn" hidden></div>
    </fieldset>

    <fieldset class="fs"><legend>Khách lưu trú <small class="muted" id="g-count"></small></legend>
      <div id="guests"></div>
      <button type="button" class="btn btn--soft btn--block" data-act="add-guest">${icon('plus')} Thêm khách cùng phòng</button>
    </fieldset>

    <fieldset class="fs"><legend>Giá phòng</legend>
      <div class="seg seg--sm" data-seg="rateType"><button type="button" class="${d.rateType !== 'hour' ? 'on' : ''}" data-v="night">Theo đêm</button><button type="button" class="${d.rateType === 'hour' ? 'on' : ''}" data-v="hour">Theo giờ</button></div>
      <div class="grid g3">
        <label class="field" data-rt="night"><span>Giá mỗi đêm</span><input class="inp" inputmode="numeric" data-money data-f="rate" value="${d.rate || ''}" ${priceLock ? 'readonly' : ''}></label>
        <label class="field" data-rt="hour"><span>${st.hourBlock || 2} giờ đầu</span><input class="inp" inputmode="numeric" data-money data-f="hourFirst" value="${d.hourFirst || ''}" ${priceLock ? 'readonly' : ''}></label>
        <label class="field" data-rt="hour"><span>Mỗi giờ tiếp theo</span><input class="inp" inputmode="numeric" data-money data-f="hourNext" value="${d.hourNext || ''}" ${priceLock ? 'readonly' : ''}></label>
      </div>
      ${can('stay.price') ? `<label class="check"><input type="checkbox" data-f="roomChargeManual" ${d.roomChargeManual ? 'checked' : ''}><span>Nhập tiền phòng thủ công (giá thoả thuận)</span></label>
      <label class="field ${d.roomChargeManual ? '' : 'hide'}" id="rc-manual"><span>Tiền phòng thoả thuận</span><input class="inp" inputmode="numeric" data-money data-f="roomCharge" value="${d.roomCharge || ''}"></label>` : ''}
    </fieldset>

    <fieldset class="fs"><legend>Nước, mì và dịch vụ</legend>
      <div class="steppers">${d.items.map((it, i) => `<div class="stepper"><span><b>${esc(it.name)}</b><small>${money(it.price)} đ</small></span>
        <div class="stepper__ctl"><button type="button" class="icon-btn" data-step="${i}" data-d="-1" aria-label="Bớt">${icon('minus')}</button><input class="inp inp--qty" inputmode="numeric" data-item="${i}" value="${it.qty || 0}" aria-label="Số lượng ${esc(it.name)}"><button type="button" class="icon-btn" data-step="${i}" data-d="1" aria-label="Thêm">${icon('plus')}</button></div></div>`).join('')}</div>
      <div class="grid g2">
        <label class="field"><span>Phụ thu / dịch vụ khác</span><input class="inp" inputmode="numeric" data-money data-f="surcharge" value="${d.surcharge || ''}"></label>
        <label class="field"><span>Nội dung phụ thu</span><input class="inp" data-f="surchargeNote" value="${esc(d.surchargeNote || '')}" placeholder="Giặt ủi, thêm người, trả trễ…"></label>
        ${can('stay.price') ? `<label class="field"><span>Giảm giá</span><input class="inp" inputmode="numeric" data-money data-f="discount" value="${d.discount || ''}"></label>` : ''}
      </div>
    </fieldset>

    ${can('stay.payment') ? `<fieldset class="fs"><legend>${d.status === 'booked' ? 'Tiền cọc' : 'Thanh toán'}</legend>
      <div id="pays"></div>
      <div class="pay-add"><select class="inp" id="pay-m"><option value="cash">Tiền mặt</option><option value="transfer">Chuyển khoản</option></select><input class="inp" id="pay-a" inputmode="numeric" data-money placeholder="Số tiền"><button type="button" class="btn btn--soft" data-act="add-pay">${icon('plus')} Ghi nhận</button></div>
    </fieldset>` : ''}

    <fieldset class="fs"><legend>Khai báo và ghi chú</legend>
      <label class="switch"><input type="checkbox" data-f="declared" ${d.declared ? 'checked' : ''}><span class="switch__ui"></span><span><b>Đã khai báo lưu trú</b><small>Đánh dấu sau khi khai báo trên hệ thống của cơ quan công an</small></span></label>
      <label class="field"><span>Ghi chú</span><textarea class="inp" rows="2" data-f="note" placeholder="Yêu cầu của khách, biển số xe, lưu ý giao ca…">${esc(d.note || '')}</textarea></label>
    </fieldset>
  </form>`;

  const foot = `<div class="sum-bar" id="sum-bar"></div><button class="btn btn--brand btn--lg" id="stay-save">${icon('check')} ${isNew ? (d.status === 'booked' ? 'Lưu đặt phòng' : 'Nhận phòng') : 'Lưu thay đổi'}</button>`;

  const sh = sheet({
    title: isNew ? (d.status === 'booked' ? 'Đặt phòng' : 'Nhận phòng') : `Sửa lượt ${stay.code || ''}`,
    sub: isNew ? 'Nhập thông tin từng khách; tiền phòng và số đêm tự tính' : esc(stayTitle(stay)),
    size: 'lg', body, foot,
    onMount: (el) => {
      const form = $('#stay-form', el);
      bindMoney(el);
      const read = () => {
        $$('[data-f]', form).forEach(i => { const k = i.dataset.f; if (i.type === 'checkbox') d[k] = i.checked; else if (i.hasAttribute('data-money')) d[k] = moneyVal(i); else d[k] = i.value; });
        $$('.guest', form).forEach(g => { const gg = d.guests[+g.dataset.i]; $$('[data-g]', g).forEach(i => gg[i.dataset.g] = i.dataset.g === 'dob' ? dobIso(i.value) : i.value.trim()); });
        $$('[data-item]', form).forEach(i => d.items[+i.dataset.item].qty = Math.max(0, num(i.value)));
      };
      const renderGuests = () => {
        $('#guests', el).innerHTML = d.guests.map((g, i) => guestBlock(g, i, d.guests.length)).join('');
        $('#g-count', el).textContent = `(${d.guests.length})`;
        $$('.guest', el).forEach(checkGuest);
      };
      const renderPays = () => {
        const p = $('#pays', el); if (!p) return;
        p.innerHTML = d.payments.length ? d.payments.map((x, i) => `<div class="pay-row">${icon(x.method === 'cash' ? 'cash' : 'bank')}<span>${x.method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}<small>${fmtDT(x.at)} · ${esc(x.byName || x.by || '')}</small></span><b>${money(x.amount)}</b>${can('stay.price') || !x.saved ? `<button type="button" class="icon-btn" data-delpay="${i}" aria-label="Xoá khoản thu">${icon('x')}</button>` : ''}</div>`).join('') : '<p class="muted small">Chưa ghi nhận khoản thu nào.</p>';
      };
      const summary = () => {
        read();
        const c = calcStay(d);
        $('#sum-bar', el).innerHTML = `<span><small>${d.rateType === 'hour' ? `${c.hours} giờ` : `${c.nights} đêm`} · Tổng</small><b>${money(c.total)}</b></span><span><small>Đã thu</small><b>${money(c.paid)}</b></span><span class="${c.due > 0 ? 't-rose' : 't-sage'}"><small>Còn lại</small><b>${money(c.due)}</b></span>`;
        $$('[data-rt]', el).forEach(x => x.classList.toggle('hide', x.dataset.rt !== (d.rateType === 'hour' ? 'hour' : 'night')));
        $$('[data-show="doan"]', el).forEach(x => x.classList.toggle('hide', d.type !== 'doan'));
        $('#rc-manual', el)?.classList.toggle('hide', !d.roomChargeManual);
        // cảnh báo phòng
        const w = $('#room-warn', el); const r = DB.get('rooms', d.roomId);
        let msg = '';
        if (r) { const rs = roomState(r); if (rs.stay && rs.stay.id !== d.id && d.status === 'staying') msg = `Phòng ${r.no} đang có khách (${esc(guestNames(rs.stay))}). Chọn phòng khác hoặc trả phòng trước.`; else if (rs.key === 'dirty' && d.status === 'staying' && isNew) msg = `Phòng ${r.no} đang chờ dọn.`; else if (rs.key === 'maintenance') msg = `Phòng ${r.no} đang bảo trì.`; }
        if (d.checkOutPlan && d.checkIn && d.checkOutPlan <= d.checkIn) msg += (msg ? '<br>' : '') + 'Giờ trả phòng dự kiến phải sau giờ nhận phòng.';
        w.innerHTML = msg ? icon('alert') + `<span>${msg}</span>` : ''; w.hidden = !msg;
      };
      const checkGuest = g => {
        const i = +g.dataset.i; const gg = d.guests[i]; const hint = $('.guest__hint', g);
        let h = '';
        if (gg.idNo) {
          const v = checkIdNo(gg.idNo, gg.idType);
          if (!v.ok) h += `<span class="t-rose">${icon('alert')} ${v.msg}</span>`;
          const hist = findGuestHistory(gg.idNo);
          const hCount = hist ? (hist.last.s.id === d.id ? hist.count - 1 : hist.count) : 0;
          if (hCount > 0) h += `<span class="t-sage">${icon('check')} Khách quen · đã lưu trú ${hCount} lần, gần nhất ${fmtDate(hist.last.s.checkIn)}</span>`;
          const dup = DB.list('stays').find(s => s.id !== d.id && s.status === 'staying' && (s.guests || []).some(x => x.idNo === gg.idNo));
          if (dup) h += `<span class="t-amber">${icon('alert')} Đang lưu trú ở phòng ${esc(dup.roomNo)}</span>`;
        }
        if (isForeign(gg)) h += `<span class="t-brass">${icon('globe')} Khách nước ngoài — khai báo tạm trú theo quy định</span>`;
        hint.innerHTML = h;
      };
      renderGuests(); renderPays(); summary();

      form.addEventListener('input', e => {
        if (e.target.matches('[data-g="dob"]')) { const dg = e.target.value.replace(/\D/g, '').slice(0, 8); e.target.value = [dg.slice(0, 2), dg.slice(2, 4), dg.slice(4)].filter(Boolean).join('/'); }
        if (e.target.matches('[data-g="idNo"]')) {
          read(); const g = e.target.closest('.guest'); const gg = d.guests[+g.dataset.i];
          // tự điền thông tin khách quen
          if (gg.idNo.length >= 9) { const hist = findGuestHistory(gg.idNo); if (hist && !gg.name) { Object.assign(gg, { ...hist.last.g, id: gg.id }); renderGuests(); toast('Đã điền thông tin khách quen', 'info'); } }
          checkGuest(g);
        }
        summary();
      });
      form.addEventListener('change', e => {
        if (e.target.matches('[data-f="roomId"]')) { read(); applyRoom(d, d.roomId); ['rate', 'hourFirst', 'hourNext'].forEach(k => { const i = $(`[data-f="${k}"]`, el); i.value = d[k] ? (+d[k]).toLocaleString('vi-VN') : ''; }); }
        if (e.target.matches('[data-g="nationality"],[data-g="idType"]')) checkGuest(e.target.closest('.guest'));
        summary();
      });
      el.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        const seg = b.closest('[data-seg]');
        if (seg && b.dataset.v) { $$('button', seg).forEach(x => x.classList.toggle('on', x === b)); read(); d[seg.dataset.seg] = b.dataset.v; if (seg.dataset.seg === 'status') { $('#stay-save', el).innerHTML = `${icon('check')} ${b.dataset.v === 'booked' ? 'Lưu đặt phòng' : 'Nhận phòng'}`; } summary(); return; }
        if (b.dataset.step) { const i = $(`[data-item="${b.dataset.step}"]`, el); i.value = Math.max(0, num(i.value) + +b.dataset.d); summary(); return; }
        const act = b.dataset.act;
        if (act === 'add-guest') { read(); d.guests.push({ ...blankGuest(), address: '', nationality: d.guests[0]?.nationality || 'Việt Nam' }); renderGuests(); $$('.guest', el).at(-1).querySelector('[data-g="name"]').focus(); }
        if (act === 'del-guest') { read(); d.guests.splice(+b.dataset.i, 1); if (!d.guests.length) d.guests.push(blankGuest()); renderGuests(); summary(); }
        if (act === 'scan') {
          read(); const { scanCCCD } = await import('./scan.js');
          const info = await scanCCCD(); if (!info) return;
          const gg = d.guests[+b.dataset.i]; Object.assign(gg, info, { idType: 'CCCD', nationality: gg.nationality || 'Việt Nam' });
          renderGuests(); toast(`Đã đọc CCCD: ${info.name}`);
        }
        if (act === 'add-pay') { read(); const a = moneyVal($('#pay-a', el)); if (!a) return toast('Nhập số tiền cần ghi nhận', 'err'); d.payments.push({ id: uid(), method: $('#pay-m', el).value, amount: a, at: toLocal(), by: DB.user.username, byName: DB.user.name }); $('#pay-a', el).value = ''; renderPays(); summary(); }
        if (b.dataset.delpay) { d.payments.splice(+b.dataset.delpay, 1); renderPays(); summary(); }
      });
      $('#stay-save', el.parentElement).onclick = async () => {
        read(); const ok = await saveStay(d, stay, isNew); if (ok) sh.close();
      };
    },
  });
}

const dobIso = v => { const m = String(v || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (/^\d{4}$/.test(v) ? `${v}-01-01` : ''); };
function applyRoom(d, roomId) {
  const r = DB.get('rooms', roomId); if (!r) return;
  d.roomNo = r.no; d.roomType = r.type; d.rate = r.rate || 0; d.hourFirst = r.hourFirst || 0; d.hourNext = r.hourNext || 0;
}

function guestBlock(g, i, total) {
  return `<div class="guest" data-i="${i}">
    <div class="guest__head"><b>Khách ${i + 1}${i === 0 ? ' (đại diện)' : ''}</b>
      <span><button type="button" class="btn btn--soft btn--sm" data-act="scan" data-i="${i}">${icon('scan')} Quét CCCD</button>
      ${total > 1 ? `<button type="button" class="icon-btn" data-act="del-guest" data-i="${i}" aria-label="Xoá khách ${i + 1}">${icon('trash')}</button>` : ''}</span></div>
    <div class="grid g2">
      <label class="field" style="grid-column:1/-1"><span>Họ và tên *</span><input class="inp" data-g="name" value="${esc(g.name)}" autocomplete="off" placeholder="NGUYỄN VĂN A" style="text-transform:uppercase"></label>
      <label class="field"><span>Loại giấy tờ</span><select class="inp" data-g="idType">${ID_TYPES.map(t => `<option ${t === g.idType ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field"><span>Số giấy tờ</span><input class="inp" data-g="idNo" value="${esc(g.idNo)}" inputmode="${g.idType === 'Hộ chiếu' ? 'text' : 'numeric'}" autocomplete="off" placeholder="12 chữ số"></label>
      <label class="field"><span>Ngày sinh</span><input class="inp" data-g="dob" value="${fmtDate(g.dob)}" inputmode="numeric" placeholder="dd/mm/yyyy" maxlength="10" autocomplete="off"></label>
      <label class="field"><span>Giới tính</span><select class="inp" data-g="gender"><option value="">—</option>${['Nam', 'Nữ'].map(t => `<option ${t === g.gender ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field"><span>Quốc tịch</span><input class="inp" data-g="nationality" value="${esc(g.nationality)}" list="nat-list"></label>
      <label class="field"><span>Số điện thoại</span><input class="inp" data-g="phone" value="${esc(g.phone)}" inputmode="tel"></label>
      <label class="field" style="grid-column:1/-1"><span>Địa chỉ thường trú</span><input class="inp" data-g="address" value="${esc(g.address)}"></label>
    </div>
    <div class="guest__hint"></div>
  </div>`;
}

async function saveStay(d, orig, isNew) {
  const st = DB.settings();
  d.guests = d.guests.filter(g => g.name || g.idNo).map(g => ({ ...g, name: g.name.toUpperCase() }));
  d.items = d.items.map(i => ({ ...i, qty: +i.qty || 0 }));
  if (!d.roomId) return toast('Chọn số phòng', 'err'), false;
  if (!d.checkIn) return toast('Nhập ngày giờ nhận phòng', 'err'), false;
  if (!d.guests.length) { d.guests = [blankGuest()]; return toast('Nhập họ tên ít nhất một khách', 'err'), false; }
  if (d.guests.some(g => !g.name)) return toast('Còn khách chưa có họ tên', 'err'), false;
  if (d.checkOutPlan && d.checkOutPlan <= d.checkIn) return toast('Giờ trả phòng dự kiến phải sau giờ nhận phòng', 'err'), false;
  const r = DB.get('rooms', d.roomId);
  const rs = roomState(r);
  if (d.status === 'staying' && rs.stay && rs.stay.id !== d.id) return toast(`Phòng ${r.no} đang có khách`, 'err'), false;
  if (d.status === 'staying' && st.requireIdNo && d.guests.some(g => !g.idNo)) return toast('Cần nhập số giấy tờ cho tất cả khách (theo cài đặt)', 'err'), false;
  const bad = d.guests.filter(g => g.idNo && !checkIdNo(g.idNo, g.idType).ok);
  if (bad.length && !(await confirmBox({ title: 'Số CCCD có thể chưa đúng', text: `Kiểm tra lại số giấy tờ của: ${bad.map(g => esc(g.name)).join(', ')}. Vẫn lưu?`, ok: 'Vẫn lưu' }))) return false;
  d.roomNo = r.no; d.roomType = r.type;
  if (!d.roomChargeManual) delete d.roomCharge;
  d.payments.forEach(p => p.saved = true);
  if (d.declared && !orig?.declared) d.declaredAt = toLocal();
  if (isNew) d.code = nextCode(d.checkIn);
  const saved = await DB.put('stays', d);
  if (isNew) await log(d.status === 'booked' ? 'create' : 'checkin', 'stay', `${d.status === 'booked' ? 'Đặt phòng' : 'Nhận phòng'} ${d.roomNo} — ${guestNames(d)}`, { entityId: d.id });
  else { const ch = diffStay(orig, d); const pAdd = d.payments.length - (orig.payments || []).length; if (ch.length || pAdd) await log('update', 'stay', `Sửa lượt ${d.code} (phòng ${d.roomNo})`, { entityId: d.id, changes: [...ch, ...(pAdd ? [`Thêm ${pAdd} khoản thu`] : [])] }); }
  toast(isNew ? (d.status === 'booked' ? 'Đã lưu đặt phòng' : `Đã nhận phòng ${d.roomNo}`) : 'Đã lưu thay đổi');
  App.refresh();
  return saved;
}

/* ---------- Chi tiết lượt lưu trú ---------- */
export function openStay(id) {
  const s = DB.get('stays', id); if (!s) return toast('Không tìm thấy lượt lưu trú', 'err');
  const c = calcStay(s); const st = STATUS[s.status]; const al = stayAlerts(s);
  const logs = DB.list('logs').filter(l => l.entityId === id).sort((a, b) => b.at.localeCompare(a.at));
  const canEdit = s.status === 'out' || s.status === 'cancelled' ? can('stay.editClosed') : can('stay.edit');
  const body = `
    <div class="detail-head">
      <span class="fob fob--${s.status === 'staying' ? 'occupied' : s.status === 'booked' ? 'reserved' : 'vacant'} fob--static"><span class="fob__no">${esc(s.roomNo)}</span><span class="fob__type">${esc(s.roomType || '')}</span></span>
      <div><div class="pills">${pill(st.label, st.tone)}${pill(s.declared ? 'Đã khai báo' : 'Chưa khai báo', s.declared ? 'sage' : 'rose')}${s.type === 'doan' ? pill('Đoàn khách', 'brass') : ''}</div>
      <p class="detail-time"><span>${icon('key')} ${fmtDT(s.checkIn)}</span><span>${icon('door')} ${s.checkOut ? fmtDT(s.checkOut) : `dự kiến ${fmtDT(s.checkOutPlan) || '—'}`}</span></p>
      ${s.groupName ? `<p class="muted">${esc(s.groupName)}</p>` : ''}</div>
    </div>
    ${al.length ? `<div class="alert-list">${al.map(a => `<div class="alert alert--${a.tone}">${icon('alert')}<span>${esc(a.text)}</span></div>`).join('')}</div>` : ''}
    <h3 class="h-sec">Khách lưu trú (${(s.guests || []).length})</h3>
    <div class="guest-list">${(s.guests || []).map((g, i) => `<div class="guest-line"><span class="avatar">${esc(initial(g.name))}</span><div><b>${esc(g.name)}</b>
      <small>${esc(g.idType || 'CCCD')}: ${esc(g.idNo || '— chưa có')}${g.dob ? ` · Sinh ${fmtDate(g.dob)}` : ''}${g.gender ? ` · ${esc(g.gender)}` : ''}${isForeign(g) ? ` · ${esc(g.nationality)}` : ''}</small>
      ${g.address ? `<small>${esc(g.address)}</small>` : ''}${g.phone ? `<small>ĐT: ${esc(g.phone)}</small>` : ''}</div></div>`).join('')}</div>
    <h3 class="h-sec">Chi phí</h3>
    <dl class="bill">
      <div><dt>Tiền phòng <small>${s.roomChargeManual ? 'giá thoả thuận' : s.rateType === 'hour' ? `${c.hours} giờ` : `${c.nights} đêm × ${money(s.rate)}`}</small></dt><dd>${money(c.roomCharge)}</dd></div>
      ${(s.items || []).filter(i => i.qty).map(i => `<div><dt>${esc(i.name)} <small>${i.qty} × ${money(i.price)}</small></dt><dd>${money(i.qty * i.price)}</dd></div>`).join('')}
      ${s.surcharge ? `<div><dt>Phụ thu <small>${esc(s.surchargeNote || '')}</small></dt><dd>${money(s.surcharge)}</dd></div>` : ''}
      ${s.discount ? `<div><dt>Giảm giá</dt><dd>−${money(s.discount)}</dd></div>` : ''}
      <div class="bill__total"><dt>Tổng phải thu</dt><dd>${money(c.total)}</dd></div>
      ${(s.payments || []).map(p => `<div class="bill__pay"><dt>${p.method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'} <small>${fmtDT(p.at)} · ${esc(p.byName || p.by || '')}</small></dt><dd>−${money(p.amount)}</dd></div>`).join('')}
      <div class="bill__due ${c.due > 0 ? 't-rose' : 't-sage'}"><dt>${c.due >= 0 ? 'Còn phải thu' : 'Trả lại khách'}</dt><dd>${money(Math.abs(c.due))}</dd></div>
    </dl>
    ${s.note ? `<h3 class="h-sec">Ghi chú</h3><p class="note">${esc(s.note)}</p>` : ''}
    <div class="more-actions">
      <button class="btn btn--soft" data-a="copy">${icon('copy')} Sao chép thông tin khai báo</button>
      <button class="btn btn--soft" data-a="declare">${icon('shield')} ${s.declared ? 'Bỏ đánh dấu khai báo' : 'Đánh dấu đã khai báo'}</button>
      ${can('export') ? `<button class="btn btn--soft" data-a="print">${icon('print')} In phiếu thanh toán</button><button class="btn btn--soft" data-a="pdf">${icon('pdf')} Tải phiếu PDF</button>` : ''}
      ${s.status === 'booked' && can('stay.edit') ? `<button class="btn btn--soft" data-a="cancel">${icon('x')} Huỷ đặt phòng</button>` : ''}
      ${can('stay.delete') ? `<button class="btn btn--soft t-rose" data-a="delete">${icon('trash')} Xoá lượt lưu trú</button>` : ''}
    </div>
    ${logs.length ? `<h3 class="h-sec">Lịch sử thay đổi</h3><ol class="timeline">${logs.map(l => `<li><b>${esc(l.summary)}</b><small>${esc(l.userName)} · ${relTimeSafe(l.at)}</small>${(l.changes || []).length ? `<ul>${l.changes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>` : ''}
    <p class="muted small">Mã lượt: ${esc(s.code || s.id)} · Tạo bởi ${esc(s.createdBy || '')} lúc ${s.createdAt ? new Date(s.createdAt).toLocaleString('vi-VN') : ''}</p>`;
  const foot = [
    canEdit ? `<button class="btn btn--ghost" data-a="edit">${icon('edit')} Sửa</button>` : '',
    s.status === 'booked' && can('stay.create') ? `<button class="btn btn--brand" data-a="checkin">${icon('key')} Nhận phòng</button>` : '',
    s.status === 'staying' && can('stay.payment') ? `<button class="btn btn--soft" data-a="pay">${icon('wallet')} Thu tiền</button><button class="btn btn--brand" data-a="checkout">${icon('door')} Trả phòng</button>` : '',
    s.status === 'out' && c.due > 0 && can('stay.payment') ? `<button class="btn btn--brand" data-a="pay">${icon('wallet')} Thu nợ ${money(c.due)}</button>` : '',
  ].join('');
  const sh = sheet({
    title: stayTitle(s), sub: `${esc(s.code || '')} · Phòng ${esc(s.roomNo)}`, size: 'md', body, foot,
    onMount: el => el.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'edit') { sh.close(); openStayForm(s); }
      if (a === 'pay') { sh.close(); openPayment(s.id); }
      if (a === 'checkout') { sh.close(); openCheckout(s.id); }
      if (a === 'checkin') {
        const r = DB.get('rooms', s.roomId); const rs = roomState(r);
        if (rs.stay) return toast(`Phòng ${r.no} đang có khách`, 'err');
        if (DB.settings().requireIdNo && s.guests.some(g => !g.idNo)) { toast('Bổ sung số giấy tờ của khách trước khi nhận phòng', 'err'); sh.close(); return openStayForm({ ...s, status: 'staying', checkIn: toLocal() }); }
        s.status = 'staying'; s.checkIn = toLocal(); await DB.put('stays', s); await log('checkin', 'stay', `Nhận phòng ${s.roomNo} (từ đặt trước) — ${guestNames(s)}`, { entityId: s.id });
        toast(`Đã nhận phòng ${s.roomNo}`); sh.close(); App.refresh();
      }
      if (a === 'declare') { s.declared = !s.declared; s.declaredAt = s.declared ? toLocal() : ''; await DB.put('stays', s); await log('update', 'stay', `${s.declared ? 'Đánh dấu đã' : 'Bỏ đánh dấu'} khai báo lưu trú ${s.code}`, { entityId: s.id }); toast(s.declared ? 'Đã đánh dấu khai báo' : 'Đã bỏ đánh dấu'); sh.close(); App.refresh(); }
      if (a === 'copy') { await copyDeclare(s); }
      if (a === 'print' || a === 'pdf') { const ex = await import('./export.js'); a === 'print' ? ex.printReceipt(s) : ex.receiptPDF(s); }
      if (a === 'cancel') { if (!(await confirmBox({ title: 'Huỷ đặt phòng?', text: 'Lượt đặt sẽ chuyển sang trạng thái đã huỷ.', ok: 'Huỷ đặt phòng', danger: true }))) return; s.status = 'cancelled'; await DB.put('stays', s); await log('update', 'stay', `Huỷ đặt phòng ${s.code}`, { entityId: s.id }); sh.close(); App.refresh(); }
      if (a === 'delete') { if (!(await confirmBox({ title: 'Xoá lượt lưu trú?', text: `Lượt ${esc(s.code)} — ${esc(guestNames(s))} sẽ bị xoá khỏi sổ. Lịch sử thao tác vẫn được giữ.`, ok: 'Xoá', danger: true }))) return; await DB.remove('stays', s.id); await log('delete', 'stay', `Xoá lượt ${s.code} (phòng ${s.roomNo}) — ${guestNames(s)}`, { entityId: s.id }); toast('Đã xoá'); sh.close(); App.refresh(); }
    }),
  });
}
const relTimeSafe = iso => new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

async function copyDeclare(s) {
  const txt = (s.guests || []).map((g, i) => [
    `${i + 1}. ${g.name}`, `   ${g.idType || 'CCCD'}: ${g.idNo || ''}`, `   Ngày sinh: ${fmtDate(g.dob)}${g.gender ? ' — Giới tính: ' + g.gender : ''}`,
    `   Quốc tịch: ${g.nationality || 'Việt Nam'}`, `   Thường trú: ${g.address || ''}`,
  ].join('\n')).join('\n') + `\nPhòng ${s.roomNo}: từ ${fmtDT(s.checkIn)} đến ${fmtDT(s.checkOut || s.checkOutPlan)}`;
  try { await navigator.clipboard.writeText(txt); toast('Đã sao chép — dán vào hệ thống khai báo lưu trú'); }
  catch { sheet({ title: 'Thông tin khai báo', body: `<textarea class="inp" rows="12" readonly>${esc(txt)}</textarea>` }); }
}

/* ---------- Thu tiền ---------- */
function qrBlock(amount, s) {
  const b = DB.settings().bank || {};
  if (!b.bin || !b.account) return `<p class="muted small">${icon('info')} Thêm tài khoản ngân hàng trong Cài đặt → Thanh toán để hiện mã QR chuyển khoản.</p>`;
  const info = encodeURIComponent(`${s.code || ''} P${s.roomNo}`.trim());
  const url = `https://img.vietqr.io/image/${encodeURIComponent(b.bin)}-${encodeURIComponent(b.account)}-compact2.png?amount=${Math.max(0, Math.round(amount))}&addInfo=${info}&accountName=${encodeURIComponent(b.holder || '')}`;
  return `<figure class="qr"><img src="${url}" alt="Mã QR chuyển khoản ${money(amount)} đồng" loading="lazy" onerror="this.parentElement.innerHTML='<p class=muted>Cần kết nối mạng để tạo mã QR.</p>'"><figcaption>Khách quét mã bằng ứng dụng ngân hàng — số tiền và nội dung đã điền sẵn</figcaption></figure>`;
}
export function openPayment(id) {
  const s = DB.get('stays', id); const c = calcStay(s);
  const sh = sheet({
    title: 'Thu tiền', sub: `Phòng ${esc(s.roomNo)} · ${esc(stayTitle(s))}`, size: 'sm',
    body: `<div class="due-big"><small>Còn phải thu</small><b>${money(Math.max(0, c.due))} đ</b></div>
      <div class="seg" data-seg="m"><button type="button" class="on" data-v="cash">${icon('cash')} Tiền mặt</button><button type="button" data-v="transfer">${icon('bank')} Chuyển khoản</button></div>
      <label class="field"><span>Số tiền thu</span><input class="inp inp--big" id="p-amt" inputmode="numeric" data-money value="${Math.max(0, c.due)}"></label>
      <div id="p-qr" hidden></div>`,
    foot: `<button class="btn btn--ghost" data-close>Huỷ</button><button class="btn btn--brand" id="p-ok">${icon('check')} Ghi nhận khoản thu</button>`,
    onMount: el => {
      bindMoney(el); let m = 'cash';
      const upd = () => { const q = $('#p-qr', el); q.hidden = m !== 'transfer'; if (m === 'transfer') q.innerHTML = qrBlock(moneyVal($('#p-amt', el)), s); };
      el.addEventListener('click', e => { const b = e.target.closest('[data-seg] button'); if (!b) return; $$('[data-seg] button', el).forEach(x => x.classList.toggle('on', x === b)); m = b.dataset.v; upd(); });
      $('#p-amt', el).addEventListener('change', upd);
      $('#p-ok', el.parentElement).onclick = async () => {
        const a = moneyVal($('#p-amt', el)); if (!a) return toast('Nhập số tiền', 'err');
        s.payments = [...(s.payments || []), { id: uid(), method: m, amount: a, at: toLocal(), by: DB.user.username, byName: DB.user.name, saved: true }];
        await DB.put('stays', s); await log('payment', 'stay', `Thu ${money(a)} đ (${m === 'cash' ? 'tiền mặt' : 'chuyển khoản'}) — phòng ${s.roomNo}, ${s.code}`, { entityId: s.id, amount: a, method: m });
        toast(`Đã ghi nhận ${money(a)} đ`); sh.close(); App.refresh();
      };
    },
  });
}

/* ---------- Trả phòng ---------- */
export function openCheckout(id) {
  const s = structuredClone(DB.get('stays', id)); const orig = DB.get('stays', id);
  const st = DB.settings();
  const sh = sheet({
    title: `Trả phòng ${s.roomNo}`, sub: esc(stayTitle(s)), size: 'md',
    body: `<label class="field"><span>Ngày, giờ trả phòng</span><input class="inp" type="datetime-local" id="co-t" value="${toLocal()}"></label>
      <div id="co-late"></div>
      <dl class="bill" id="co-bill"></dl>
      <div class="seg" data-seg="m"><button type="button" class="on" data-v="cash">${icon('cash')} Tiền mặt</button><button type="button" data-v="transfer">${icon('bank')} Chuyển khoản</button></div>
      <label class="field"><span>Thu khi trả phòng</span><input class="inp inp--big" id="co-amt" inputmode="numeric" data-money></label>
      <div id="co-qr" hidden></div>
      <label class="switch"><input type="checkbox" id="co-dirty" checked><span class="switch__ui"></span><span><b>Chuyển phòng sang "Cần dọn"</b></span></label>`,
    foot: `<button class="btn btn--ghost" data-close>Huỷ</button><button class="btn btn--brand" id="co-ok">${icon('door')} Xác nhận trả phòng</button>`,
    onMount: el => {
      bindMoney(el); let m = 'cash'; let amtTouched = false;
      const render = () => {
        s.checkOut = $('#co-t', el).value; const c = calcStay(s);
        $('#co-bill', el).innerHTML = `<div><dt>Tiền phòng <small>${s.rateType === 'hour' ? c.hours + ' giờ' : c.nights + ' đêm'}</small></dt><dd>${money(c.roomCharge)}</dd></div>
          <div><dt>Dịch vụ</dt><dd>${money(c.itemsTotal)}</dd></div>${s.surcharge ? `<div><dt>Phụ thu <small>${esc(s.surchargeNote || '')}</small></dt><dd>${money(s.surcharge)}</dd></div>` : ''}${s.discount ? `<div><dt>Giảm giá</dt><dd>−${money(s.discount)}</dd></div>` : ''}
          <div class="bill__total"><dt>Tổng</dt><dd>${money(c.total)}</dd></div><div><dt>Đã thu</dt><dd>−${money(c.paid)}</dd></div>
          <div class="bill__due ${c.due > 0 ? 't-rose' : 't-sage'}"><dt>${c.due >= 0 ? 'Còn phải thu' : 'Trả lại khách'}</dt><dd>${money(Math.abs(c.due))}</dd></div>`;
        const late = $('#co-late', el);
        if (c.lateMin > 0 && !s.lateAdded) {
          const hrs = Math.ceil(c.lateMin / 60); const sug = Math.min(+s.rate || 0, hrs * (+s.hourNext || 0)) || Math.round((+s.rate || 0) * 0.3);
          late.innerHTML = `<div class="alert alert--amber">${icon('clock')}<span>Trả trễ khoảng ${hrs} giờ so với giờ quy định ${st.checkOutHour}.</span>${sug ? `<button class="btn btn--sm btn--soft" type="button" id="co-addlate" data-v="${sug}">Thêm phụ thu ${money(sug)}</button>` : ''}</div>`;
        } else late.innerHTML = '';
        if (!amtTouched) { const i = $('#co-amt', el); i.value = c.due > 0 ? c.due.toLocaleString('vi-VN') : ''; }
        const q = $('#co-qr', el); q.hidden = m !== 'transfer'; if (m === 'transfer') q.innerHTML = qrBlock(moneyVal($('#co-amt', el)), s);
      };
      render();
      $('#co-t', el).addEventListener('change', render);
      $('#co-amt', el).addEventListener('input', () => amtTouched = true);
      $('#co-amt', el).addEventListener('change', render);
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.closest('[data-seg]')) { $$('[data-seg] button', el).forEach(x => x.classList.toggle('on', x === b)); m = b.dataset.v; render(); }
        if (b.id === 'co-addlate') { s.surcharge = (+s.surcharge || 0) + +b.dataset.v; s.surchargeNote = [s.surchargeNote, 'Trả phòng trễ'].filter(Boolean).join(', '); s.lateAdded = true; render(); }
      });
      $('#co-ok', el.parentElement).onclick = async () => {
        const a = moneyVal($('#co-amt', el));
        if (a) s.payments = [...(s.payments || []), { id: uid(), method: m, amount: a, at: toLocal(), by: DB.user.username, byName: DB.user.name, saved: true }];
        s.status = 'out'; s.checkOut = $('#co-t', el).value || toLocal(); delete s.lateAdded;
        const c = calcStay(s);
        if (c.due > 0 && !(await confirmBox({ title: 'Khách còn nợ', text: `Còn ${money(c.due)} đ chưa thu. Vẫn trả phòng và ghi nợ?`, ok: 'Trả phòng, ghi nợ' }))) return;
        await DB.put('stays', s);
        const r = DB.get('rooms', s.roomId); if (r && $('#co-dirty', el).checked) { r.status = 'dirty'; await DB.put('rooms', r); }
        await log('checkout', 'stay', `Trả phòng ${s.roomNo} — ${guestNames(s)}${a ? `, thu ${money(a)} đ` : ''}`, { entityId: s.id, changes: diffStay(orig, s) });
        toast(`Đã trả phòng ${s.roomNo}`); sh.close(); App.refresh();
        if (!s.declared) setTimeout(() => toast('Lượt này chưa đánh dấu khai báo lưu trú', 'info', 4000), 700);
      };
    },
  });
}

/* Tìm kiếm nhanh */
export function searchStays(q) {
  const k = norm(q); if (!k) return [];
  return DB.list('stays').filter(s => norm([s.code, s.roomNo, s.groupName, s.note, ...(s.guests || []).flatMap(g => [g.name, g.idNo, g.phone])].join(' ')).includes(k))
    .sort((a, b) => (b.checkIn || '').localeCompare(a.checkIn || ''));
}
