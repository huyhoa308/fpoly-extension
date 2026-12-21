// Phần nền của mô-đun Coi thi e360 (gốc: E360 Proctor Theme của ngaymajahve093, dùng với sự đồng ý của tác giả).
// Kiểm tra / cập nhật bản mới dùng chung kênh của Trợ lý GV Poly (checkUpdate, doUpdate, HOME, ZIP_URL trong bg.js).
(() => {
  let gtTab = 0, gtBusy = null;
  async function gtFetch() {
    const now = Date.now(), st = await chrome.storage.local.get(['e360x-gt-try', 'e360x-gt-tab']);
    if (now - (st['e360x-gt-try'] || 0) < 60e3) return { ok: false, skip: true };
    await chrome.storage.local.set({ 'e360x-gt-try': now });
    let why = '';
    try {
      const r = await fetch('https://gv.poly.edu.vn/admin', { credentials: 'include', cache: 'no-store' });
      const html = await r.text();
      if (/Giám thị 2/.test(html)) return { ok: true, html };
      why = 'fetch ' + r.status + ' ' + r.url.split('?')[0];
    } catch (e) { why = String(e.message || e); }
    await chrome.storage.local.set({ 'e360x-gt-err': why + ' @' + new Date().toISOString() });
    if (now - (st['e360x-gt-tab'] || 0) < 30 * 60e3) return { ok: false, error: why };
    const open = await chrome.tabs.query({ url: 'https://gv.poly.edu.vn/*' }).catch(() => []);
    if (open.length) return { ok: false, error: why };
    await chrome.storage.local.set({ 'e360x-gt-tab': now });
    const tab = await chrome.tabs.create({ url: 'https://gv.poly.edu.vn/admin', active: false }).catch(() => null);
    if (!tab) return { ok: false, error: why };
    gtTab = tab.id;
    setTimeout(() => { if (gtTab === tab.id) { chrome.tabs.remove(tab.id, () => void chrome.runtime.lastError); gtTab = 0; } }, 40000);
    return { ok: false, opened: true, error: why };
  }

  // Tải bộ cài CaiDat.bat (bật cập nhật một chạm) từ trang giới thiệu rồi mở luôn
  async function setupFile() {
    const id = await chrome.downloads.download({ url: HOME + 'CaiDat.bat', filename: 'CaiDat-TroLyGVPoly.bat', conflictAction: 'overwrite', saveAs: false });
    const state = await new Promise((res) => {
      const t = setTimeout(() => { chrome.downloads.onChanged.removeListener(on); res('timeout'); }, 120000);
      function on(d) {
        if (d.id !== id || !d.state) return;
        if (d.state.current === 'complete' || d.state.current === 'interrupted') { clearTimeout(t); chrome.downloads.onChanged.removeListener(on); res(d.state.current); }
      }
      chrome.downloads.onChanged.addListener(on);
      chrome.downloads.search({ id }).then((r) => { if (r[0] && r[0].state !== 'in_progress') { clearTimeout(t); chrome.downloads.onChanged.removeListener(on); res(r[0].state); } });
    });
    if (state !== 'complete') return { ok: false, error: state === 'timeout' ? 'Chưa giữ file tải về (bấm "Giữ lại" ở thanh tải xuống của Chrome)' : 'Tải file bị huỷ' };
    try { await chrome.downloads.open(id); return { ok: true, opened: true }; }
    catch (e) { chrome.downloads.show(id); return { ok: true, opened: false }; }
  }

  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('e360x-')) return;
    if (msg.type === 'e360x-check') {
      checkUpdate(!!msg.force).then(
        (r) => reply(Object.assign({ notes: '', zip: ZIP_URL, page: HOME }, r)),
        (e) => reply({ error: String(e.message || e), current: chrome.runtime.getManifest().version, zip: ZIP_URL, page: HOME }));
      return true;
    }
    if (msg.type === 'e360x-update') { doUpdate().then(reply); return true; }
    if (msg.type === 'e360x-open') {
      chrome.runtime.sendNativeMessage('com.diemdanh.updater', { cmd: 'open' }).then(
        (r) => reply(r || { ok: false, error: 'Không nhận được phản hồi' }),
        (e) => reply({ ok: false, needSetup: /not found|forbidden|not allowed/i.test(e.message || ''), error: e.message }));
      return true;
    }
    if (msg.type === 'e360x-setup') { setupFile().then(reply, (e) => reply({ ok: false, error: String(e.message || e) })); return true; }
    if (msg.type === 'e360x-reload') { reply({ ok: true }); setTimeout(() => chrome.runtime.reload(), 150); return; }
    if (msg.type === 'e360x-gt') {
      // Lấy bảng "Lịch thi 7 ngày tới" trên gv.poly bằng phiên đăng nhập sẵn có; không đăng nhập hộ.
      if (!gtBusy) gtBusy = gtFetch().finally(() => { gtBusy = null; });
      gtBusy.then(reply, (e) => reply({ ok: false, error: String(e && e.message || e) }));
      return true;
    }
    if (msg.type === 'e360x-gt-done') {
      if (sender.tab && sender.tab.id === gtTab) { chrome.tabs.remove(gtTab, () => void chrome.runtime.lastError); gtTab = 0; }
    }
  });
})();
