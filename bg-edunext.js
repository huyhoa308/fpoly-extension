// Nền: cập nhật EduNext bằng một tab nền (edunext.js tự đi qua các lớp đang dạy rồi báo xong).
let enTab = 0, enTimer = 0, enWait = [];

async function enSync() {
  if (enTab) return new Promise(res => enWait.push(res));
  await chrome.storage.local.set({ enBusy: Date.now() });
  const tab = await chrome.tabs.create({ url: 'https://edunext.fpl.edu.vn/home#tlgv-sync', active: false });
  enTab = tab.id;
  enTimer = setTimeout(() => enFinish({ ok: false, error: 'Quá thời gian (EduNext tải chậm hoặc chưa đăng nhập)' }), 5 * 60e3);
  return new Promise(res => enWait.push(res));
}

async function enFinish(res) {
  clearTimeout(enTimer);
  if (enTab) chrome.tabs.remove(enTab, () => void chrome.runtime.lastError);
  enTab = 0;
  const { en = {} } = await chrome.storage.local.get('en');
  if (res.ok) { en.at = Date.now(); en.err = ''; } else en.err = res.error || 'Lỗi không rõ';
  await chrome.storage.local.set({ en, enBusy: 0 });
  for (const f of enWait.splice(0)) f(res);
}

chrome.tabs.onRemoved.addListener(id => { if (id === enTab) { enTab = 0; enFinish({ ok: false, error: 'Tab EduNext bị đóng giữa chừng' }); } });

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return;
  if (msg.type === 'enDone' && sender.tab && sender.tab.id === enTab) { enFinish(msg); return; }
  if (msg.type === 'enSync') { enSync().then(reply); return true; }
});

// Kết hợp với gv.poly: mỗi lần gv.poly cập nhật xong, EduNext cũ hơn 1 giờ thì cập nhật luôn
chrome.storage.onChanged.addListener(async (ch) => {
  if (!ch.lastSync || !ch.lastSync.newValue) return;
  if (!(await modulesOn()).dd) return;
  const { en = {} } = await chrome.storage.local.get('en');
  if (!en.at || Date.now() - en.at > 3600e3) enSync();
});

// Nhắc hạn nộp: còn ≤ 24 giờ mà vẫn có SV chưa nộp (mỗi bài nhắc 1 lần)
async function enRemind() {
  if (!(await modulesOn()).dd) return;
  const { classes = {}, en = {}, hwNotified = {} } = await chrome.storage.local.get(['classes', 'en', 'hwNotified']);
  const now = Date.now();
  let changed = false;
  for (const c of Object.values(classes).filter(c => c.students && DD.isActive(c))) {
    for (const a of EN.forClass(en, c)) {
      if (!a.list || isNaN(a.dueT) || a.dueT <= now || a.dueT - now > 24 * 3600e3 || !a.missing.length || hwNotified[a.aid]) continue;
      chrome.notifications.create('hw|' + a.aid, {
        type: 'basic', iconUrl: 'icons/icon128.png', title: 'Sắp hết hạn nộp: ' + c.name + ' · ' + a.title,
        message: `Hạn ${EN.fmtDue(a)}: còn ${a.missing.length}/${a.total} SV chưa nộp (số liệu lúc ${new Date(a.at).toTimeString().slice(0, 5)}).`, priority: 1
      });
      hwNotified[a.aid] = now; changed = true;
    }
  }
  if (changed) {
    for (const k of Object.keys(hwNotified)) if (now - hwNotified[k] > 7 * 864e5) delete hwNotified[k];
    await chrome.storage.local.set({ hwNotified });
  }
}
chrome.alarms.get('en-remind', a => { if (!a) chrome.alarms.create('en-remind', { periodInMinutes: 30, delayInMinutes: 2 }); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'en-remind') enRemind(); });
chrome.storage.onChanged.addListener(ch => { if (ch.en) enRemind(); });
