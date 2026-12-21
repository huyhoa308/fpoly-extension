importScripts('shared.js');

// Mở trang báo cáo; "Cập nhật ngay" thì nhờ tab gv.poly đang mở chạy cập nhật.
const REPORT = chrome.runtime.getURL('report.html');

function openReport() {
  return chrome.tabs.create({ url: REPORT });
}

async function syncNow() {
  const tabs = await chrome.tabs.query({ url: 'https://gv.poly.edu.vn/*' });
  for (const t of tabs) {
    try {
      return await chrome.tabs.sendMessage(t.id, { type: 'syncNow' });
    } catch (e) { /* tab chưa có content script (mở trước khi cài) -> thử tab khác */ }
  }
  // Không có tab gv.poly: mở một tab nền, content script sẽ cập nhật ngay khi tải xong.
  await chrome.storage.local.set({ forceNext: true });
  await chrome.tabs.create({ url: 'https://gv.poly.edu.vn/teacher/my_class', active: false });
  return { ok: true, opened: true };
}

// (Tùy chọn) Gửi file txt sang chương trình lưu file trên máy (host/dd_host.py) nếu máy đó có cài.
// Máy không cài thì bỏ qua lặng lẽ: extension vẫn dùng đủ các tính năng khác.
async function exportFiles(ids, force) {
  const { classes = {}, slots = [] } = await chrome.storage.local.get(['classes', 'slots']);
  const all = Object.values(classes).filter(c => c.students);
  const pick = ids && ids.length ? all.filter(c => ids.includes(c.id)) : all.filter(c => DD.isActive(c));
  if (!pick.length) return { ok: true, summary: 'Không có lớp nào để lưu' };
  // Mỗi lớp: file txt + số điện thoại (cập nhật ThongTinLienLac.xlsx) + 1 dòng cho sheet "Lịch học"
  const files = pick.map(c => ({
    folder: DD.folderName(c), file: DD.fileName(c, all), text: DD.buildTxt(c),
    lop: c.name, contacts: c.contacts || [], lich: DD.lichHoc(c, slots)
  }));
  let res;
  try {
    res = await chrome.runtime.sendNativeMessage('com.diemdanh.poly', { type: 'save', files, force: !!force });
  } catch (e) {
    if (/not found|forbidden|not allowed/i.test(e.message || '')) {   // máy không cài chương trình lưu file
      await chrome.storage.local.set({ saveHost: false });
      return { ok: true, noHost: true };
    }
    res = { ok: false, error: 'Chương trình lưu file lỗi: ' + e.message };
  }
  await chrome.storage.local.set({ saveHost: true });
  if (res && res.results) {
    const written = res.results.filter(r => r.written || r.contactsChanged || r.lichChanged).length;
    const newPhones = res.results.reduce((n, r) => n + (r.contactsAdded || 0) + (r.contactsUpdated || 0), 0);
    const errs = res.results.filter(r => !r.ok || r.excel === false || r.contactsError || r.lichError);
    const folders = [...new Set(res.results.map(r => r.folder))].join(', ');
    res.summary = errs.length
      ? errs.map(r => r.file + ': ' + (r.error || r.contactsError || r.lichError || r.excelMsg)).join(' | ')
      : (written ? `Đã cập nhật ${written} lớp trong ${folders}` + (newPhones ? ` (${newPhones} SĐT mới/đổi)` : '') : `File trong ${folders} đã mới nhất`);
    res.ok = !errs.length;
  }
  await chrome.storage.local.set({ lastExport: { t: Date.now(), ok: !!(res && res.ok), summary: res && (res.summary || res.error) } });
  return res;
}

// Mở thư mục lưu file của block đang dạy (block mới nhất có lớp đang dạy)
async function openFolder() {
  const { classes = {} } = await chrome.storage.local.get('classes');
  const act = Object.values(classes).filter(c => c.students && DD.isActive(c)).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  const folder = act.length ? DD.folderName(act[0]) : '';
  try {
    return await chrome.runtime.sendNativeMessage('com.diemdanh.poly', { type: 'open', folder });
  } catch (e) {
    if (/not found|forbidden|not allowed/i.test(e.message || '')) await chrome.storage.local.set({ saveHost: false });
    return { ok: false, error: 'Chưa cài chương trình lưu file: ' + e.message };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg) return;
  if (msg.type === 'openFolder') { openFolder().then(reply); return true; }
  if (msg.type === 'checkUpdate') { checkUpdate(!!msg.force).then(reply, e => reply({ error: e.message, current: chrome.runtime.getManifest().version })); return true; }
  if (msg.type === 'doUpdate') { doUpdate().then(reply); return true; }
  if (msg.type === 'export') { exportFiles(msg.ids, msg.force).then(reply, e => reply({ ok: false, error: e.message })); return true; }
  if (msg.type === 'openReport') { openReport(); return; }
  if (msg.type === 'syncNow') { syncNow().then(reply, e => reply({ ok: false, error: e.message })); return true; }
});

// ===== Nhắc điểm danh: kiểm tra mỗi phút theo lịch dạy đã lưu =====
const NOTIF_URL = 'https://gv.poly.edu.vn/admin';

async function checkReminders() {
  if (!(await modulesOn()).dd) { await chrome.action.setBadgeText({ text: '' }); return; }
  const { classes = {}, slots = [], todayStatus, quickAt, lastSync } =
    await chrome.storage.local.get(['classes', 'slots', 'todayStatus', 'quickAt', 'lastSync']);
  const plan = DD.todayPlan(classes, slots, todayStatus);
  const now = new Date();
  const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const minus = (t, m) => { const [h, mi] = t.split(':').map(Number); const x = h * 60 + mi - m; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
  const due = plan.filter(p => !p.done && !p.closed && hm >= minus(p.start, 5) && hm <= p.end);
  await chrome.action.setBadgeBackgroundColor({ color: '#d93025' });
  await chrome.action.setBadgeText({ text: due.length ? String(due.length) : '' });
  await chrome.action.setTitle({ title: due.length ? 'Chưa điểm danh: ' + due.map(p => p.cls + ' (ca ' + p.ca + ')').join(', ') : 'Trợ lý GV Poly' });

  const { notified = {} } = await chrome.storage.local.get('notified');
  const today = DD.today();
  const fresh = Math.max(quickAt || 0, lastSync || 0);
  const at = fresh ? new Date(fresh).toTimeString().slice(0, 5) : '?';
  let changed = false;
  for (const p of due) {
    const k1 = today + '|' + p.cls + '|' + p.code + '|start';
    const k2 = today + '|' + p.cls + '|' + p.code + '|end';
    if (!notified[k1] && hm >= p.start) {
      chrome.notifications.create(k1, { type: 'basic', iconUrl: 'icons/icon128.png', title: 'Đến giờ dạy ' + p.cls + ' · ' + p.code,
        message: `Ca ${p.ca} (${p.start}–${p.end}) phòng ${p.room}. Nhớ điểm danh nhé!`, priority: 2 });
      notified[k1] = 1; changed = true;
    }
    if (!notified[k2] && hm >= minus(p.end, 30)) {
      chrome.notifications.create(k2, { type: 'basic', iconUrl: 'icons/icon128.png', title: 'Sắp hết ca: ' + p.cls + ' chưa thấy điểm danh',
        message: `Ca ${p.ca} kết thúc lúc ${p.end}. Dữ liệu cập nhật lúc ${at} — bấm để mở gv.poly kiểm tra.`, priority: 2, requireInteraction: true });
      notified[k2] = 1; changed = true;
    }
  }
  if (changed) {
    for (const k of Object.keys(notified)) if (!k.startsWith(today)) delete notified[k];
    await chrome.storage.local.set({ notified });
  }
}

chrome.notifications.onClicked.addListener(id => { chrome.tabs.create({ url: id.startsWith('hw|') ? REPORT : NOTIF_URL }); chrome.notifications.clear(id); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'dd-remind') checkReminders(); });
chrome.runtime.onInstalled.addListener(() => chrome.alarms.create('dd-remind', { periodInMinutes: 1 }));
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('dd-remind', { periodInMinutes: 1 }));
chrome.storage.onChanged.addListener(ch => { if (ch.classes || ch.slots || ch.todayStatus) checkReminders(); });
chrome.alarms.get('dd-remind', a => { if (!a) chrome.alarms.create('dd-remind', { periodInMinutes: 1 }); });

// ===== Cập nhật bản mới từ GitHub =====
const REPO = 'huyhoa308/fpoly-extension';
const HOME = 'https://huyhoa308.github.io/fpoly-extension/';
const ZIP_URL = 'https://codeload.github.com/' + REPO + '/zip/refs/heads/main';
const MANIFEST_URL = 'https://raw.githubusercontent.com/' + REPO + '/main/manifest.json';

function newer(a, b) {   // a mới hơn b?
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
  return false;
}

async function checkUpdate(force) {
  const current = chrome.runtime.getManifest().version;
  let { upd } = await chrome.storage.local.get('upd');
  if (force || !upd || Date.now() - upd.at > 6 * 3600e3) {
    const r = await fetch(MANIFEST_URL + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('Không kiểm tra được bản mới (GitHub ' + r.status + ')');
    upd = { at: Date.now(), latest: String((await r.json()).version || '') };
    await chrome.storage.local.set({ upd });
  }
  const has = !!upd.latest && newer(upd.latest, current);
  chrome.action.setBadgeText({ text: has ? 'MỚI' : '' }).catch(() => {});
  return { current, latest: upd.latest || current, hasUpdate: has, home: HOME };
}

// Cập nhật một chạm: chương trình nhỏ trên máy (cài bởi CaiDat.bat) tải bản mới, chép đè rồi extension tự tải lại
async function doUpdate() {
  try {
    const r = await chrome.runtime.sendNativeMessage('com.diemdanh.updater', { cmd: 'update' });
    if (r && r.ok) {
      await chrome.storage.local.remove('upd');
      setTimeout(() => chrome.runtime.reload(), 800);
    }
    return r || { ok: false, error: 'Không nhận được phản hồi' };
  } catch (e) {
    const needSetup = /not found|forbidden|not allowed/i.test(e.message || '');
    if (needSetup) chrome.tabs.create({ url: HOME + '#cap-nhat' });
    return { ok: false, needSetup, error: needSetup ? 'Máy này chưa bật cập nhật một chạm. Đã mở trang hướng dẫn: tải và chạy CaiDat.bat một lần.' : e.message };
  }
}

chrome.alarms.get('dd-upd', a => { if (!a) chrome.alarms.create('dd-upd', { periodInMinutes: 360, delayInMinutes: 1 }); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'dd-upd') checkUpdate(false).catch(() => {}); });

// Máy có cài chương trình lưu file (chỉ máy tác giả) thì hiện nút Thư mục / Lưu file
async function detectSaveHost() {
  try { await chrome.runtime.sendNativeMessage('com.diemdanh.poly', { type: 'ping' }); await chrome.storage.local.set({ saveHost: true }); }
  catch (e) { if (/not found|forbidden|not allowed/i.test(e.message || '')) await chrome.storage.local.set({ saveHost: false }); }
}
chrome.runtime.onInstalled.addListener(detectSaveHost);
chrome.runtime.onStartup.addListener(detectSaveHost);

// ===== Bật/tắt từng phần: Điểm danh (gv.poly) và Coi thi e360 =====
// Script chạy trên trang được đăng ký động theo Cài đặt, nên phần đã tắt hoàn toàn không chạy.
const MODULES_DEFAULT = { dd: true, e360: true };
const MODULE_SCRIPTS = {
  dd: [
    { id: 'dd-page', matches: ['https://gv.poly.edu.vn/*'], js: ['pagefetch.js'], runAt: 'document_start', world: 'MAIN' },
    { id: 'dd-sync', matches: ['https://gv.poly.edu.vn/*'], js: ['shared.js', 'sync.js'], runAt: 'document_idle' },
    { id: 'dd-login', matches: ['https://gv.poly.edu.vn/*'], js: ['autologin.js'], runAt: 'document_idle' },
    { id: 'dd-login-google', matches: ['https://accounts.google.com/*'], js: ['autologin-google.js'], runAt: 'document_idle' },
    { id: 'en-hook', matches: ['https://edunext.fpl.edu.vn/*'], js: ['edunext-hook.js'], runAt: 'document_start', world: 'MAIN' },
    { id: 'en-data', matches: ['https://edunext.fpl.edu.vn/*'], js: ['edunext.js'], runAt: 'document_start' }
  ],
  e360: [
    { id: 'e360-ui', matches: ['https://e360.poly.edu.vn/Proctor/*', 'https://e360.poly.edu.vn/proctor/*'], css: ['e360/content.css'], js: ['e360/content.js'], runAt: 'document_start', allFrames: true },
    { id: 'e360-checkin', matches: ['https://e360.poly.edu.vn/Proctor/Checkin*', 'https://e360.poly.edu.vn/proctor/checkin*', 'https://e360.poly.edu.vn/Proctor/CheckIn*'], js: ['e360/main.js'], runAt: 'document_idle', world: 'MAIN' },
    { id: 'e360-gv', matches: ['https://gv.poly.edu.vn/admin*'], js: ['e360/gv.js'], runAt: 'document_idle' }
  ]
};

async function modulesOn() {
  const { modules } = await chrome.storage.local.get('modules');
  return Object.assign({}, MODULES_DEFAULT, modules);
}

let modBusy = Promise.resolve();
function syncModules() {
  modBusy = modBusy.then(async () => {
    const m = await modulesOn();
    const want = [].concat(m.dd ? MODULE_SCRIPTS.dd : [], m.e360 ? MODULE_SCRIPTS.e360 : []);
    const have = await chrome.scripting.getRegisteredContentScripts();
    if (have.length) await chrome.scripting.unregisterContentScripts({ ids: have.map(s => s.id) });
    if (want.length) await chrome.scripting.registerContentScripts(want.map(s => Object.assign({ persistAcrossSessions: true }, s)));
    if (!m.dd) chrome.action.setBadgeText({ text: '' }).catch(() => {});
  }).catch(e => console.warn('Đăng ký script lỗi:', e));
  return modBusy;
}
chrome.runtime.onInstalled.addListener(syncModules);
chrome.runtime.onStartup.addListener(async () => { if (!(await chrome.scripting.getRegisteredContentScripts()).length) syncModules(); });
chrome.storage.onChanged.addListener(ch => { if (ch.modules) syncModules(); });

importScripts('e360/bg-e360.js', 'en-shared.js', 'bg-edunext.js');
