const $ = id => document.getElementById(id);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function renderToday(classes, slots, todayStatus) {
  const box = $('today');
  box.replaceChildren();
  const plan = DD.todayPlan(classes, slots, todayStatus);
  box.hidden = !plan.length;
  if (!plan.length) return;
  box.append(el('div', 'sub', 'Hôm nay'));
  const now = new Date().toTimeString().slice(0, 5);
  for (const p of plan) {
    const row = el('div', 'cls');
    const nm = el('div', 'nm');
    nm.append(el('b', '', `Ca ${p.ca} · ${p.start}–${p.end} · ${p.cls}`), el('span', '', `${p.code} · ${p.room}` + (p.session ? ` · buổi ${p.session}` : '')));
    let tag;
    if (p.done) tag = el('span', 'lv ok', 'Đã điểm danh');
    else if (p.closed) tag = el('span', 'lv cancel', 'Đã đóng');
    else if (now < p.start) tag = el('span', 'lv cancel', 'Chưa đến giờ');
    else tag = el('span', 'lv red', 'Chưa điểm danh');
    row.append(nm, tag);
    box.append(row);
  }
}

async function render() {
  const { classes = {}, lastSync, lastError, slots = [], todayStatus, saveHost, modules, en = {} } = await chrome.storage.local.get(['classes', 'lastSync', 'lastError', 'slots', 'todayStatus', 'saveHost', 'modules', 'en']);
  $('folder').hidden = saveHost !== true;
  const ddOn = !modules || modules.dd !== false;
  $('sync').hidden = !ddOn;
  if (!ddOn) {
    $('today').hidden = true;
    $('status').textContent = 'Phần Điểm danh đang tắt';
    $('list').replaceChildren(el('div', 'empty', 'Bật lại trong Xem chi tiết → Cài đặt.'));
    return;
  }
  renderToday(classes, slots, todayStatus);
  const s = await DD.settings();
  $('status').textContent = 'Cập nhật: ' + DD.timeAgo(lastSync);
  if (lastError) { const e = el('div', 'err', lastError); $('status').append(e); }

  const list = $('list');
  list.replaceChildren(el('div', 'sub', 'Các lớp đang dạy'));
  const active = Object.values(classes).filter(c => DD.isActive(c) && c.students)
    .sort((a, b) => (a.start || '').localeCompare(b.start || '') || a.name.localeCompare(b.name));
  if (!active.length) {
    list.append(el('div', 'empty', lastSync ? 'Không có lớp nào đang dạy.' : 'Chưa có dữ liệu. Mở gv.poly.edu.vn (đã đăng nhập) để extension tự cập nhật.'));
    return;
  }
  for (const c of active) {
    const cnt = { red: 0, orange: 0, yellow: 0 };
    for (const st of c.students) { const l = DD.classify(st, s, c).level; if (l in cnt) cnt[l]++; }
    const row = el('div', 'cls');
    const nm = el('div', 'nm');
    nm.append(el('b', '', c.name + ' · ' + c.code), el('span', '', c.subject + ' · ' + c.students.length + ' SV'));
    const tags = el('div', 'tags');
    for (const k of ['red', 'orange', 'yellow']) if (cnt[k]) tags.append(el('span', 'lv ' + k, cnt[k] + ' ' + DD.LEVEL[k].label.toLowerCase()));
    if (!tags.children.length) tags.append(el('span', 'lv ok', 'Ổn'));
    row.append(nm, tags);
    list.append(row);
  }
  // EduNext: bài chưa chấm, bài còn hạn còn SV chưa nộp
  const hw = active.flatMap(c => EN.forClass(en, c));
  const ung = hw.reduce((n, a) => n + a.ungraded.length, 0);
  const open = hw.filter(a => a.list && !a.passed && a.missing.length);
  if (hw.length) {
    const r = el('div', 'cls');
    const nm = el('div', 'nm');
    nm.append(el('b', '', 'Bài tập EduNext'), el('span', '', 'cập nhật ' + DD.timeAgo(en.at) + (en.err ? ' · ' + en.err : '')));
    const tags = el('div', 'tags');
    if (ung) tags.append(el('span', 'lv orange', ung + ' bài chưa chấm'));
    if (open.length) tags.append(el('span', 'lv red', open.length + ' bài còn SV chưa nộp'));
    if (!tags.children.length) tags.append(el('span', 'lv ok', 'Ổn'));
    r.append(nm, tags);
    list.append(r);
  }
}

$('folder').onclick = async () => {
  const r = await chrome.runtime.sendMessage({ type: 'openFolder' });
  if (r && r.ok) window.close(); else $('status').textContent = (r && r.error) || 'Không mở được thư mục';
};
$('open').onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL('report.html') }); window.close(); };
$('sync').onclick = async () => {
  $('sync').disabled = true; $('sync').textContent = 'Đang cập nhật…';
  const r = await chrome.runtime.sendMessage({ type: 'syncNow' });
  $('sync').disabled = false; $('sync').textContent = '🔄 Cập nhật ngay';
  if (r && r.opened) $('status').textContent = 'Đã mở gv.poly ở tab nền để cập nhật…';
  else render();
};
chrome.storage.onChanged.addListener(render);
render();
setupUpdateButton($('upd'));
