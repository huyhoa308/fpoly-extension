const $ = id => document.getElementById(id);
let DATA = { classes: {}, log: [] }, S = DD.DEFAULTS;
let view = 'watch', levelFilter = 'all';

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function show(...parts) { $('main').replaceChildren(...parts.flat()); }

function absentDays(c, st) {
  return c.sessions.filter(s => st.att[s.k] === 0).map(s => DD.dayVN(s.day));
}

function matchQ(st) {
  const q = $('q').value.trim().toLowerCase();
  if (!q) return true;
  return (st.code + ' ' + st.name + ' ' + st.login).toLowerCase().includes(q);
}

// Các dòng sinh viên đã tính mức độ
function rows(c) {
  return c.students.map(st => Object.assign({ st, c }, DD.classify(st, S, c)));
}
const byLevel = (a, b) => DD.LEVEL[a.level].order - DD.LEVEL[b.level].order || b.st.absent - a.st.absent || a.st.name.localeCompare(b.st.name);

function lvTag(level) { return el('span', 'lv ' + level, DD.LEVEL[level].label); }

function grid(c, st) {
  const g = el('div', 'grid');
  for (const s of c.sessions) {
    const v = st.att[s.k];
    const i = el('i', v === 1 ? 'p' : v === 0 ? 'a' : 'n', v === 1 ? 'P' : v === 0 ? 'A' : '');
    i.title = 'Buổi ' + s.k + ' · ' + DD.dayVN(s.day) + (v === 1 ? ' · có mặt' : v === 0 ? ' · vắng' : ' · chưa học');
    g.append(i);
  }
  return g;
}

function studentTable(list, withClass, withGrid) {
  const t = el('table');
  const h = el('tr');
  const heads = ['#'];
  if (withClass) heads.push('Lớp');
  heads.push('MSSV', 'Họ và tên', 'Mức', 'Vắng', '%', 'Còn được nghỉ', 'Ngày vắng');
  if (withGrid) heads.push('Các buổi');
  for (const x of heads) h.append(el('th', '', x));
  t.append(el('thead')); t.tHead.append(h);
  const tb = el('tbody');
  list.forEach((r, i) => {
    const tr = el('tr');
    tr.append(el('td', 'num', i + 1));
    if (withClass) tr.append(el('td', '', r.c.name + ' · ' + r.c.code));
    tr.append(el('td', '', r.st.code), el('td', '', r.st.name));
    const lv = el('td'); lv.append(lvTag(r.level)); tr.append(lv);
    tr.append(el('td', 'num', r.st.absent + '/' + r.st.total), el('td', 'num', r.pct + '%'));
    tr.append(el('td', 'num', r.level === 'cancel' ? '' : r.left < 0 ? 'quá ' + (-r.left) : r.left));
    tr.append(el('td', 'days', absentDays(r.c, r.st).join(', ')));
    if (withGrid) { const g = el('td'); g.append(grid(r.c, r.st)); tr.append(g); }
    tb.append(tr);
  });
  t.append(tb);
  return t;
}

function classTitle(c, extra) {
  const h = el('h2');
  h.append(el('span', '', c.name + ' · ' + c.code + ' · ' + c.subject));
  const done = c.sessions.filter(s => Number(s.k) < 300 && s.done).length;
  const total = c.sessions.filter(s => Number(s.k) < 300).length;
  h.append(el('span', 'muted', `${c.term} · ${c.start} → ${c.end} · đã dạy ${done}/${total} buổi · ${c.students.length} SV` + (extra || '')));
  return h;
}

function levelBar() {
  const bar = el('div', 'bar');
  for (const [k, label] of [['all', 'Tất cả'], ['red', 'Đã quá'], ['orange', 'Sắp quá'], ['yellow', 'Cảnh báo'], ['flag', 'Cần chú ý (3 mức)']]) {
    const b = el('button', levelFilter === k ? 'on' : '', label);
    b.onclick = () => { levelFilter = k; render(); };
    bar.append(b);
  }
  return bar;
}
const passLevel = r => levelFilter === 'all' || r.level === levelFilter || (levelFilter === 'flag' && ['red', 'orange', 'yellow'].includes(r.level));

function activeClasses() {
  return Object.values(DATA.classes).filter(c => c.students && DD.isActive(c))
    .sort((a, b) => (a.start || '').localeCompare(b.start || '') || a.name.localeCompare(b.name));
}
function endedClasses() {
  return Object.values(DATA.classes).filter(c => c.students && !DD.isActive(c))
    .sort((a, b) => (b.end || '').localeCompare(a.end || ''));
}

// ===== Các màn hình =====
let lastRows = [];

function viewWatch() {
  const all = activeClasses().flatMap(rows);
  const cnt = k => all.filter(r => r.level === k).length;
  const sum = el('div', 'summary');
  for (const [k, label] of [['red', `Đã quá ${S.limit}% (cấm thi)`], ['orange', `Sắp quá (còn được nghỉ ≤ ${S.nearLeft} buổi)`], ['yellow', `Vắng từ ${S.warnPct}%`]]) {
    const b = el('div', 'box'); b.append(el('b', '', cnt(k))); b.append(lvTag(k)); b.append(el('div', 'muted', label)); sum.append(b);
  }
  const parts = [sum];
  const flagged = all.filter(r => ['red', 'orange', 'yellow'].includes(r.level) && matchQ(r.st)).sort(byLevel);
  lastRows = flagged;
  const card = el('div', 'card');
  card.append(el('h2', '', 'Sinh viên cần chú ý — các lớp đang dạy'));
  card.append(flagged.length ? studentTable(flagged, true, false) : el('div', 'empty', 'Không có sinh viên nào cần chú ý.'));
  parts.push(card);
  show(parts);
}

function viewClass(id) {
  const c = DATA.classes[id];
  if (!c) { view = 'watch'; return render(); }
  const list = rows(c).filter(r => passLevel(r) && matchQ(r.st)).sort(byLevel);
  lastRows = list;
  const card = el('div', 'card');
  card.append(classTitle(c, ' · cập nhật ' + DD.timeAgo(c.syncedAt)));
  card.append(list.length ? studentTable(list, false, true) : el('div', 'empty', 'Không có sinh viên nào khớp bộ lọc.'));
  show(levelBar(), card);
}

function viewLog() {
  lastRows = [];
  const q = $('q').value.trim().toLowerCase();
  const items = DATA.log.filter(e => !q || (e.code + ' ' + e.name).toLowerCase().includes(q));
  const card = el('div', 'card');
  card.append(el('h2', '', 'Lượt vắng mới ghi nhận được (từ lần cập nhật thứ 2 trở đi)'));
  if (!items.length) { card.append(el('div', 'empty', 'Chưa có lượt vắng mới nào.')); return show(card); }
  const t = el('table'); const h = el('tr');
  for (const x of ['Ghi nhận lúc', 'Lớp', 'MSSV', 'Họ và tên', 'Buổi vắng', 'Tổng vắng']) h.append(el('th', '', x));
  t.append(el('thead')); t.tHead.append(h);
  const tb = el('tbody');
  for (const e of items.slice(0, 500)) {
    const tr = el('tr');
    tr.append(el('td', '', new Date(e.t).toLocaleString('vi-VN')), el('td', '', e.cls + ' · ' + e.subject),
      el('td', '', e.code), el('td', '', e.name), el('td', 'days', 'Buổi ' + e.k + ' (' + DD.dayVN(e.day) + ')'),
      el('td', 'num', e.absent + '/' + e.total));
    tb.append(tr);
  }
  t.append(tb); card.append(t); show(card);
}

function viewSettings() {
  lastRows = [];
  const mods = el('div', 'card settings');
  mods.append(el('h2', '', 'Các phần đang bật'));
  chrome.storage.local.get('modules').then(({ modules }) => {
    const m = Object.assign({ dd: true, e360: true }, modules);
    for (const [k, label] of [['dd', 'Điểm danh (gv.poly.edu.vn): cập nhật vắng, nhắc điểm danh, lịch dạy'], ['e360', 'Coi thi e360 (e360.poly.edu.vn): giao diện gọn, bảng nhập điểm, phím tắt']]) {
      const l = el('label'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = m[k] !== false;
      cb.onchange = async () => { m[k] = cb.checked; await chrome.storage.local.set({ modules: Object.assign({}, m) }); };
      l.append(cb, el('span', '', label)); mods.append(l);
    }
    mods.append(el('label', 'muted', 'Tắt phần nào thì phần đó không chạy trên trang nữa. Tải lại (F5) trang đang mở để thấy thay đổi.'));
  });
  const card = el('div', 'card settings');
  card.append(el('h2', '', 'Cài đặt'));
  const fields = [
    ['limit', 'Vắng quá bao nhiêu % thì bị cấm thi (đỏ)', 1, 100],
    ['nearLeft', 'Còn được nghỉ ≤ bao nhiêu buổi thì báo "sắp quá" (cam)', 0, 10],
    ['warnPct', 'Vắng từ bao nhiêu % thì "cảnh báo" (vàng)', 0, 100],
    ['intervalMin', 'Khi vào gv.poly, tự cập nhật lại sau bao nhiêu phút', 1, 1440]
  ];
  for (const [k, label, min, max] of fields) {
    const l = el('label'); const inp = el('input'); inp.type = 'number'; inp.min = min; inp.max = max; inp.value = S[k];
    inp.onchange = async () => {
      const v = Math.max(min, Math.min(max, Number(inp.value) || DD.DEFAULTS[k]));
      inp.value = v; S[k] = v;
      await chrome.storage.local.set({ settings: Object.assign({}, S) });
    };
    l.append(el('span', '', label), inp); card.append(l);
  }
  const data = el('div', 'card settings');
  data.append(el('h2', '', 'Dữ liệu'));
  const p = el('label');
  p.append(el('span', 'muted', `Đang lưu ${Object.keys(DATA.classes).length} lớp, ${DATA.log.length} lượt vắng trong nhật ký. Dữ liệu chỉ nằm trên máy này.`));
  const del = el('button', '', 'Xóa toàn bộ dữ liệu');
  del.onclick = async () => {
    if (!confirm('Xóa toàn bộ dữ liệu điểm danh đã lưu? Lần vào gv.poly tới sẽ tải lại các lớp đang dạy.')) return;
    await chrome.storage.local.remove(['classes', 'log', 'lastSync', 'lastError']);
  };
  p.append(del); data.append(p);
  show(mods, card, data);
}

// ===== Thanh điều hướng =====
function nav() {
  const n = $('nav'); n.replaceChildren();
  const btn = (key, label) => {
    const b = el('button', view === key ? 'on' : '', label);
    b.onclick = () => { view = key; levelFilter = 'all'; render(); };
    n.append(b);
  };
  btn('watch', '⚠ Cần chú ý');
  for (const c of activeClasses()) {
    const flagged = rows(c).filter(r => r.level === 'red' || r.level === 'orange').length;
    btn('c:' + c.id, c.name + ' · ' + c.code + (flagged ? ` (${flagged})` : ''));
  }
  const ended = endedClasses();
  if (ended.length) {
    n.append(el('span', 'sep'));
    const sel = el('select');
    sel.append(new Option('Lớp đã kết thúc…', ''));
    for (const c of ended) sel.append(new Option(`${c.name} · ${c.code} (${c.term})`, 'c:' + c.id, false, view === 'c:' + c.id));
    sel.onchange = () => { if (sel.value) { view = sel.value; levelFilter = 'all'; render(); } };
    n.append(sel);
  }
  n.append(el('span', 'sep'));
  btn('log', 'Nhật ký vắng');
  btn('settings', 'Cài đặt');
}

async function load() {
  const st = await chrome.storage.local.get(['classes', 'log', 'lastSync', 'lastError', 'lastExport', 'saveHost']);
  $('folder').hidden = $('save').hidden = st.saveHost !== true;
  DATA = { classes: st.classes || {}, log: st.log || [] };
  S = await DD.settings();
  $('status').textContent = 'Cập nhật ' + DD.timeAgo(st.lastSync) + (st.lastError ? ' · ' + st.lastError : '')
    + (st.saveHost === true && st.lastExport ? ' · Lưu file: ' + st.lastExport.summary : '');
  render();
}

function render() {
  nav();
  if (!Object.keys(DATA.classes).length && view !== 'settings') {
    lastRows = [];
    return show(el('div', 'empty', 'Chưa có dữ liệu. Mở gv.poly.edu.vn (đã đăng nhập) hoặc bấm "Cập nhật ngay".'));
  }
  if (view === 'watch') viewWatch();
  else if (view === 'log') viewLog();
  else if (view === 'settings') viewSettings();
  else viewClass(view.slice(2));
}

// ===== Nút trên cùng =====
$('q').oninput = render;
$('sync').onclick = async () => {
  $('sync').disabled = true; $('sync').textContent = 'Đang cập nhật…';
  const r = await chrome.runtime.sendMessage({ type: 'syncNow' });
  $('sync').disabled = false; $('sync').textContent = 'Cập nhật ngay';
  if (r && r.opened) $('status').textContent = 'Đã mở gv.poly ở tab nền để cập nhật…';
  if (r && r.error) $('status').textContent = 'Lỗi: ' + r.error;
};
$('folder').onclick = async () => {
  const r = await chrome.runtime.sendMessage({ type: 'openFolder' });
  if (!r || !r.ok) alert((r && r.error) || 'Không mở được thư mục');
};
$('ics').onclick = async () => {
  const { classes = {}, slots = [], exams = [] } = await chrome.storage.local.get(['classes', 'slots', 'exams']);
  const r = DD.buildIcs(classes, slots, exams);
  if (!r.teach && !r.exam) { alert('Chưa có lịch. Mở trang chủ gv.poly (Bảng điều khiển) để extension lấy lịch dạy 7 ngày tới.'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([r.text], { type: 'text/calendar' }));
  a.download = 'lich-day-coi-thi-' + DD.today() + '.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  alert(`Đã tạo lịch: ${r.teach} buổi dạy/thi lớp, ${r.exam} buổi coi thi.` + (r.skipped ? ` Bỏ qua ${r.skipped} buổi chưa biết ca/phòng.` : '') +
    '\nNhập vào Google Calendar: Cài đặt → Nhập và xuất → chọn file này.');
};
$('save').onclick = async () => {
  $('save').disabled = true; $('save').textContent = 'Đang lưu…';
  const r = await chrome.runtime.sendMessage({ type: 'export', force: true });
  $('save').disabled = false; $('save').textContent = 'Lưu file';
  alert(r && (r.summary || r.error) || 'Không rõ kết quả');
};
$('csv').onclick = () => {
  if (!lastRows.length) { alert('Màn hình hiện tại không có danh sách sinh viên để xuất.'); return; }
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const lines = [['Lớp', 'Mã môn', 'Môn', 'MSSV', 'Họ và tên', 'Mức', 'Vắng', 'Tổng buổi', '% vắng', 'Còn được nghỉ', 'Ngày vắng'].map(q).join(',')];
  for (const r of lastRows) {
    lines.push([r.c.name, r.c.code, r.c.subject, r.st.code, r.st.name, DD.LEVEL[r.level].label, r.st.absent, r.st.total, r.pct, r.left, absentDays(r.c, r.st).join(' ')].map(q).join(','));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }));
  a.download = 'diem-danh-' + DD.today() + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
chrome.storage.onChanged.addListener((ch) => { if (ch.classes || ch.log || ch.settings || ch.lastSync || ch.lastError || ch.lastExport || ch.saveHost) load(); });
load();
setupUpdateButton($('upd'));
