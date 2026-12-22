const $ = id => document.getElementById(id);
let DATA = { classes: {}, log: [], en: {} }, S = DD.DEFAULTS;
let view = 'watch', levelFilter = 'all', classTab = 'dd';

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

function studentTable(list, withClass, withGrid, opt) {
  opt = opt || {};
  const t = el('table');
  const h = el('tr');
  const heads = ['#'];
  if (withClass) heads.push('Lớp');
  heads.push('MSSV', 'Họ và tên', 'Mức', 'Vắng', '%', 'Còn được nghỉ');
  if (opt.days !== false) heads.push('Ngày vắng');
  const hasEn = !!opt.miss;
  if (hasEn) heads.push('Thiếu bài');
  if (withGrid) heads.push('Các buổi');
  const miss = {};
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
    if (opt.days !== false) tr.append(el('td', 'days', absentDays(r.c, r.st).join(', ')));
    if (hasEn) {
      const mm = miss[r.c.id] || (miss[r.c.id] = EN.missingByRoll(DATA.en, r.c));
      const n = mm[r.st.code] || 0;
      const td = el('td', 'num', n ? n + ' bài' : ''); if (n) td.style.color = '#d93025'; td.title = 'Số bài EduNext đã hết hạn mà chưa nộp';
      tr.append(td);
    }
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

// ===== Nhóm lớp =====
const regs = c => (c.sessions || []).filter(s => Number(s.k) < 300);
// Đã dạy xong: qua ngày kết thúc hoặc mọi buổi học thường đã dạy
const finished = c => !!((c.end && c.end < DD.today()) || (regs(c).length && regs(c).every(s => s.done)));
const notStarted = c => !!(c.start && c.start > DD.today());
const ddmm = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
const byStart = (a, b) => (a.start || '').localeCompare(b.start || '') || a.name.localeCompare(b.name);
function activeClasses() { return Object.values(DATA.classes).filter(c => c.students && !finished(c)).sort(byStart); }
function endedClasses() { return Object.values(DATA.classes).filter(c => c.students && finished(c)).sort((a, b) => (b.end || '').localeCompare(a.end || '')); }
// Lớp chỉ có trên EduNext (cùng mã môn với lớp mình đang dạy)
function extraRooms() {
  const act = activeClasses();
  return EN.extraRooms(DATA.en, act).filter(r => act.some(c => c.code === r.code)).map(r => {
    const same = act.find(c => c.code === r.code) || {};
    return { id: 'en' + r.cid, name: r.name, code: r.code, subject: same.subject || '', term: same.term || r.term, block: same.block, _room: r.cid };
  });
}
const hwOf = c => (c._room ? EN.forRooms(DATA.en, cid => cid === String(c._room)) : EN.forClass(DATA.en, c));
// Có SV thiếu bài (bài đã hết hạn mà chưa nộp) thì mới hiện cột "Thiếu bài"
const hasHw = c => !c._room && Object.keys(EN.missingByRoll(DATA.en, c)).length > 0;

// ===== Các màn hình =====
let lastRows = [];

function viewWatch() {
  const act = activeClasses();
  const started = act.filter(c => !notStarted(c));
  const parts = [];
  // Thẻ từng lớp đang dạy
  const ov = el('div', 'ov');
  for (const c of started) {
    const rs = rows(c);
    const cnt = k => rs.filter(r => r.level === k).length;
    const hw = hwOf(c);
    const open = hw.filter(a => a.list && !a.passed && a.missing.length);
    const ung = hw.reduce((n, a) => n + a.ungraded.length, 0);
    const b = el('button', 'ovc');
    const t = el('div'); t.append(el('b', '', c.name + ' · ' + c.code), el('div', 'muted', c.subject));
    const tags = el('div', 'tags');
    for (const k of ['red', 'orange', 'yellow']) if (cnt(k)) tags.append(el('span', 'lv ' + k, cnt(k) + ' ' + DD.LEVEL[k].label.toLowerCase()));
    if (!tags.children.length) tags.append(el('span', 'lv ok', 'Điểm danh ổn'));
    const hwl = el('div', 'tags');
    if (open.length) hwl.append(el('span', 'lv red', '📚 ' + open.length + ' bài còn SV chưa nộp'));
    if (ung) hwl.append(el('span', 'lv orange', ung + ' bài chưa chấm'));
    b.append(t, tags);
    if (hwl.children.length) b.append(hwl);
    b.onclick = () => go('c:' + c.id);
    ov.append(b);
  }
  if (started.length) parts.push(ov);
  const later = act.filter(notStarted);
  if (later.length) parts.push(el('div', 'muted pad', 'Chưa bắt đầu: ' + later.map(c => c.name + ' · ' + c.code + ' (từ ' + ddmm(c.start) + ')').join(', ')));

  const all = started.flatMap(rows);
  const flagged = all.filter(r => ['red', 'orange', 'yellow'].includes(r.level) && matchQ(r.st)).sort(byLevel);
  lastRows = flagged;
  const card = el('div', 'card tbl');
  card.append(el('h2', '', 'Sinh viên cần chú ý — các lớp đang dạy'));
  card.append(flagged.length ? studentTable(flagged, true, false, { days: true, miss: started.some(hasHw) }) : el('div', 'empty', 'Không có sinh viên nào cần chú ý.'));
  parts.push(card);
  show(parts);
}

// Ô lọc theo mức (bấm để lọc)
function levelBoxes(c) {
  const rs = rows(c);
  const sum = el('div', 'summary');
  for (const [k, label] of [['all', 'Tất cả SV'], ['red', `Đã quá ${S.limit}%`], ['orange', `Sắp quá (≤ ${S.nearLeft} buổi)`], ['yellow', `Vắng từ ${S.warnPct}%`]]) {
    const n = k === 'all' ? rs.length : rs.filter(r => r.level === k).length;
    const b = el('div', 'box f' + (levelFilter === k ? ' on' : ''));
    b.append(el('b', '', n));
    b.append(k === 'all' ? el('span', 'lv cancel', 'Tất cả') : lvTag(k));
    b.append(el('div', 'muted', label));
    b.onclick = () => { levelFilter = levelFilter === k ? 'all' : k; render(); };
    sum.append(b);
  }
  return sum;
}

function tabs(c) {
  const t = el('div', 'tabs');
  const nHw = hwOf(c).filter(a => !(a.passed && !a.list)).length;
  for (const [k, label] of [['dd', '✅ Điểm danh'], ['hw', '📚 Bài tập' + (nHw ? ' (' + nHw + ')' : '')]]) {
    const b = el('button', classTab === k ? 'on' : '', label);
    b.onclick = () => { classTab = k; render(); };
    t.append(b);
  }
  return t;
}

function viewClass(id) {
  const c = DATA.classes[id];
  if (!c) { view = 'watch'; return render(); }
  const head = el('div', 'card');
  head.append(classTitle(c, ' · cập nhật ' + DD.timeAgo(c.syncedAt)));
  if (classTab === 'hw') { lastRows = []; return show(head, tabs(c), hwBlock(c)); }
  const list = rows(c).filter(r => passLevel(r) && matchQ(r.st)).sort(byLevel);
  lastRows = list;
  const card = el('div', 'card tbl');
  card.append(list.length ? studentTable(list, false, true, { days: false, miss: hasHw(c) }) : el('div', 'empty', 'Không có sinh viên nào khớp bộ lọc.'));
  show(head, tabs(c), levelBoxes(c), card);
}

// Lớp chỉ có trên EduNext: chỉ có phần bài tập
function viewRoom(cid) {
  const c = extraRooms().find(r => String(r._room) === String(cid));
  if (!c) { view = 'watch'; return render(); }
  lastRows = [];
  const head = el('div', 'card');
  const h = el('h2'); h.append(el('span', '', c.name + ' · ' + c.code + (c.subject ? ' · ' + c.subject : '')), el('span', 'muted', (c.term || '') + ' · lớp trên EduNext, không có trong gv.poly của bạn'));
  head.append(h);
  show(head, hwBlock(c));
}

function go(key) { view = key; levelFilter = 'all'; classTab = 'dd'; render(); window.scrollTo(0, 0); }

// ===== Bài tập EduNext của một lớp =====
function hwBlock(c) {
  const en = DATA.en || {};
  const wrap = el('div');
  const bar = el('div', 'bar');
  const up = el('button', 'c-blue', '🔄 Cập nhật EduNext');
  up.onclick = async () => {
    up.disabled = true; up.textContent = 'Đang cập nhật (tab nền)…';
    const r = await chrome.runtime.sendMessage({ type: 'enSync' });
    up.disabled = false; up.textContent = '🔄 Cập nhật EduNext';
    if (r && !r.ok) alert('EduNext: ' + r.error);
  };
  bar.append(up, el('span', 'muted', en.at ? 'EduNext cập nhật ' + DD.timeAgo(en.at) : 'EduNext chưa cập nhật'));
  if (en.err) bar.append(el('span', 'lv red', en.err));
  wrap.append(bar);
  const list = hwOf(c);
  const live = list.filter(a => !(a.passed && !a.list));
  const card = el('div', 'card tbl');
  if (!live.length) {
    card.append(el('div', 'empty', list.length ? 'Không có bài tập còn hạn (các bài đã hết hạn không cập nhật).' : 'Chưa có dữ liệu EduNext cho lớp này.'));
    wrap.append(card); return wrap;
  }
  const q = $('q').value.trim().toLowerCase();
  const t = el('table'); const hr = el('tr');
  for (const x of ['Bài tập', 'Hạn nộp', 'Đã nộp', 'Chưa nộp', 'Chưa chấm', '']) hr.append(el('th', '', x));
  t.append(el('thead')); t.tHead.append(hr);
  const tb = el('tbody');
  for (const a of live) {
    const tr = el('tr');
    const ti = el('td'); const ln = el('a', '', a.title); ln.href = EN.url(a); ln.target = '_blank'; ti.append(ln);
    if (a.passed) ti.append(el('span', 'muted', ' · đã hết hạn'));
    tr.append(ti, el('td', '', EN.fmtDue(a)));
    if (!a.list) { tr.append(el('td', 'muted', 'chưa lấy'), el('td'), el('td'), el('td')); tb.append(tr); continue; }
    tr.append(el('td', 'num', a.done.length + '/' + a.total));
    const tdm = el('td', 'num', a.missing.length || ''); if (a.missing.length) tdm.style.color = '#d93025'; tr.append(tdm);
    tr.append(el('td', 'num', a.ungraded.length || ''));
    const act = el('td');
    if (a.missing.length) { const b = el('button', 'c-red', '📋 Chưa nộp'); b.onclick = () => showMissing(c, a); act.append(b); }
    if (a.done.length) { const b = el('button', 'c-green', '⬇ Tải bài nộp'); b.onclick = () => downloadSubs(c, a, b); act.append(b); }
    tr.append(act);
    tb.append(tr);
    if (q) for (const s of a.list) if ((s.roll + ' ' + s.name).toLowerCase().includes(q)) {
      const r2 = el('tr'); r2.append(el('td', 'muted', '↳ ' + s.roll + ' ' + s.name), el('td', 'muted', s.time || ''), el('td', '', EN.submitted(s) ? 'đã nộp' : 'chưa nộp'), el('td'), el('td', '', EN.submitted(s) && !EN.graded(s) ? 'chưa chấm' : ''), el('td'));
      tb.append(r2);
    }
  }
  t.append(tb); card.append(t);
  wrap.append(card, el('div', 'muted pad', 'Bài đã quá hạn hơn 1 ngày coi như xong, không cập nhật lại. "Chưa chấm" = đã nộp nhưng điểm còn trống hoặc 0.'));
  return wrap;
}

function showMissing(c, a) {
  const names = a.missing.map(s => s.roll + ' - ' + s.name);
  const text = `${c.name} · ${c.code} · ${a.title} (hạn ${EN.fmtDue(a)}): ${a.missing.length} SV chưa nộp\n` + names.join('\n');
  navigator.clipboard.writeText(text).then(() => alert(text + '\n\n(Đã chép danh sách, dán để gửi lớp trưởng)'), () => alert(text));
}

// Tải bài nộp về <thư mục đã chọn>\<Kỳ> - Block N\<Lớp>\BaiTap\<Mã môn>\<Bài>\ ; bài nộp dạng link ghi vào LinkNopBai.csv
async function downloadSubs(c, a, btn) {
  let root;
  try { root = await FSDIR.root(true); } catch (e) { if (e.name !== 'AbortError') alert(e.message); return; }
  if (!root) { alert('Chưa cho phép ghi vào thư mục. Chọn lại thư mục trong Cài đặt.'); return; }
  const label = btn.textContent;
  btn.disabled = true;
  try { await saveSubs(root, c, a, btn); } catch (e) { alert('Không lưu được bài nộp: ' + e.message); }
  btn.textContent = label; btn.disabled = false;
}

async function saveSubs(root, c, a, btn) {
  // Hai bài trùng tên trong cùng lớp thì thêm mã bài để không ghi đè nhau
  const same = hwOf(c).some(o => o.aid !== a.aid && FSDIR.safe(o.title).toLowerCase() === FSDIR.safe(a.title).toLowerCase());
  const path = [DD.folderName(c), c.name, 'BaiTap', c.code, a.title + (same ? ' (' + a.aid + ')' : '')];
  const d = await FSDIR.dir(root, path);
  // Bản nộp nào đã tải: { 'mã bài|MSSV': 'id file Drive|giờ nộp' }. Khác bản đang có thì tải lại
  const { dl = {} } = await chrome.storage.local.get('dl');
  let ok = 0, again = 0, skip = 0, fail = [];
  const files = a.done.filter(s => s.file);
  for (let i = 0; i < files.length; i++) {
    const s = files[i];
    btn.textContent = `Đang tải ${i + 1}/${files.length}…`;
    const ext = (/\.([\w]{1,8})$/.exec(s.fname) || [])[1];
    const name = FSDIR.safe(s.roll + '_' + s.name + (ext ? '.' + ext : ''));
    const id = EN.driveId(s.file), key = a.aid + '|' + s.roll, ver = id + '|' + (s.time || '');
    const had = await FSDIR.exists(d, name);
    if (had && dl[key] === ver) { skip++; continue; }
    try {
      if (!id) throw new Error('không đọc được link Drive');
      const r = await fetch('https://drive.usercontent.google.com/download?id=' + encodeURIComponent(id) + '&export=download&confirm=t', { credentials: 'include' });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok || ct.includes('text/html')) throw new Error(r.ok ? 'Drive không cho tải (chưa có quyền xem file?)' : 'HTTP ' + r.status);
      await FSDIR.write(d, name, await r.blob());
      if (dl[key] && dl[key] !== ver) again++; else ok++;
      dl[key] = ver; await chrome.storage.local.set({ dl });
    } catch (e) { fail.push(s.roll + ' ' + s.name + ': ' + e.message); }
  }
  const links = a.done.filter(s => s.link);
  if (links.length) {
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = ['MSSV,Họ và tên,Link,Thời gian nộp'].concat(links.map(s => [s.roll, s.name, s.link, s.time].map(q).join(','))).join('\r\n');
    await FSDIR.write(d, 'LinkNopBai.csv', new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  }
  if (fail.length) await FSDIR.write(d, 'LoiTai.txt', new Blob([fail.join('\r\n')], { type: 'text/plain' }));
  alert(`Đã lưu vào ${[root.name].concat(path.map(FSDIR.safe)).join('\\')}\n` +
    `${ok} file mới` + (again ? `, ${again} file nộp lại (đã thay bản mới)` : '') + (skip ? `, ${skip} file đã có (bỏ qua)` : '') + (links.length ? `, ${links.length} bài nộp dạng link (LinkNopBai.csv)` : '') +
    (fail.length ? `\n${fail.length} file lỗi (xem LoiTai.txt):\n` + fail.slice(0, 5).join('\n') : ''));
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

function folderCard() {
  const fc = el('div', 'card settings');
  fc.append(el('h2', '', 'Thư mục lưu file'));
  const l = el('label');
  const info = el('span', 'muted', 'Chưa chọn: bài nộp, CSV, lịch .ics sẽ hỏi chọn thư mục (bài nộp) hoặc tải về thư mục Downloads.');
  FSDIR.get().then(h => { if (h) info.textContent = 'Đang lưu vào thư mục: ' + h.name + '  (bài nộp: ' + h.name + '\\<Kỳ> - Block N\\<Lớp>\\BaiTap\\<Mã môn>\\<Bài>\\)'; });
  const b = el('button', 'c-amber', '📁 Chọn thư mục…');
  b.onclick = async () => { try { const h = await FSDIR.choose(); info.textContent = 'Đang lưu vào thư mục: ' + h.name; } catch (e) { } };
  l.append(info, b); fc.append(l);
  return fc;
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
  const del = el('button', 'c-red', '🗑 Xóa toàn bộ dữ liệu');
  del.onclick = async () => {
    if (!confirm('Xóa toàn bộ dữ liệu điểm danh đã lưu? Lần vào gv.poly tới sẽ tải lại các lớp đang dạy.')) return;
    await chrome.storage.local.remove(['classes', 'log', 'lastSync', 'lastError']);
  };
  p.append(del); data.append(p);
  show(mods, folderCard(), card, data);
}

// ===== Cột lớp bên trái =====
function nav() {
  const side = $('side'); side.replaceChildren();
  const item = (key, label, cls, badge, badgeCls) => {
    const b = el('button', 'si' + (view === key ? ' on' : '') + (cls ? ' ' + cls : ''));
    b.append(el('span', 'nm', label));
    if (badge) b.append(el('span', 'badge' + (badgeCls ? ' ' + badgeCls : ''), badge));
    b.onclick = () => go(key);
    return b;
  };
  side.append(item('watch', '🏠 Tổng quan'));
  const act = activeClasses(), extra = extraRooms();
  const groups = {};
  for (const c of act) (groups[DD.folderName(c)] = groups[DD.folderName(c)] || []).push(c);
  for (const [g, list] of Object.entries(groups)) {
    side.append(el('div', 'sg', g));
    const codes = [];
    for (const c of list) if (!codes.includes(c.code)) codes.push(c.code);
    for (const code of codes) {
      const cs = list.filter(c => c.code === code).sort((a, b) => a.name.localeCompare(b.name));
      const sc = el('div', 'sc', code + ' · ' + (cs[0].subject || '')); sc.title = sc.textContent;
      side.append(sc);
      const items = cs.map(c => ({ c })).concat(extra.filter(r => r.code === code && !r._placed).map(r => { r._placed = 1; return { r }; }))
        .sort((x, y) => (x.c || x.r).name.localeCompare((y.c || y.r).name));
      for (const it of items) {
        if (it.r) { side.append(item('r:' + it.r._room, it.r.name, 'sub dim', 'EduNext', 'soft')); continue; }
        const c = it.c;
        if (notStarted(c)) { side.append(item('c:' + c.id, c.name, 'sub dim', 'từ ' + ddmm(c.start), 'soft')); continue; }
        const bad = rows(c).filter(r => r.level === 'red' || r.level === 'orange').length;
        side.append(item('c:' + c.id, c.name, 'sub', bad || ''));
      }
    }
  }
  const ended = endedClasses();
  if (ended.length) {
    const d = el('details', 'done');
    if (ended.some(c => view === 'c:' + c.id)) d.open = true;
    d.append(el('summary', '', '✔ Đã dạy xong (' + ended.length + ')'));
    for (const c of ended) d.append(item('c:' + c.id, c.name + ' · ' + c.code, 'sub dim', ''));
    side.append(d);
  }
  side.append(el('div', 'sline'));
  side.append(item('log', '📝 Nhật ký vắng'));
  side.append(item('settings', '⚙ Cài đặt'));
}

async function load() {
  const st = await chrome.storage.local.get(['classes', 'log', 'lastSync', 'lastError', 'lastExport', 'saveHost', 'en']);
  $('folder').hidden = $('save').hidden = st.saveHost !== true;
  DATA = { classes: st.classes || {}, log: st.log || [], en: st.en || {} };
  S = await DD.settings();
  // Dòng trạng thái ngắn, rê chuột để xem chi tiết
  $('status').textContent = 'Cập nhật ' + DD.timeAgo(st.lastSync) + (st.lastError ? ' · ⚠ có lỗi' : '');
  $('status').title = 'Cập nhật ' + DD.timeAgo(st.lastSync) + (st.lastError ? '\nLỗi: ' + st.lastError : '')
    + (st.saveHost === true && st.lastExport ? '\nLưu file: ' + st.lastExport.summary : '');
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
  else if (view.startsWith('r:')) viewRoom(view.slice(2));
  else viewClass(view.slice(2));
}

// ===== Nút trên cùng =====
// Menu "Xuất / Lưu"
$('exp').onclick = (e) => {
  e.stopPropagation();
  const l = $('expList'), r = $('exp').getBoundingClientRect();
  // Thanh trên cùng cắt phần tràn, nên menu đặt cố định theo vị trí nút
  l.style.top = (r.bottom + 8) + 'px'; l.style.right = (document.documentElement.clientWidth - r.right) + 'px';
  l.hidden = !l.hidden;
};
$('expList').addEventListener('click', () => { $('expList').hidden = true; });
document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) $('expList').hidden = true; });
// Chiều cao thanh trên cùng (để cột lớp và tiêu đề bảng đứng yên đúng chỗ)
const setTopH = () => document.documentElement.style.setProperty('--toph', document.querySelector('.top').offsetHeight + 'px');
window.addEventListener('resize', setTopH); setTopH();
$('q').oninput = render;
$('sync').onclick = async () => {
  $('sync').disabled = true; $('sync').textContent = 'Đang cập nhật…';
  const r = await chrome.runtime.sendMessage({ type: 'syncNow' });
  $('sync').disabled = false; $('sync').textContent = '🔄 Cập nhật ngay';
  if (r && r.opened) $('status').textContent = 'Đã mở gv.poly ở tab nền để cập nhật…';
  if (r && r.error) $('status').textContent = 'Lỗi: ' + r.error;
};
$('folder').onclick = async () => {
  const r = await chrome.runtime.sendMessage({ type: 'openFolder' });
  if (!r || !r.ok) alert((r && r.error) || 'Không mở được thư mục');
};
$('ics').onclick = async () => {
  const { classes = {}, slots = [], exams = [], en = {} } = await chrome.storage.local.get(['classes', 'slots', 'exams', 'en']);
  const dues = Object.values(classes).filter(c => c.students && DD.isActive(c)).flatMap(c => EN.forClass(en, c).filter(a => !a.passed && a.due).map(a => ({ c, a })));
  const r = DD.buildIcs(classes, slots, exams, dues);
  if (!r.teach && !r.exam && !r.dues) { alert('Chưa có lịch. Mở trang chủ gv.poly (Bảng điều khiển) để extension lấy lịch dạy 7 ngày tới.'); return; }
  const at = await FSDIR.saveOrDownload([], 'lich-day-coi-thi-' + DD.today() + '.ics', new Blob([r.text], { type: 'text/calendar' }));
  alert((at ? 'Đã lưu ' + at + '\n' : '') + `Đã tạo lịch: ${r.teach} buổi dạy/thi lớp, ${r.exam} buổi coi thi.` + (r.dues ? `, ${r.dues} hạn nộp bài EduNext.` : '') + (r.skipped ? ` Bỏ qua ${r.skipped} buổi chưa biết ca/phòng.` : '') +
    '\nNhập vào Google Calendar: Cài đặt → Nhập và xuất → chọn file này.');
};
$('save').onclick = async () => {
  $('save').disabled = true; $('save').textContent = 'Đang lưu…';
  const r = await chrome.runtime.sendMessage({ type: 'export', force: true });
  $('save').disabled = false; $('save').textContent = '💾 Lưu file';
  alert(r && (r.summary || r.error) || 'Không rõ kết quả');
};
$('csv').onclick = () => {
  if (!lastRows.length) { alert('Màn hình hiện tại không có danh sách sinh viên để xuất.'); return; }
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const lines = [['Lớp', 'Mã môn', 'Môn', 'MSSV', 'Họ và tên', 'Mức', 'Vắng', 'Tổng buổi', '% vắng', 'Còn được nghỉ', 'Ngày vắng'].map(q).join(',')];
  for (const r of lastRows) {
    lines.push([r.c.name, r.c.code, r.c.subject, r.st.code, r.st.name, DD.LEVEL[r.level].label, r.st.absent, r.st.total, r.pct, r.left, absentDays(r.c, r.st).join(' ')].map(q).join(','));
  }
  FSDIR.saveOrDownload([], 'diem-danh-' + DD.today() + '.csv', new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }))
    .then(at => { if (at) alert('Đã lưu ' + at); });
};
chrome.storage.onChanged.addListener((ch) => { if (ch.classes || ch.log || ch.settings || ch.lastSync || ch.lastError || ch.lastExport || ch.saveHost || ch.en) load(); });
load();
setupUpdateButton($('upd'));
