/* Quét mã QR trên CCCD gắn chip để tự điền thông tin khách */
import { sheet, toast, icon, loadScript, $ } from './ui.js';

/* Mã QR CCCD: số CCCD|số CMND cũ|Họ tên|ddmmyyyy|Giới tính|Địa chỉ|Ngày cấp */
export function parseCCCD(text) {
  const p = String(text || '').trim().split('|');
  if (p.length < 6 || !/^\d{12}$/.test(p[0])) return null;
  const dob = /^\d{8}$/.test(p[3]) ? `${p[3].slice(4)}-${p[3].slice(2, 4)}-${p[3].slice(0, 2)}` : '';
  return { idNo: p[0], oldId: p[1] || '', name: (p[2] || '').toUpperCase(), dob, gender: p[4] || '', address: p[5] || '' };
}

async function decodeCanvas(cv) {
  await loadScript('assets/vendor/jsqr.js');
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const r = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return r?.data || null;
}

export function scanCCCD() {
  return new Promise(resolve => {
    let stream = null, done = false, timer = null, detector = null;
    const finish = (val) => { if (done) return; done = true; stopCam(); sh.close(); resolve(val); };
    const stopCam = () => { clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); stream = null; };
    const sh = sheet({
      title: 'Quét CCCD', sub: 'Đưa mã QR ở góc trên bên phải mặt trước thẻ vào khung', size: 'sm', cls: 'is-scan',
      body: `<div class="scan-view"><video id="sc-v" playsinline muted></video><span class="scan-frame" aria-hidden="true"></span><p class="scan-msg" id="sc-msg">Đang mở camera…</p></div>
        <canvas id="sc-c" hidden></canvas>
        <div class="scan-alt">
          <label class="btn btn--soft">${icon('upload')} Chọn ảnh chụp thẻ<input type="file" accept="image/*" id="sc-f" hidden></label>
          <details><summary>Dán nội dung mã QR</summary><textarea class="inp" id="sc-t" rows="3" placeholder="001099012345||NGUYEN VAN A|01011990|Nam|Địa chỉ…|01012021"></textarea><button class="btn btn--soft btn--sm" id="sc-tok" type="button">Dùng nội dung này</button></details>
        </div>`,
      onClose: () => { stopCam(); if (!done) { done = true; resolve(null); } },
      onMount: async el => {
        const v = $('#sc-v', el), cv = $('#sc-c', el), msg = $('#sc-msg', el);
        const handle = txt => { const info = parseCCCD(txt); if (info) { navigator.vibrate?.(60); finish(info); } else { msg.textContent = 'Mã QR không phải CCCD — thử lại'; } };
        $('#sc-f', el).onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          const bmp = await createImageBitmap(f); const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
          cv.width = bmp.width * sc; cv.height = bmp.height * sc; cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
          const t = await decodeCanvas(cv); t ? handle(t) : toast('Không đọc được mã QR trong ảnh — chụp gần và rõ hơn', 'err');
        };
        $('#sc-tok', el).onclick = () => handle($('#sc-t', el).value);
        if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = 'Thiết bị không hỗ trợ camera — hãy chọn ảnh chụp thẻ.'; return; }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
          if (done) return stopCam();
          v.srcObject = stream; await v.play(); msg.textContent = 'Giữ thẻ cách camera khoảng 10–15 cm';
        } catch { msg.textContent = 'Chưa được cấp quyền camera — hãy cho phép hoặc chọn ảnh chụp thẻ.'; return; }
        if ('BarcodeDetector' in window) { try { if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch { } }
        const tick = async () => {
          if (done || !stream) return;
          try {
            if (v.readyState >= 2) {
              let txt = null;
              if (detector) { const r = await detector.detect(v); txt = r[0]?.rawValue; }
              else {
                const s = Math.min(v.videoWidth, v.videoHeight) * 0.75; const sx = (v.videoWidth - s) / 2, sy = (v.videoHeight - s) / 2;
                const out = Math.min(900, s); cv.width = out; cv.height = out;
                cv.getContext('2d', { willReadFrequently: true }).drawImage(v, sx, sy, s, s, 0, 0, out, out);
                txt = await decodeCanvas(cv);
              }
              if (txt) handle(txt);
            }
          } catch (e) { console.warn(e); }
          timer = setTimeout(tick, detector ? 120 : 220);
        };
        tick();
      },
    });
  });
}
