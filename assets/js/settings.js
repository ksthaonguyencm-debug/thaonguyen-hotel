/* Cài đặt & tuỳ biến cho quản trị: khách sạn, phòng, dịch vụ, tài khoản, phân quyền, đồng bộ, dữ liệu */
import { DB, can, esc, money, uid, ROLES, PERMS, makeUser, hashPass, log, snapshot, restore, VERSION, sortRooms, toLocal, addDays, ymd, nextCode, initial, isRemote } from './core.js';
import { Remote } from './remote.js';
import { icon, sheet, toast, confirmBox, bindMoney, moneyVal, $, $$, App, downloadBlob } from './ui.js';

const isAdmin = () => DB.user?.role === 'admin';
export function settings(el) {
  const st = DB.settings();
  const groups = [
    ['Vận hành', [
      ['hotel', 'home', 'Thông tin khách sạn', 'Tên, địa chỉ, số điện thoại in trên sổ và phiếu', isAdmin()],
      ['rooms', 'door', 'Phòng và giá', `${DB.list('rooms').length} phòng · giá đêm, giá giờ`, can('catalog.manage')],
      ['products', 'coffee', 'Nước, mì và dịch vụ', `${DB.list('products').filter(p => p.active !== false).length} mặt hàng đang bán`, can('catalog.manage')],
      ['rules', 'clock', 'Giờ nhận, trả phòng', `Nhận ${st.checkInHour} · trả ${st.checkOutHour} · tính giờ ${st.hourBlock} giờ đầu`, isAdmin()],
      ['bank', 'qr', 'Thanh toán chuyển khoản', st.bank?.account ? `Mã QR: ${esc(st.bank.bin)} · ${esc(st.bank.account)}` : 'Hiện mã QR VietQR khi thu tiền', isAdmin()],
      ['book', 'excel', 'Mẫu sổ và file xuất', 'Tiêu đề, ghi chú đầu sổ', isAdmin()],
    ]],
    ['Tài khoản và bảo mật', [
      ['users', 'users', 'Tài khoản nhân viên', `${DB.list('users').filter(u => u.active).length} tài khoản đang hoạt động`, can('user.manage')],
      ['perms', 'shield', 'Phân quyền theo vai trò', 'Quản lý, lễ tân được làm gì', isAdmin()],
      ['security', 'lock', 'Khoá tự động, bắt buộc CCCD', st.autoLockMin ? `Khoá sau ${st.autoLockMin} phút` : 'Không tự khoá', isAdmin()],
      ['password', 'key', 'Đổi mật khẩu của tôi', `Đang đăng nhập: ${esc(DB.user.username)}`, true],
    ]],
    ['Dữ liệu', [
      ['source', 'cloud', 'Bảng tính nguồn (Google Sheet)', isRemote() ? (DB.meta.lastSyncAt ? `Đã kết nối · cập nhật ${new Date(DB.meta.lastSyncAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : 'Đã kết nối') : 'Chưa kết nối — dữ liệu chỉ nằm trên máy này', true],
      ['backup', 'download', 'Sao lưu và khôi phục', 'Tải bản sao lưu, khôi phục từ file', isAdmin()],
      ['theme', 'sun', 'Giao diện sáng, tối', '', true],
      ['about', 'info', 'Giới thiệu, hướng dẫn cài đặt', `Phiên bản ${VERSION}`, true],
    ]],
  ];
  el.innerHTML = groups.map(([g, items]) => { const vis = items.filter(i => i[4]); return vis.length ? `<section class="set-group"><h2>${g}</h2><div class="menu">${vis.map(([k, ic, t, d]) => `<button data-set="${k}">${icon(ic)}<span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${icon('chevR')}</button>`).join('')}</div></section>` : ''; }).join('');
  el.onclick = e => { const k = e.target.closest('[data-set]')?.dataset.set; if (k) PAGES[k](); };
}

const saveFoot = (label = 'Lưu') => `<button class="btn btn--ghost" data-close>Huỷ</button><button class="btn btn--brand" data-save>${icon('check')} ${label}</button>`;
function formSheet(title, body, onSave, opts = {}) {
  return sheet({ title, body, foot: saveFoot(opts.saveLabel), size: opts.size || 'md', sub: opts.sub, onMount: (el, api) => { bindMoney(el); opts.onMount?.(el, api); $('[data-save]', el).onclick = async () => { if (await onSave(el) !== false) { api.close(); App.refresh(); } }; } });
}
const v = (el, id) => $('#' + id, el)?.value.trim();

const PAGES = {
  hotel() {
    const h = DB.settings().hotel;
    formSheet('Thông tin khách sạn', `<div class="form"><label class="field"><span>Tên cơ sở lưu trú</span><input class="inp" id="h-n" value="${esc(h.name)}"></label><label class="field"><span>Địa chỉ</span><input class="inp" id="h-a" value="${esc(h.address)}"></label><div class="grid g2"><label class="field"><span>Điện thoại</span><input class="inp" id="h-p" value="${esc(h.phone)}" inputmode="tel"></label><label class="field"><span>Email</span><input class="inp" id="h-e" value="${esc(h.email)}" type="email"></label></div></div>`,
      async el => { await DB.saveSettings({ hotel: { name: v(el, 'h-n') || 'Thảo Nguyên Hotel', address: v(el, 'h-a'), phone: v(el, 'h-p'), email: v(el, 'h-e') } }); await log('settings', 'settings', 'Cập nhật thông tin khách sạn'); toast('Đã lưu'); });
  },
  rules() {
    const s = DB.settings();
    formSheet('Giờ nhận, trả phòng', `<div class="form"><div class="grid g2"><label class="field"><span>Giờ nhận phòng chuẩn</span><input class="inp" type="time" id="r-in" value="${s.checkInHour}"></label><label class="field"><span>Giờ trả phòng chuẩn</span><input class="inp" type="time" id="r-out" value="${s.checkOutHour}"></label>
      <label class="field"><span>Cho phép trả trễ (phút) trước khi gợi ý phụ thu</span><input class="inp" type="number" min="0" id="r-g" value="${s.lateGraceMin}"></label><label class="field"><span>Số giờ đầu khi tính giá theo giờ</span><input class="inp" type="number" min="1" max="6" id="r-b" value="${s.hourBlock}"></label></div>
      <label class="field"><span>Loại phòng (cách nhau bằng dấu phẩy)</span><input class="inp" id="r-t" value="${esc(s.roomTypes.join(', '))}"></label>
      <p class="muted small">Số đêm = số ngày chênh lệch giữa ngày nhận và ngày trả (tối thiểu 1 đêm). Khi trả phòng muộn hơn giờ chuẩn, ứng dụng gợi ý phụ thu để lễ tân quyết định.</p></div>`,
      async el => { await DB.saveSettings({ checkInHour: v(el, 'r-in'), checkOutHour: v(el, 'r-out'), lateGraceMin: +v(el, 'r-g') || 0, hourBlock: +v(el, 'r-b') || 2, roomTypes: v(el, 'r-t').split(',').map(x => x.trim()).filter(Boolean) }); await log('settings', 'settings', 'Cập nhật quy định giờ nhận/trả phòng'); toast('Đã lưu'); });
  },
  bank() {
    const b = DB.settings().bank || {};
    formSheet('Thanh toán chuyển khoản', `<div class="form"><p class="muted small">Khi chọn “Chuyển khoản”, ứng dụng hiện mã VietQR có sẵn số tiền và nội dung (mã lượt + số phòng). Cần có mạng để tạo mã.</p>
      <label class="field"><span>Ngân hàng (mã BIN hoặc tên viết tắt: VCB, TCB, MB, ACB, ICB, BIDV, VBA…)</span><input class="inp" id="b-bin" value="${esc(b.bin)}" placeholder="VCB"></label>
      <label class="field"><span>Số tài khoản</span><input class="inp" id="b-acc" value="${esc(b.account)}" inputmode="numeric"></label>
      <label class="field"><span>Chủ tài khoản</span><input class="inp" id="b-h" value="${esc(b.holder)}" style="text-transform:uppercase"></label></div>`,
      async el => { await DB.saveSettings({ bank: { bin: v(el, 'b-bin'), account: v(el, 'b-acc'), holder: v(el, 'b-h').toUpperCase() } }); await log('settings', 'settings', 'Cập nhật tài khoản nhận chuyển khoản'); toast('Đã lưu'); });
  },
  book() {
    const s = DB.settings();
    formSheet('Mẫu sổ và file xuất', `<div class="form"><label class="field"><span>Tiêu đề sổ (tự thêm tháng/khoảng ngày)</span><input class="inp" id="k-t" value="${esc(s.bookTitle)}"></label><label class="field"><span>Ghi chú đầu sổ</span><textarea class="inp" id="k-n" rows="3">${esc(s.bookNote)}</textarea></label></div>`,
      async el => { await DB.saveSettings({ bookTitle: v(el, 'k-t').toUpperCase(), bookNote: v(el, 'k-n') }); toast('Đã lưu'); });
  },
  rooms() {
    const render = () => sortRooms(DB.list('rooms')).map(r => `<button class="row-item" data-r="${r.id}"><span class="fob-mini">${esc(r.no)}</span><span><b>${esc(r.type)}</b><small>Tầng ${esc(r.floor)} · ${money(r.rate)}/đêm · ${money(r.hourFirst)} ${DB.settings().hourBlock}h đầu · +${money(r.hourNext)}/giờ</small></span>${icon('edit')}</button>`).join('');
    const sh = sheet({ title: 'Phòng và giá', size: 'md', body: `<div class="list" id="rm-list">${render()}</div>`, foot: `<button class="btn btn--soft" id="rm-bulk">${icon('edit')} Đổi giá hàng loạt</button><button class="btn btn--brand" id="rm-add">${icon('plus')} Thêm phòng</button>`,
      onMount: el => {
        el.addEventListener('click', e => { const r = e.target.closest('[data-r]'); if (r) editRoom(DB.get('rooms', r.dataset.r), () => $('#rm-list', el).innerHTML = render()); });
        $('#rm-add', el).onclick = () => editRoom(null, () => $('#rm-list', el).innerHTML = render());
        $('#rm-bulk', el).onclick = () => bulkPrice(() => $('#rm-list', el).innerHTML = render());
      } });
  },
  products() {
    const render = () => DB.list('products').sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9)).map(p => `<button class="row-item ${p.active === false ? 'is-off' : ''}" data-p="${p.id}">${icon('coffee')}<span><b>${esc(p.name)}</b><small>Cột ${'KLMNO'[(p.slot || 1) - 1] || '?'} · ${money(p.price)} đ${p.active === false ? ' · ngừng bán' : ''}</small></span>${icon('edit')}</button>`).join('');
    sheet({ title: 'Nước, mì và dịch vụ', size: 'sm', body: `<p class="muted small">Sổ theo dõi có đúng 5 cột “Tiền nước + mì” (K đến O), mỗi cột ứng với một mặt hàng dưới đây. Đổi tên ở đây thì tiêu đề cột trong bảng tính cũng đổi theo. Khoản khác ghi vào “Phụ thu / dịch vụ khác”.</p><div class="list" id="pd-list">${render()}</div>`,
      onMount: el => { el.addEventListener('click', e => { const p = e.target.closest('[data-p]'); if (p) editProduct(DB.get('products', p.dataset.p), () => $('#pd-list', el).innerHTML = render()); }); } });
  },
  users() {
    const render = () => DB.list('users').map(u => `<button class="row-item ${u.active ? '' : 'is-off'}" data-u="${u.id}"><span class="avatar">${esc(initial(u.name))}</span><span><b>${esc(u.name)}</b><small>@${esc(u.username)} · ${ROLES[u.role]}${u.active ? '' : ' · đã khoá'}</small></span>${icon('edit')}</button>`).join('');
    sheet({ title: 'Tài khoản nhân viên', size: 'sm', body: `<div class="list" id="us-list">${render()}</div>`, foot: `<button class="btn btn--brand" id="us-add">${icon('plus')} Thêm tài khoản</button>`,
      onMount: el => { el.addEventListener('click', e => { const u = e.target.closest('[data-u]'); if (u) editUser(DB.get('users', u.dataset.u), () => $('#us-list', el).innerHTML = render()); }); $('#us-add', el).onclick = () => editUser(null, () => $('#us-list', el).innerHTML = render()); } });
  },
  perms() {
    const p = DB.settings().perms;
    formSheet('Phân quyền theo vai trò', `<p class="muted small">Quản trị viên luôn có toàn quyền. Bật/tắt quyền cho từng vai trò bên dưới; thay đổi có hiệu lực ngay.</p>
      <table class="perm"><thead><tr><th>Quyền</th><th>Quản lý</th><th>Lễ tân</th></tr></thead><tbody>${PERMS.map(([k, l]) => `<tr><td>${l}</td>${['manager', 'staff'].map(r => `<td><label class="switch switch--sm"><input type="checkbox" data-r="${r}" data-k="${k}" ${p[r]?.includes(k) ? 'checked' : ''} aria-label="${l} — ${ROLES[r]}"><span class="switch__ui"></span></label></td>`).join('')}</tr>`).join('')}</tbody></table>`,
      async el => { const np = { manager: [], staff: [] }; $$('[data-k]', el).forEach(i => { if (i.checked) np[i.dataset.r].push(i.dataset.k); }); await DB.saveSettings({ perms: np }); await log('settings', 'settings', 'Cập nhật phân quyền vai trò'); toast('Đã lưu phân quyền'); }, { size: 'md' });
  },
  security() {
    const s = DB.settings();
    formSheet('Bảo mật và quy định nhập liệu', `<div class="form"><label class="field"><span>Tự khoá màn hình khi không dùng</span><select class="inp" id="s-l">${[[0, 'Không tự khoá'], [2, '2 phút'], [5, '5 phút'], [10, '10 phút'], [30, '30 phút']].map(([m, l]) => `<option value="${m}" ${+s.autoLockMin === m ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="switch"><input type="checkbox" id="s-id" ${s.requireIdNo ? 'checked' : ''}><span class="switch__ui"></span><span><b>Bắt buộc số giấy tờ khi nhận phòng</b><small>Không cho lưu lượt “Đang ở” nếu còn khách thiếu CCCD/hộ chiếu</small></span></label></div>`,
      async el => { await DB.saveSettings({ autoLockMin: +v(el, 's-l'), requireIdNo: $('#s-id', el).checked }); await log('settings', 'settings', 'Cập nhật cài đặt bảo mật'); toast('Đã lưu'); });
  },
  password() {
    formSheet('Đổi mật khẩu', `<div class="form"><label class="field"><span>Mật khẩu hiện tại</span><input class="inp" type="password" id="pw-o" autocomplete="current-password"></label><label class="field"><span>Mật khẩu mới (ít nhất 6 ký tự)</span><input class="inp" type="password" id="pw-n" autocomplete="new-password"></label><label class="field"><span>Nhập lại mật khẩu mới</span><input class="inp" type="password" id="pw-r" autocomplete="new-password"></label></div>`,
      async el => {
        if ((v(el, 'pw-n') || '').length < 6) return toast('Mật khẩu mới cần ít nhất 6 ký tự', 'err'), false;
        if (v(el, 'pw-n') !== v(el, 'pw-r')) return toast('Hai lần nhập mật khẩu không khớp', 'err'), false;
        if (isRemote()) {
          if (!navigator.onLine) return toast('Cần kết nối mạng để đổi mật khẩu', 'err'), false;
          const j = await Remote.call('password', { old: $('#pw-o', el).value, next: $('#pw-n', el).value }).catch(e => ({ ok: false, error: e.message }));
          if (!j.ok) return toast(j.error || 'Không đổi được mật khẩu', 'err'), false;
          localStorage.setItem('tn-lock-' + DB.user.id, await hashPass($('#pw-n', el).value, 'lock-' + DB.user.id));
          await log('settings', 'user', `Đổi mật khẩu tài khoản ${DB.user.username}`); toast('Đã đổi mật khẩu'); return;
        }
        const u = DB.get('users', DB.user.id);
        if (await hashPass(v(el, 'pw-o'), u.salt) !== u.passHash) return toast('Mật khẩu hiện tại không đúng', 'err'), false;
        u.salt = uid(); u.passHash = await hashPass(v(el, 'pw-n'), u.salt); await DB.put('users', u); await log('settings', 'user', `Đổi mật khẩu tài khoản ${u.username}`); toast('Đã đổi mật khẩu');
      }, { saveLabel: 'Đổi mật khẩu' });
  },
  source() {
    const cfg = window.TN_CONFIG?.api || '';
    const sh = sheet({ title: 'Bảng tính nguồn', sub: 'Google Sheet là nơi lưu dữ liệu chính thức', size: 'md', body: `<div class="form">
      <div class="src-status">
        <span>Trạng thái: ${isRemote() ? `<b class="ok">Đã kết nối</b>` : `<b class="bad">Chưa kết nối</b> — dữ liệu hiện chỉ nằm trên máy này`}</span>
        ${isRemote() ? `<span>Lần tải gần nhất: ${DB.meta.lastSyncAt ? new Date(DB.meta.lastSyncAt).toLocaleString('vi-VN') : '—'}</span>
        <span>Thay đổi chờ gửi lên: <b>${Remote.pending}</b>${Remote.error ? ` · <span class="t-rose">${esc(Remote.error)}</span>` : ''}</span>
        <code>${esc(Remote.url)}</code>` : ''}
      </div>
      ${isRemote() ? `<div class="row-gap"><button class="btn btn--brand" type="button" id="src-pull">${icon('sync')} Tải lại dữ liệu từ bảng tính</button>${Remote.sheetUrl && isAdmin() ? `<a class="btn btn--soft" href="${esc(Remote.sheetUrl)}" target="_blank" rel="noopener">${icon('excel')} Mở bảng tính</a>` : ''}</div>` : ''}
      ${isAdmin() ? `<details ${isRemote() ? '' : 'open'}><summary class="link">Địa chỉ máy chủ bảng tính trên máy này</summary>
        <p class="muted small">Nên ghi địa chỉ vào file <b>config.js</b> trước khi đưa lên GitHub để mọi máy tự kết nối${cfg ? ' (đang có sẵn trong config.js)' : ''}. Ô dưới đây chỉ dùng để thử hoặc thay thế trên riêng máy này.</p>
        <label class="field"><span>Địa chỉ ứng dụng web Apps Script (kết thúc bằng /exec)</span><input class="inp" id="src-url" value="${esc(DB.meta.apiUrl || '')}" placeholder="${esc(cfg || 'https://script.google.com/macros/s/…/exec')}" autocomplete="off"></label>
        <div class="row-gap"><button class="btn btn--soft" type="button" id="src-test">${icon('check')} Kiểm tra</button><button class="btn btn--brand" type="button" id="src-save">Lưu và đăng nhập lại</button></div>
      </details>` : ''}
      <p class="muted small">Mọi thao tác nhận phòng, thu tiền, trả phòng… được ghi thẳng vào sheet “Sổ theo dõi” (mỗi khách một dòng). Sửa trực tiếp trên bảng tính thì ứng dụng tự cập nhật trong khoảng 20 giây. Khi mất mạng, ứng dụng vẫn ghi và tự gửi lên khi có mạng lại.</p></div>`,
      onMount: el => {
        $('#src-pull', el)?.addEventListener('click', async () => { const ok = await Remote.pull({ force: true }); toast(ok ? 'Đã tải dữ liệu mới nhất' : 'Chưa tải được: ' + (Remote.error || 'lỗi kết nối'), ok ? 'ok' : 'err'); if (ok) sh.close(); });
        $('#src-test', el)?.addEventListener('click', async () => {
          const url = v(el, 'src-url') || cfg; if (!url) return toast('Nhập địa chỉ /exec', 'err');
          try { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'ping' }) }); const j = await r.json(); toast(j.ok ? `Kết nối tốt — máy chủ phiên bản ${j.version}` : 'Máy chủ trả lỗi: ' + j.error, j.ok ? 'ok' : 'err'); }
          catch { toast('Không kết nối được địa chỉ này', 'err'); }
        });
        $('#src-save', el)?.addEventListener('click', async () => {
          const url = v(el, 'src-url');
          if (!(await confirmBox({ title: url ? 'Kết nối bảng tính nguồn?' : 'Dùng địa chỉ trong config.js?', text: 'Ứng dụng sẽ đăng xuất và tải dữ liệu từ bảng tính. Dữ liệu dùng thử trên máy này không được chuyển lên.', ok: 'Kết nối' }))) return;
          await DB.setMeta('apiUrl', url); await DB.setMeta('outbox', []); localStorage.removeItem('tn-session'); Remote.clearSession(); location.reload();
        });
      } });
  },
  backup() {
    sheet({ title: 'Sao lưu và khôi phục', size: 'sm', body: `<div class="action-list">
      <button class="btn btn--brand btn--block btn--lg" data-b="save">${icon('download')} Tải bản sao lưu (.json)</button>
      ${isRemote() ? '' : `<label class="btn btn--soft btn--block btn--lg">${icon('upload')} Khôi phục từ file sao lưu<input type="file" accept=".json,application/json" hidden id="bk-f"></label>
      <button class="btn btn--soft btn--block" data-b="demo">${icon('flag')} Tạo dữ liệu mẫu để dùng thử</button>
      <button class="btn btn--soft btn--block" data-b="undemo">${icon('x')} Xoá dữ liệu mẫu</button>
      <button class="btn btn--ghost btn--block t-rose" data-b="wipe">${icon('trash')} Xoá toàn bộ dữ liệu trên máy này</button>`}</div>
      <p class="muted small">${isRemote() ? 'Dữ liệu chính thức nằm trên Google Sheet (Google tự lưu lịch sử phiên bản: Tệp → Nhật ký phiên bản). Bản .json này là bản chụp để lưu trữ thêm.' : 'Nên tải bản sao lưu hằng tuần và lưu ở Google Drive/Zalo Cloud.'} File chứa thông tin cá nhân của khách — cất giữ cẩn thận.</p>`,
      onMount: (el, sh) => {
        el.addEventListener('click', async e => {
          const b = e.target.closest('[data-b]')?.dataset.b; if (!b) return;
          if (b === 'save') { downloadBlob(new Blob([JSON.stringify(snapshot())], { type: 'application/json' }), `ThaoNguyen_saoluu_${ymd()}.json`); await log('export', 'backup', 'Tải bản sao lưu dữ liệu'); toast('Đã tải bản sao lưu'); }
          if (b === 'demo') { await makeDemo(); toast('Đã tạo dữ liệu mẫu'); sh.close(); App.refresh(); }
          if (b === 'undemo') { const xs = DB.list('stays').filter(s => s.demo); for (const s of xs) await DB.remove('stays', s.id); toast(`Đã xoá ${xs.length} lượt mẫu`); App.refresh(); }
          if (b === 'wipe') {
            const pw = await confirmBox({ title: 'Xoá toàn bộ dữ liệu?', text: 'Mọi lượt lưu trú, tài khoản, lịch sử trên máy này sẽ bị xoá. Nhập mật khẩu quản trị để xác nhận.', input: { label: 'Mật khẩu của bạn', type: 'password' }, ok: 'Xoá vĩnh viễn', danger: true });
            if (!pw) return; const u = DB.get('users', DB.user.id); if (await hashPass(pw, u.salt) !== u.passHash) return toast('Sai mật khẩu', 'err');
            await DB.wipe(); location.reload();
          }
        });
        if ($('#bk-f', el)) $('#bk-f', el).onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          try { const snap = JSON.parse(await f.text()); if (!(await confirmBox({ title: 'Khôi phục dữ liệu?', text: `Dữ liệu hiện tại trên máy sẽ được thay bằng bản sao lưu lúc ${new Date(snap.exportedAt).toLocaleString('vi-VN')}.`, ok: 'Khôi phục', danger: true }))) return; await restore(snap); await log('restore', 'backup', 'Khôi phục dữ liệu từ file sao lưu'); toast('Đã khôi phục'); setTimeout(() => location.reload(), 600); }
          catch (err) { toast(err.message || 'File không hợp lệ', 'err'); }
        };
      } });
  },
  theme() { App.themeSheet(); },
  about() {
    sheet({ title: 'Giới thiệu', size: 'sm', body: `<div class="about"><span class="brand-mark brand-mark--xl" aria-hidden="true"></span><h3>Sổ lưu trú Thảo Nguyên</h3><p class="muted">Phiên bản ${VERSION}</p>
      <h4>Cài lên màn hình chính</h4><p><b>Android (Chrome):</b> mở menu ⋮ → “Thêm vào màn hình chính” hoặc “Cài đặt ứng dụng”.<br><b>iPhone (Safari):</b> bấm nút Chia sẻ → “Thêm vào MH chính”.<br><b>Máy tính (Chrome/Edge):</b> bấm biểu tượng cài đặt ở thanh địa chỉ.</p>
      <h4>Phím tắt trên máy tính</h4><p><kbd>N</kbd> nhận phòng · <kbd>/</kbd> tìm khách · <kbd>Esc</kbd> đóng cửa sổ</p>
      <h4>Dữ liệu</h4><p class="muted small">${isRemote() ? 'Dữ liệu chính thức nằm trên Google Sheet “Sổ theo dõi khách lưu trú” của khách sạn; máy giữ bản sao để mở nhanh và dùng khi mất mạng.' : 'Chưa kết nối bảng tính nguồn: dữ liệu đang lưu trong trình duyệt của máy này.'} Ứng dụng hỗ trợ theo dõi nội bộ; việc khai báo lưu trú vẫn thực hiện trên hệ thống theo quy định.</p></div>` });
  },
};

function editRoom(r, done) {
  const st = DB.settings(); const isNew = !r; r = r || { no: '', floor: 1, type: st.roomTypes[0], rate: 0, hourFirst: 0, hourNext: 0, status: 'clean', note: '' };
  const sh = formSheet(isNew ? 'Thêm phòng' : `Phòng ${r.no}`, `<div class="form"><div class="grid g2"><label class="field"><span>Số phòng *</span><input class="inp" id="e-no" value="${esc(r.no)}" autofocus></label><label class="field"><span>Tầng</span><input class="inp" id="e-f" type="number" value="${esc(r.floor)}"></label>
    <label class="field" style="grid-column:1/-1"><span>Loại phòng</span><select class="inp" id="e-t">${[...new Set([...st.roomTypes, r.type])].map(t => `<option ${t === r.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="field"><span>Giá mỗi đêm</span><input class="inp" id="e-r" data-money inputmode="numeric" value="${r.rate}"></label><label class="field"><span>Giá ${st.hourBlock} giờ đầu</span><input class="inp" id="e-h1" data-money inputmode="numeric" value="${r.hourFirst}"></label>
    <label class="field"><span>Mỗi giờ tiếp theo</span><input class="inp" id="e-h2" data-money inputmode="numeric" value="${r.hourNext}"></label></div>
    <label class="field"><span>Ghi chú phòng</span><input class="inp" id="e-n" value="${esc(r.note || '')}" placeholder="View sông, có bồn tắm…"></label>
    ${!isNew ? `<button type="button" class="btn btn--ghost t-rose" id="e-del">${icon('trash')} Xoá phòng</button>` : ''}</div>`,
    async el => {
      const no = v(el, 'e-no'); if (!no) return toast('Nhập số phòng', 'err'), false;
      if (DB.list('rooms').some(x => x.no === no && x.id !== r.id)) return toast('Số phòng đã tồn tại', 'err'), false;
      Object.assign(r, { no, floor: +v(el, 'e-f') || 1, type: v(el, 'e-t'), rate: moneyVal($('#e-r', el)), hourFirst: moneyVal($('#e-h1', el)), hourNext: moneyVal($('#e-h2', el)), note: v(el, 'e-n') });
      await DB.put('rooms', r); await log('settings', 'room', `${isNew ? 'Thêm' : 'Sửa'} phòng ${no}: ${money(r.rate)}/đêm`); toast('Đã lưu phòng'); done();
    }, { size: 'sm', onMount: (el, s) => $('#e-del', el)?.addEventListener('click', async () => {
      if (DB.list('stays').some(x => x.roomId === r.id && ['staying', 'booked'].includes(x.status))) return toast('Phòng đang có khách hoặc lượt đặt', 'err');
      if (!(await confirmBox({ title: `Xoá phòng ${r.no}?`, text: 'Các lượt lưu trú cũ vẫn giữ số phòng.', ok: 'Xoá', danger: true }))) return;
      await DB.remove('rooms', r.id); await log('settings', 'room', `Xoá phòng ${r.no}`); s.close(); done(); App.refresh();
    }) });
}
function bulkPrice(done) {
  const st = DB.settings();
  formSheet('Đổi giá hàng loạt', `<div class="form"><label class="field"><span>Áp dụng cho loại phòng</span><select class="inp" id="bp-t">${st.roomTypes.map(t => `<option>${esc(t)}</option>`).join('')}</select></label><div class="grid g3"><label class="field"><span>Giá đêm</span><input class="inp" id="bp-r" data-money inputmode="numeric"></label><label class="field"><span>${st.hourBlock} giờ đầu</span><input class="inp" id="bp-h1" data-money inputmode="numeric"></label><label class="field"><span>Giờ tiếp</span><input class="inp" id="bp-h2" data-money inputmode="numeric"></label></div><p class="muted small">Để trống ô nào thì giữ nguyên giá đó. Lượt đang ở giữ giá lúc nhận phòng.</p></div>`,
    async el => { const t = v(el, 'bp-t'); const r = moneyVal($('#bp-r', el)), h1 = moneyVal($('#bp-h1', el)), h2 = moneyVal($('#bp-h2', el)); let n = 0; for (const x of DB.list('rooms').filter(x => x.type === t)) { if (r) x.rate = r; if (h1) x.hourFirst = h1; if (h2) x.hourNext = h2; await DB.put('rooms', x); n++; } await log('settings', 'room', `Đổi giá hàng loạt ${n} phòng loại ${t}`); toast(`Đã cập nhật ${n} phòng`); done(); }, { size: 'sm' });
}
function editProduct(p, done) {
  const isNew = !p; p = p || { name: '', price: 0, active: true, sort: DB.list('products').length };
  formSheet(isNew ? 'Thêm mặt hàng' : p.name, `<div class="form"><label class="field"><span>Tên mặt hàng</span><input class="inp" id="p-n" value="${esc(p.name)}" autofocus></label><label class="field"><span>Đơn giá</span><input class="inp" id="p-p" data-money inputmode="numeric" value="${p.price}"></label><label class="field"><span>Thứ tự hiển thị</span><input class="inp" id="p-s" type="number" value="${p.sort ?? 0}"></label><label class="switch"><input type="checkbox" id="p-a" ${p.active !== false ? 'checked' : ''}><span class="switch__ui"></span><span><b>Đang bán</b><small>Tắt để ẩn khỏi biểu mẫu nhận phòng (số liệu cũ vẫn giữ)</small></span></label></div>`,
    async el => { const n = v(el, 'p-n'); if (!n) return toast('Nhập tên mặt hàng', 'err'), false; Object.assign(p, { name: n, price: moneyVal($('#p-p', el)), sort: +v(el, 'p-s') || 0, active: $('#p-a', el).checked }); await DB.put('products', p); await log('settings', 'product', `${isNew ? 'Thêm' : 'Sửa'} mặt hàng ${n}: ${money(p.price)} đ`); toast('Đã lưu'); done(); }, { size: 'sm' });
}
function editUser(u, done) {
  const isNew = !u; const self = u?.id === DB.user.id;
  const sh = formSheet(isNew ? 'Thêm tài khoản' : u.name, `<div class="form"><label class="field"><span>Họ tên</span><input class="inp" id="u-n" value="${esc(u?.name || '')}" autofocus></label>
    <label class="field"><span>Tên đăng nhập</span><input class="inp" id="u-u" value="${esc(u?.username || '')}" ${isNew ? '' : 'readonly'} autocapitalize="none" autocomplete="off"></label>
    <label class="field"><span>Vai trò</span><select class="inp" id="u-r" ${self || u?.id === 'u-admin' ? 'disabled' : ''}>${Object.entries(ROLES).filter(([k]) => k !== 'admin' || isAdmin()).map(([k, l]) => `<option value="${k}" ${u?.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field"><span>${isNew ? 'Mật khẩu (ít nhất 6 ký tự)' : 'Đặt lại mật khẩu (để trống nếu giữ nguyên)'}</span><input class="inp" id="u-p" type="password" autocomplete="new-password"></label>
    ${!isNew && !self && u.id !== 'u-admin' ? `<label class="switch"><input type="checkbox" id="u-a" ${u.active ? 'checked' : ''}><span class="switch__ui"></span><span><b>Cho phép đăng nhập</b><small>Tắt khi nhân viên nghỉ việc — lịch sử thao tác vẫn giữ</small></span></label>` : ''}</div>`,
    async el => {
      const name = v(el, 'u-n'), username = (v(el, 'u-u') || '').toLowerCase(), pw = $('#u-p', el).value;
      if (!name || !username) return toast('Nhập họ tên và tên đăng nhập', 'err'), false;
      if (!/^[a-z0-9._-]{3,}$/.test(username)) return toast('Tên đăng nhập: chữ thường không dấu, số, ít nhất 3 ký tự', 'err'), false;
      if (isNew) {
        if (DB.list('users', true).some(x => x.username === username)) return toast('Tên đăng nhập đã có', 'err'), false;
        if (pw.length < 6) return toast('Mật khẩu cần ít nhất 6 ký tự', 'err'), false;
        await DB.put('users', await makeUser({ username, name, role: v(el, 'u-r'), password: pw })); await log('create', 'user', `Tạo tài khoản ${username} (${ROLES[v(el, 'u-r')]})`);
      } else {
        u.name = name; if (!self && u.id !== 'u-admin') u.role = v(el, 'u-r');
        if (pw) { if (pw.length < 6) return toast('Mật khẩu cần ít nhất 6 ký tự', 'err'), false; u.salt = uid(); u.passHash = await hashPass(pw, u.salt); }
        const a = $('#u-a', el); if (a) u.active = a.checked;
        await DB.put('users', u); await log('update', 'user', `Cập nhật tài khoản ${u.username}${pw ? ' (đặt lại mật khẩu)' : ''}`);
        if (self) DB.user = u;
      }
      toast('Đã lưu tài khoản'); done();
    }, { size: 'sm' });
}

/* Dữ liệu mẫu để dùng thử */
async function makeDemo() {
  const names = [['NGUYỄN VĂN AN', 'Nam', 'Phường 5, TP. Cà Mau, Cà Mau'], ['TRẦN THỊ BÍCH', 'Nữ', 'Xã Tân Thành, TP. Cà Mau'], ['LÊ HOÀNG PHÚC', 'Nam', 'Phường 1, Bạc Liêu'], ['PHẠM MINH THƯ', 'Nữ', 'Ninh Kiều, Cần Thơ'], ['VÕ QUỐC KHÁNH', 'Nam', 'Quận 7, TP. Hồ Chí Minh'], ['HUỲNH NGỌC HÂN', 'Nữ', 'Thị trấn Năm Căn, Cà Mau'], ['ĐẶNG TUẤN KIỆT', 'Nam', 'Long Xuyên, An Giang'], ['JOHN SMITH', 'Nam', 'Sydney', 'Úc']];
  const rooms = sortRooms(DB.list('rooms')); const prods = DB.list('products');
  const now = new Date(); let k = 0;
  const mk = async (daysAgo, nights, roomIdx, status, gi, extra = {}) => {
    const r = rooms[roomIdx % rooms.length]; const ci = addDays(now, -daysAgo); ci.setHours(13 + (k % 8), (k * 17) % 60, 0, 0); if (status === 'staying' && ci > now) { ci.setTime(now - 36e5 * (1 + k % 3)); }
    const co = addDays(ci, nights); co.setHours(11, 30, 0, 0);
    const g = names[gi % names.length]; const gs = [{ id: uid(), name: g[0], idType: g[3] ? 'Hộ chiếu' : 'CCCD', idNo: g[3] ? 'PA' + (1234567 + k) : `0961${String(90000000 + k * 7919).slice(0, 8)}`, dob: `19${70 + (k * 3) % 30}-0${1 + k % 9}-1${k % 9}`, gender: g[1], nationality: g[3] || 'Việt Nam', address: g[2], phone: '09' + String(10000000 + k * 3331).slice(0, 8) }];
    if (extra.two) gs.push({ ...gs[0], id: uid(), name: names[(gi + 3) % 7][0], gender: names[(gi + 3) % 7][1], idNo: `0961${String(80000000 + k * 7717).slice(0, 8)}` });
    const s = { type: extra.group ? 'doan' : 'le', groupName: extra.group || '', roomId: r.id, roomNo: r.no, roomType: r.type, status, checkIn: toLocal(ci), checkOutPlan: toLocal(co), rateType: 'night', rate: r.rate, hourFirst: r.hourFirst, hourNext: r.hourNext, guests: gs,
      items: prods.map((p, i) => ({ productId: p.id, name: p.name, price: p.price, qty: (k + i) % 3 === 0 ? 1 + (k % 2) : 0 })), surcharge: 0, discount: 0, payments: [], declared: status !== 'staying' || k % 3 !== 0, note: '', demo: true };
    if (status === 'out') { s.checkOut = toLocal(co); const c = (await import('./core.js')).calcStay(s); s.payments = [{ id: uid(), method: k % 2 ? 'cash' : 'transfer', amount: k % 5 === 0 ? c.total - 50000 : c.total, at: toLocal(co), by: 'admin', byName: 'Quản trị viên', saved: true }]; }
    if (status === 'staying' && k % 2) s.payments = [{ id: uid(), method: 'cash', amount: r.rate, at: toLocal(ci), by: 'admin', byName: 'Quản trị viên', saved: true }];
    s.code = nextCode(s.checkIn); k++; await DB.put('stays', s);
  };
  for (let d = 26; d >= 2; d--) await mk(d, 1 + (d % 3), d * 3, 'out', d);
  for (let i = 0; i < 5; i++) await mk(i % 2, 1 + (i % 2), i * 2, 'staying', i, { two: i === 1, group: i === 1 ? 'Đoàn khảo sát Công ty Mekong' : '' });
  await mk(-1, 2, 11, 'booked', 2); await mk(0, 1, 13, 'booked', 5);
  const r = DB.get('rooms', rooms[1].id); r.status = 'dirty'; await DB.put('rooms', r);
  await log('create', 'demo', 'Tạo dữ liệu mẫu để dùng thử');
}
