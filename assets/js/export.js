/* Xuất Excel (đúng mẫu sổ theo dõi, có công thức), PDF, in ấn */
import { DB, esc, money, parseLocal, fmtDT, fmtDate, calcStay, log, STATUS, pad } from './core.js';
import { loadScript, downloadBlob, toast } from './ui.js';

const xlDate = s => { const d = parseLocal(s); return d ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes())) : null; };
const xlDay = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const fileStamp = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`; };
const safeName = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_');

/* Danh mục dịch vụ xuất hiện trong kỳ (giữ thứ tự danh mục) */
function productCols(stays) {
  const cat = DB.list('products', true).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const used = new Map();
  for (const p of cat) if (p.active !== false && !p.deleted) used.set(p.id, p.name);
  for (const s of stays) for (const i of s.items || []) if (i.qty && !used.has(i.productId)) used.set(i.productId, i.name);
  return [...used].map(([id, name]) => ({ id, name }));
}

/* ---------- Excel: Sổ theo dõi + Tổng hợp ---------- */
export async function exportBookExcel(stays, { title, period }) {
  await loadScript('assets/vendor/exceljs.min.js');
  const st = DB.settings();
  const wb = new ExcelJS.Workbook(); wb.creator = 'Thảo Nguyên Hotel'; wb.created = new Date();
  const ws = wb.addWorksheet('Sổ theo dõi', { views: [{ state: 'frozen', ySplit: 5, xSplit: 3 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 }, printTitlesRow: '4:5' } });
  const prods = productCols(stays);
  const C = {}; let n = 0; const col = (k, w) => { C[k] = ++n; ws.getColumn(n).width = w; };
  col('stt', 6); col('type', 13); col('name', 26); col('idNo', 16); col('dob', 11.5); col('gender', 7); col('nat', 11); col('addr', 34); col('room', 8);
  col('ci', 16); col('co', 16); col('nights', 7.5); col('roomCharge', 13);
  prods.forEach(p => col('p_' + p.id, 11));
  col('sur', 13); col('disc', 11); col('total', 14); col('cash', 13); col('tr', 13); col('due', 13); col('decl', 10); col('note', 30); col('by', 16);
  const last = n; const L = k => colL(C[k]);
  const brand = 'FF7A341B', soft = 'FFF6E9E0', calc = 'FFFDF3EA', line = 'FFDCC5B6';
  const border = { top: { style: 'thin', color: { argb: line } }, left: { style: 'thin', color: { argb: line } }, bottom: { style: 'thin', color: { argb: line } }, right: { style: 'thin', color: { argb: line } } };
  const font = (o = {}) => ({ name: 'Times New Roman', size: 11, ...o });

  ws.mergeCells(1, 1, 1, last); Object.assign(ws.getCell(1, 1), { value: title, font: font({ size: 16, bold: true, color: { argb: brand } }), alignment: { horizontal: 'center', vertical: 'middle' } }); ws.getRow(1).height = 28;
  ws.mergeCells(2, 1, 2, last); Object.assign(ws.getCell(2, 1), { value: [st.hotel.name, st.hotel.address, st.hotel.phone && 'ĐT: ' + st.hotel.phone].filter(Boolean).join(' — '), font: font({ italic: true }), alignment: { horizontal: 'center' } });
  ws.mergeCells(3, 1, 3, last); Object.assign(ws.getCell(3, 1), { value: st.bookNote, font: font({ size: 10, italic: true, color: { argb: 'FF6E5447' } }), alignment: { horizontal: 'center', wrapText: true } }); ws.getRow(3).height = 30;

  // Tiêu đề 2 tầng như mẫu gốc
  const H = [['stt', 'STT'], ['type', 'ĐOÀN KHÁCH / KHÁCH LẺ'], ['name', 'HỌ VÀ TÊN'], ['idNo', 'SỐ CCCD / GIẤY TỜ'], ['dob', 'NGÀY SINH'], ['gender', 'GIỚI TÍNH'], ['nat', 'QUỐC TỊCH'], ['addr', 'ĐỊA CHỈ THƯỜNG TRÚ'], ['room', 'SỐ PHÒNG'], ['ci', 'NGÀY, GIỜ NHẬN PHÒNG'], ['co', 'NGÀY, GIỜ TRẢ PHÒNG'], ['nights', 'SỐ ĐÊM'], ['roomCharge', 'TIỀN PHÒNG'], ['sur', 'PHỤ THU / DỊCH VỤ KHÁC'], ['disc', 'GIẢM GIÁ'], ['total', 'TỔNG PHẢI THU'], ['due', 'CÒN PHẢI THU'], ['decl', 'ĐÃ KHAI BÁO'], ['note', 'GHI CHÚ'], ['by', 'GIAO CA (NGƯỜI NHẬP)']];
  for (const [k, t] of H) { ws.mergeCells(4, C[k], 5, C[k]); ws.getCell(4, C[k]).value = t; }
  if (prods.length) { ws.mergeCells(4, C['p_' + prods[0].id], 4, C['p_' + prods.at(-1).id]); ws.getCell(4, C['p_' + prods[0].id]).value = 'TIỀN NƯỚC + MÌ'; prods.forEach(p => ws.getCell(5, C['p_' + p.id]).value = p.name.toUpperCase()); }
  ws.mergeCells(4, C.cash, 4, C.tr); ws.getCell(4, C.cash).value = 'THANH TOÁN'; ws.getCell(5, C.cash).value = 'TIỀN MẶT'; ws.getCell(5, C.tr).value = 'CHUYỂN KHOẢN';
  for (const r of [4, 5]) { ws.getRow(r).height = r === 4 ? 30 : 30; for (let c = 1; c <= last; c++) Object.assign(ws.getCell(r, c), { font: font({ bold: true, size: 10, color: { argb: 'FFFFF6F0' } }), fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: brand } }, alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }, border }); }

  const moneyKeys = ['roomCharge', ...prods.map(p => 'p_' + p.id), 'sur'];
  const calcKeys = ['nights', 'total', 'due', 'stt'];
  let r = 6, stt = 0; const dataStart = 6; const firstRows = [];
  const sorted = [...stays].sort((a, b) => (a.checkIn || '').localeCompare(b.checkIn || ''));
  let curDay = '';
  for (const s of sorted) {
    const day = (s.checkIn || '').slice(0, 10);
    if (day !== curDay) { curDay = day; ws.mergeCells(r, 1, r, last); Object.assign(ws.getCell(r, 1), { value: `NGÀY ${fmtDate(day)}`, font: font({ bold: true, color: { argb: brand } }), fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: soft } } }); r++; }
    const c = calcStay(s); const guests = s.guests?.length ? s.guests : [{ name: '' }];
    const top = r; firstRows.push(top);
    guests.forEach((g, gi) => {
      const row = ws.getRow(r);
      row.getCell(C.stt).value = ++stt;
      row.getCell(C.type).value = s.type === 'doan' ? (s.groupName ? `Đoàn: ${s.groupName}` : 'Đoàn khách') : 'Khách lẻ';
      row.getCell(C.name).value = g.name; row.getCell(C.idNo).value = g.idNo ? String(g.idNo) : '';
      row.getCell(C.dob).value = xlDay(g.dob); row.getCell(C.gender).value = g.gender || ''; row.getCell(C.nat).value = g.nationality || 'Việt Nam'; row.getCell(C.addr).value = g.address || '';
      if (gi === 0) {
        row.getCell(C.room).value = s.roomNo; row.getCell(C.ci).value = xlDate(s.checkIn); row.getCell(C.co).value = xlDate(s.checkOut) || (s.checkOutPlan ? `Dự kiến ${fmtDT(s.checkOutPlan)}` : '');
        row.getCell(C.nights).value = s.rateType === 'hour' ? `${c.hours} giờ` : c.nights;
        row.getCell(C.roomCharge).value = c.roomCharge;
        prods.forEach(p => { const it = (s.items || []).find(i => i.productId === p.id); row.getCell(C['p_' + p.id]).value = it?.qty ? it.qty * it.price : null; });
        row.getCell(C.sur).value = (+s.surcharge || 0) || null; row.getCell(C.disc).value = (+s.discount || 0) || null;
        row.getCell(C.total).value = { formula: `SUM(${L('roomCharge')}${r}:${L('sur')}${r})-N(${L('disc')}${r})`, result: c.total };
        row.getCell(C.cash).value = c.cash || null; row.getCell(C.tr).value = c.transfer || null;
        row.getCell(C.due).value = { formula: `${L('total')}${r}-N(${L('cash')}${r})-N(${L('tr')}${r})`, result: c.due };
        row.getCell(C.decl).value = s.declared ? 'Đã khai báo' : 'Chưa';
        row.getCell(C.note).value = [s.status === 'cancelled' ? 'ĐÃ HUỶ' : s.status === 'booked' ? 'Đặt trước' : '', s.surchargeNote && `Phụ thu: ${s.surchargeNote}`, s.note].filter(Boolean).join('; ');
        row.getCell(C.by).value = s.createdBy || '';
      }
      for (let cc = 1; cc <= last; cc++) {
        const cell = row.getCell(cc); cell.border = border; cell.font = font({ size: 10.5 }); cell.alignment = { vertical: 'middle', wrapText: [C.addr, C.note, C.type, C.name].includes(cc) };
      }
      r++;
    });
    const bottom = r - 1;
    if (bottom > top) for (const k of ['room', 'ci', 'co', 'nights', 'roomCharge', ...prods.map(p => 'p_' + p.id), 'sur', 'disc', 'total', 'cash', 'tr', 'due', 'decl', 'note', 'by']) ws.mergeCells(top, C[k], bottom, C[k]);
  }
  const dataEnd = Math.max(dataStart, r - 1);
  // định dạng cột
  for (let rr = dataStart; rr <= dataEnd; rr++) {
    const row = ws.getRow(rr); if (row.getCell(1).value && String(row.getCell(1).value).startsWith('NGÀY')) continue;
    [...moneyKeys, 'disc', 'total', 'cash', 'tr', 'due'].forEach(k => row.getCell(C[k]).numFmt = '#,##0;[Red]-#,##0;"-"');
    row.getCell(C.ci).numFmt = 'dd/mm/yyyy hh:mm'; row.getCell(C.co).numFmt = 'dd/mm/yyyy hh:mm'; row.getCell(C.dob).numFmt = 'dd/mm/yyyy';
    [C.stt, C.room, C.nights, C.gender, C.decl, C.dob].forEach(cc => row.getCell(cc).alignment = { horizontal: 'center', vertical: 'middle' });
    calcKeys.forEach(k => row.getCell(C[k]).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: calc } });
    if (row.getCell(C.decl).value === 'Chưa') row.getCell(C.decl).font = font({ size: 10.5, color: { argb: 'FFB4443A' }, bold: true });
  }
  // dòng tổng cộng
  const T = r + 0;
  ws.mergeCells(T, 1, T, C.addr); Object.assign(ws.getCell(T, 1), { value: 'TỔNG CỘNG', alignment: { horizontal: 'center' } });
  ws.getCell(T, C.room).value = { formula: `COUNTA(${L('room')}${dataStart}:${L('room')}${dataEnd})-COUNTIF(${L('room')}${dataStart}:${L('room')}${dataEnd},"NGÀY*")`, result: stays.length };
  ws.getCell(T, C.nights).value = { formula: `SUM(${L('nights')}${dataStart}:${L('nights')}${dataEnd})` };
  for (const k of [...moneyKeys, 'disc', 'total', 'cash', 'tr', 'due']) ws.getCell(T, C[k]).value = { formula: `SUM(${L(k)}${dataStart}:${L(k)}${dataEnd})` };
  for (let cc = 1; cc <= last; cc++) Object.assign(ws.getCell(T, cc), { font: font({ bold: true, color: { argb: brand } }), fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: soft } }, border, numFmt: '#,##0;[Red]-#,##0;"-"' });
  ws.getRow(T).height = 22;
  ws.getCell(T + 2, C.note).value = `Lập lúc ${new Date().toLocaleString('vi-VN')} — ${DB.user?.name || ''}`; ws.getCell(T + 2, C.note).font = font({ italic: true, size: 10 });

  // Sheet tổng hợp (công thức liên kết)
  const ws2 = wb.addWorksheet('Tổng hợp', { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 } });
  ws2.getColumn(1).width = 38; ws2.getColumn(2).width = 22;
  ws2.mergeCells('A1:B1'); Object.assign(ws2.getCell('A1'), { value: 'TỔNG HỢP TÌNH HÌNH KHÁCH LƯU TRÚ', font: font({ size: 15, bold: true, color: { argb: brand } }), alignment: { horizontal: 'center' } });
  ws2.getCell('A3').value = 'Kỳ báo cáo'; ws2.getCell('B3').value = period;
  const ref = k => `'Sổ theo dõi'!${L(k)}${T}`;
  const guestsCount = stays.reduce((t, s) => t + (s.guests?.length || 0), 0);
  const rows2 = [
    ['Tổng lượt khách có khai báo thông tin', { formula: `COUNTA('Sổ theo dõi'!${L('name')}${dataStart}:${L('name')}${dataEnd})`, result: guestsCount }],
    ['Tổng lượt phòng', { formula: ref('room') }],
    ['Tổng số đêm lưu trú', { formula: ref('nights') }],
    ['Tổng tiền phòng', { formula: ref('roomCharge') }],
    ...prods.map(p => [`Tiền ${p.name.toLowerCase()}`, { formula: ref('p_' + p.id) }]),
    ['Tổng phụ thu / dịch vụ khác', { formula: ref('sur') }],
    ['Tổng giảm giá', { formula: ref('disc') }],
    ['TỔNG PHẢI THU', { formula: ref('total') }, true],
    ['Tổng tiền mặt', { formula: ref('cash') }],
    ['Tổng chuyển khoản', { formula: ref('tr') }],
    ['TỔNG ĐÃ THANH TOÁN', { formula: `${ref('cash')}+${ref('tr')}` }, true],
    ['CÒN PHẢI THU', { formula: ref('due') }, true],
    ['Lượt chưa đánh dấu khai báo lưu trú', { formula: `COUNTIF('Sổ theo dõi'!${L('decl')}${dataStart}:${L('decl')}${dataEnd},"Chưa")` }],
  ];
  rows2.forEach(([k, v, b], i) => { const rr = 5 + i; ws2.getCell(rr, 1).value = k; ws2.getCell(rr, 2).value = v; ws2.getCell(rr, 2).numFmt = '#,##0'; [1, 2].forEach(cc => Object.assign(ws2.getCell(rr, cc), { border, font: font({ bold: !!b, color: b ? { argb: brand } : undefined }), fill: b ? { type: 'pattern', pattern: 'solid', fgColor: { argb: soft } } : undefined })); });
  const nr = 5 + rows2.length + 2;
  ws2.getCell(nr, 1).value = 'Lưu ý'; ws2.getCell(nr, 1).font = font({ bold: true });
  ['Mỗi dòng là một khách lưu trú; khách cùng phòng/đoàn được gộp ô tiền.', 'Cột nền màu kem là cột tự tính bằng công thức (tổng phải thu, còn phải thu, tổng cộng).', 'Sổ dùng theo dõi nội bộ; việc khai báo lưu trú vẫn thực hiện trên hệ thống theo quy định.']
    .forEach((t, i) => { ws2.mergeCells(nr + 1 + i, 1, nr + 1 + i, 2); ws2.getCell(nr + 1 + i, 1).value = `${i + 1}. ${t}`; ws2.getCell(nr + 1 + i, 1).alignment = { wrapText: true }; ws2.getRow(nr + 1 + i).height = 30; });

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `So_theo_doi_luu_tru_${safeName(period)}_${fileStamp()}.xlsx`);
  await log('export', 'report', `Xuất Excel sổ theo dõi (${period}, ${stays.length} lượt)`);
  toast('Đã xuất file Excel');
}

/* ---------- Bảng HTML dùng cho PDF và in ---------- */
function summaryOf(stays) {
  const t = { stays: stays.length, guests: 0, nights: 0, room: 0, items: 0, sur: 0, disc: 0, total: 0, cash: 0, tr: 0, due: 0, undeclared: 0 };
  for (const s of stays) { const c = calcStay(s); t.guests += s.guests?.length || 0; t.nights += c.nights; t.room += c.roomCharge; t.items += c.itemsTotal; t.sur += +s.surcharge || 0; t.disc += +s.discount || 0; t.total += c.total; t.cash += c.cash; t.tr += c.transfer; t.due += c.due; if (!s.declared) t.undeclared++; }
  return t;
}
function bookHTML(stays, title, period) {
  const st = DB.settings(); const t = summaryOf(stays);
  const sorted = [...stays].sort((a, b) => (a.checkIn || '').localeCompare(b.checkIn || ''));
  let i = 0, day = '';
  const rows = sorted.map(s => {
    const c = calcStay(s); const g = s.guests?.length ? s.guests : [{}]; const d = (s.checkIn || '').slice(0, 10);
    const dayRow = d !== day ? (day = d, `<tr class="day"><td colspan="15">Ngày ${fmtDate(d)}</td></tr>`) : '';
    return dayRow + g.map((x, gi) => `<tr class="${gi === g.length - 1 ? 'end' : ''}"><td class="c">${++i}</td><td><b>${esc(x.name || '')}</b><br><span>${esc(x.idNo || '')}</span></td><td class="c">${fmtDate(x.dob)}</td><td>${esc(x.address || '')}</td>
      ${gi === 0 ? `<td class="c" rowspan="${g.length}"><b>${esc(s.roomNo)}</b></td><td rowspan="${g.length}">${fmtDT(s.checkIn)}</td><td rowspan="${g.length}">${s.checkOut ? fmtDT(s.checkOut) : '<i>' + (fmtDT(s.checkOutPlan) || '') + '</i>'}</td><td class="c" rowspan="${g.length}">${s.rateType === 'hour' ? c.hours + 'g' : c.nights}</td><td class="n" rowspan="${g.length}">${money(c.roomCharge)}</td><td class="n" rowspan="${g.length}">${money(c.itemsTotal + (+s.surcharge || 0) - (+s.discount || 0))}</td><td class="n" rowspan="${g.length}"><b>${money(c.total)}</b></td><td class="n" rowspan="${g.length}">${money(c.cash)}</td><td class="n" rowspan="${g.length}">${money(c.transfer)}</td><td class="n ${c.due > 0 ? 'red' : ''}" rowspan="${g.length}">${money(c.due)}</td><td class="c" rowspan="${g.length}">${s.declared ? '✓' : '<span class=red>Chưa</span>'}</td>` : ''}</tr>`).join('');
  }).join('');
  return `<div class="doc doc--land">
    <header class="doc-h"><div><b>${esc(st.hotel.name)}</b><small>${esc([st.hotel.address, st.hotel.phone].filter(Boolean).join(' — '))}</small></div><div class="doc-t"><h1>${esc(title)}</h1><small>${esc(st.bookNote)}</small></div></header>
    <table class="doc-tb"><thead><tr><th>STT</th><th>Họ và tên / Số giấy tờ</th><th>Ngày sinh</th><th>Địa chỉ thường trú</th><th>Phòng</th><th>Nhận phòng</th><th>Trả phòng</th><th>Đêm</th><th>Tiền phòng</th><th>Dịch vụ, phụ thu</th><th>Tổng thu</th><th>Tiền mặt</th><th>Chuyển khoản</th><th>Còn lại</th><th>Khai báo</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="15" class="c">Không có lượt lưu trú trong kỳ</td></tr>'}</tbody>
    <tfoot><tr><td colspan="4">Tổng cộng: ${t.stays} lượt phòng, ${t.guests} lượt khách</td><td></td><td></td><td></td><td class="c">${t.nights}</td><td class="n">${money(t.room)}</td><td class="n">${money(t.items + t.sur - t.disc)}</td><td class="n">${money(t.total)}</td><td class="n">${money(t.cash)}</td><td class="n">${money(t.tr)}</td><td class="n">${money(t.due)}</td><td class="c">${t.undeclared ? t.undeclared + ' chưa' : '✓'}</td></tr></tfoot></table>
    <section class="doc-sum"><h2>Tổng hợp — ${esc(period)}</h2><dl>
      <div><dt>Lượt khách</dt><dd>${t.guests}</dd></div><div><dt>Lượt phòng</dt><dd>${t.stays}</dd></div><div><dt>Số đêm</dt><dd>${t.nights}</dd></div>
      <div><dt>Tiền phòng</dt><dd>${money(t.room)}</dd></div><div><dt>Nước, mì, dịch vụ</dt><dd>${money(t.items)}</dd></div><div><dt>Phụ thu</dt><dd>${money(t.sur)}</dd></div>
      <div><dt>Giảm giá</dt><dd>${money(t.disc)}</dd></div><div class="b"><dt>Tổng phải thu</dt><dd>${money(t.total)}</dd></div><div><dt>Tiền mặt</dt><dd>${money(t.cash)}</dd></div>
      <div><dt>Chuyển khoản</dt><dd>${money(t.tr)}</dd></div><div class="b"><dt>Đã thanh toán</dt><dd>${money(t.cash + t.tr)}</dd></div><div class="b"><dt>Còn phải thu</dt><dd>${money(t.due)}</dd></div>
    </dl></section>
    <footer class="doc-f"><span>Lập lúc ${new Date().toLocaleString('vi-VN')}</span><span>Người lập: ${esc(DB.user?.name || '')}</span></footer></div>`;
}
function receiptHTML(s) {
  const st = DB.settings(); const c = calcStay(s);
  return `<div class="doc doc--a5"><header class="rc-h"><img src="assets/icons/mark.png" alt=""><b>${esc(st.hotel.name)}</b><small>${esc([st.hotel.address, st.hotel.phone].filter(Boolean).join(' — '))}</small></header>
    <h1 class="rc-t">Phiếu thanh toán</h1><p class="rc-c">Số ${esc(s.code || '')} · Phòng ${esc(s.roomNo)}</p>
    <table class="rc-i"><tr><td>Khách</td><td>${esc((s.guests || []).map(g => g.name).join(', '))}</td></tr><tr><td>Nhận phòng</td><td>${fmtDT(s.checkIn)}</td></tr><tr><td>Trả phòng</td><td>${fmtDT(s.checkOut || s.checkOutPlan)}</td></tr></table>
    <table class="rc-b"><thead><tr><th>Nội dung</th><th>SL</th><th>Thành tiền</th></tr></thead><tbody>
    <tr><td>Tiền phòng ${s.roomChargeManual ? '(thoả thuận)' : s.rateType === 'hour' ? '' : '× ' + money(s.rate)}</td><td>${s.rateType === 'hour' ? c.hours + ' giờ' : c.nights + ' đêm'}</td><td>${money(c.roomCharge)}</td></tr>
    ${(s.items || []).filter(i => i.qty).map(i => `<tr><td>${esc(i.name)} × ${money(i.price)}</td><td>${i.qty}</td><td>${money(i.qty * i.price)}</td></tr>`).join('')}
    ${s.surcharge ? `<tr><td>Phụ thu ${esc(s.surchargeNote || '')}</td><td></td><td>${money(s.surcharge)}</td></tr>` : ''}${s.discount ? `<tr><td>Giảm giá</td><td></td><td>−${money(s.discount)}</td></tr>` : ''}
    </tbody><tfoot><tr><td colspan="2">Tổng cộng</td><td>${money(c.total)}</td></tr><tr><td colspan="2">Đã thanh toán</td><td>${money(c.paid)}</td></tr><tr class="due"><td colspan="2">Còn phải thu</td><td>${money(c.due)}</td></tr></tfoot></table>
    <div class="rc-s"><div>Khách hàng<small>(ký, ghi rõ họ tên)</small></div><div>Lễ tân<small>${esc(DB.user?.name || '')}</small></div></div>
    <p class="rc-f">Cảm ơn quý khách — hẹn gặp lại tại ${esc(st.hotel.name)}</p></div>`;
}
export function shiftHTML(sh) {
  const st = DB.settings();
  return `<div class="doc doc--a5"><header class="rc-h"><img src="assets/icons/mark.png" alt=""><b>${esc(st.hotel.name)}</b></header><h1 class="rc-t">Biên bản giao ca</h1>
  <table class="rc-i"><tr><td>Từ</td><td>${fmtDT(sh.from)}</td></tr><tr><td>Đến</td><td>${fmtDT(sh.to)}</td></tr><tr><td>Người giao</td><td>${esc(sh.byName)}</td></tr><tr><td>Người nhận</td><td>${esc(sh.receiverName || '')}</td></tr></table>
  <table class="rc-b"><tbody><tr><td>Lượt nhận phòng</td><td>${sh.checkins}</td></tr><tr><td>Lượt trả phòng</td><td>${sh.checkouts}</td></tr><tr><td>Phòng đang có khách</td><td>${sh.occupied}</td></tr>
  <tr><td>Tiền mặt đầu ca</td><td>${money(sh.cashStart)}</td></tr><tr><td>Thu tiền mặt trong ca</td><td>${money(sh.cashIn)}</td></tr><tr><td>Thu chuyển khoản trong ca</td><td>${money(sh.transferIn)}</td></tr>
  <tr><td>Tiền mặt phải có</td><td>${money(sh.cashExpected)}</td></tr><tr><td>Tiền mặt thực tế bàn giao</td><td><b>${money(sh.cashHanded)}</b></td></tr><tr class="due"><td>Chênh lệch</td><td>${money(sh.cashHanded - sh.cashExpected)}</td></tr></tbody></table>
  ${sh.note ? `<p><b>Ghi chú:</b> ${esc(sh.note)}</p>` : ''}<div class="rc-s"><div>Người giao<small>${esc(sh.byName)}</small></div><div>Người nhận<small>${esc(sh.receiverName || '')}</small></div></div></div>`;
}

/* In qua vùng in riêng (ổn định trên cả điện thoại) */
function printHTML(html, landscape = false) {
  const root = document.getElementById('print-root'); root.innerHTML = (landscape ? '<style>@page{size:A4 landscape;margin:8mm}</style>' : '') + html; document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); root.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => { window.print(); setTimeout(() => { if (document.body.classList.contains('printing') && !matchMedia('print').matches) done(); }, 1500); }, 200);
}
async function toPDF(html, name, { landscape = false, format = 'a4' } = {}) {
  toast('Đang tạo PDF…', 'info', 1800);
  await loadScript('assets/vendor/html2pdf.bundle.min.js');
  const holder = document.createElement('div'); holder.className = 'pdf-holder'; holder.innerHTML = html; document.body.appendChild(holder);
  await document.fonts?.ready;
  try {
    await html2pdf().set({
      margin: [6, 6, 8, 6], filename: name, image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format, orientation: landscape ? 'landscape' : 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.doc-sum', '.rc-s'] },
    }).from(holder.firstElementChild).save();
  } finally { holder.remove(); }
}

export async function exportBookPDF(stays, { title, period }) {
  await toPDF(bookHTML(stays, title, period), `So_theo_doi_luu_tru_${safeName(period)}_${fileStamp()}.pdf`, { landscape: true });
  await log('export', 'report', `Xuất PDF sổ theo dõi (${period}, ${stays.length} lượt)`); toast('Đã xuất file PDF');
}
export async function printBook(stays, { title, period }) { printHTML(bookHTML(stays, title, period), true); await log('export', 'report', `In sổ theo dõi (${period})`); }
export function printReceipt(s) { printHTML(receiptHTML(s)); log('export', 'stay', `In phiếu thanh toán ${s.code}`, { entityId: s.id }); }
export async function receiptPDF(s) { await toPDF(receiptHTML(s), `Phieu_${s.code || s.id}.pdf`, { format: 'a5' }); log('export', 'stay', `Tải phiếu PDF ${s.code}`, { entityId: s.id }); }
export function printShift(sh) { printHTML(shiftHTML(sh)); }
export async function shiftPDF(sh) { await toPDF(shiftHTML(sh), `Giao_ca_${(sh.to || '').replace(/\D/g, '')}.pdf`, { format: 'a5' }); }

/* Xuất nhật ký thao tác */
export async function exportLogsExcel(logs) {
  await loadScript('assets/vendor/exceljs.min.js');
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Lịch sử thao tác', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [{ header: 'Thời gian', key: 'at', width: 20 }, { header: 'Người thực hiện', key: 'u', width: 22 }, { header: 'Thao tác', key: 'a', width: 14 }, { header: 'Nội dung', key: 's', width: 60 }, { header: 'Chi tiết thay đổi', key: 'c', width: 70 }];
  logs.forEach(l => ws.addRow({ at: new Date(l.at).toLocaleString('vi-VN'), u: `${l.userName} (${l.user})`, a: l.action, s: l.summary, c: (l.changes || []).join('\n') }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFF6F0' } }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7A341B' } };
  ws.eachRow(r => r.alignment = { vertical: 'top', wrapText: true });
  downloadBlob(new Blob([await wb.xlsx.writeBuffer()]), `Lich_su_thao_tac_${fileStamp()}.xlsx`);
  toast('Đã xuất lịch sử thao tác');
}
export { summaryOf };
