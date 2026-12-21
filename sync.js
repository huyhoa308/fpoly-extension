// Chạy trên gv.poly.edu.vn: mỗi lần vào web (cách lần trước >= intervalMin phút) thì
// lấy danh sách lớp + điểm danh của các lớp đang dạy, lưu vào chrome.storage.local.
// Chỉ ĐỌC dữ liệu (GET), không gửi/sửa gì trên hệ thống.

(() => {
  if (window.top !== window) return;
  const ORIGIN = 'https://gv.poly.edu.vn';
  const TERMS_TO_SCAN = 3;          // số học kỳ mới nhất cần xem danh sách lớp
  const GRACE_DAYS = 14;            // lớp kết thúc chưa quá 14 ngày vẫn cập nhật
  const LOG_MAX = 1000;

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // Tải qua pagefetch.js (chạy trong chính trang) để giống hệt trang tự tải.
  let reqId = 0;
  function pageFetch(path, json) {
    return new Promise((resolve, reject) => {
      const id = 'dd' + Date.now() + '_' + (++reqId);
      const timer = setTimeout(() => { window.removeEventListener('message', on); reject(new Error('Hết thời gian chờ ' + path)); }, 30000);
      function on(ev) {
        const m = ev.data;
        if (ev.source !== window || !m || m.dd !== 'res' || m.id !== id) return;
        window.removeEventListener('message', on);
        clearTimeout(timer);
        if (m.error) return reject(new Error(m.error));
        if (m.status < 200 || m.status >= 300) return reject(new Error('HTTP ' + m.status + ' ' + path.split('?')[0]));
        resolve(m.body);
      }
      window.addEventListener('message', on);
      window.postMessage({ dd: 'req', id, path, json: !!json }, location.origin);
    });
  }

  async function getText(path) { return pageFetch(path, false); }

  async function getJson(path) { return JSON.parse(await pageFetch(path, true)); }

  function minusDays(iso, n) {
    const d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  }

  // Đọc bảng "Lớp của tôi" của một học kỳ.
  function parseClasses(html, term) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = [];
    for (const table of doc.querySelectorAll('table')) {
      const head = [...(table.tHead ? table.tHead.rows[0].cells : (table.rows[0] ? table.rows[0].cells : []))]
        .map(c => c.textContent.replace(/\s+/g, ' ').trim().toLowerCase());
      const col = name => head.findIndex(h => h.includes(name));
      const iSubj = col('tên môn'), iCode = col('mã môn'), iName = col('tên lớp'), iTime = col('thời gian');
      if (iName < 0) continue;
      for (const tr of table.querySelectorAll('tbody tr')) {
        const a = tr.querySelector('a[href*="my_class/view/"]');
        if (!a) continue;
        const id = (/my_class\/view\/(\d+)/.exec(a.getAttribute('href')) || [])[1];
        if (!id) continue;
        const cell = i => (i >= 0 && tr.cells[i] ? tr.cells[i].textContent.replace(/\s+/g, ' ').trim() : '');
        const dates = cell(iTime).match(/\d{4}-\d{2}-\d{2}/g) || [];
        out.push({
          id, termId: term.id, term: term.name,
          subject: cell(iSubj), code: cell(iCode), name: cell(iName),
          start: dates[0] || '', end: dates[1] || ''
        });
      }
    }
    return out;
  }

  function parseAttendance(j) {
    const d = j && j.data;
    if (!d || !Array.isArray(d.members)) throw new Error('Dữ liệu điểm danh không đúng dạng');
    const sessions = Object.entries(d.attendances || {})
      .map(([k, s]) => ({ k: String(k), day: s.day || '', done: Number(s.done) || 0 }))
      .sort((a, b) => Number(a.k) - Number(b.k));
    const students = d.members.map(m => {
      const att = {};
      for (const [k, v] of Object.entries(m.attendance || {})) att[k] = Number(v);
      const counted = sessions.filter(s => Number(s.k) < 300).map(s => s.k);
      const absentCalc = counted.filter(k => att[k] === 0).length;
      return {
        code: m.user_code || (m.user && m.user.user_code) || m.member_login || '',
        login: m.member_login || '',
        name: (m.full_name || m.fullname || '').trim(),
        att,
        absent: typeof m.absent === 'number' ? m.absent : absentCalc,
        total: typeof m.total_session === 'number' ? m.total_session : counted.length,
        cancelled: Number(m.IsCancelled) === 1
      };
    });
    const skill = (d.members.find(m => m.skill_code) || {}).skill_code || '';
    return { sessions, students, skill };
  }

  // Block: trong một học kỳ, lớp bắt đầu trong 5 tuần đầu kỳ là Block 1, sau đó là Block 2.
  function assignBlocks(list) {
    const startOf = {};
    for (const c of list) if (c.start && (!startOf[c.termId] || c.start < startOf[c.termId])) startOf[c.termId] = c.start;
    for (const c of list) {
      const t0 = startOf[c.termId];
      if (!t0 || !c.start) { c.block = 1; continue; }
      const days = (new Date(c.start) - new Date(t0)) / 864e5;
      c.block = days < 35 ? 1 : 2;
    }
  }

  // Số điện thoại (trường sms) từ danh sách thành viên lớp
  function parseMembers(j) {
    const ms = (j && j.data && j.data.members) || [];
    return ms.map(m => ({
      code: m.user_code || '', name: (m.fullname || '').trim(), phone: String(m.sms || '').trim()
    })).filter(m => m.code);
  }

  // Bảng điều khiển (/admin): lịch dạy hôm nay (có trạng thái điểm danh), lịch dạy 7 ngày, lịch thi (coi thi) 7 ngày.
  function parseDashboard(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = { today: [], week: [], exams: [] };
    const txt = c => (c ? c.textContent.replace(/\s+/g, ' ').trim() : '');
    for (const t of doc.querySelectorAll('table')) {
      if (!t.rows.length) continue;
      const head = [...t.rows[0].cells].map(c => txt(c).toLowerCase());
      const col = n => head.findIndex(h => h === n || h.startsWith(n));
      const rows = [...t.rows].slice(1).filter(r => r.cells.length >= head.length - 1);
      const iDate = col('ngày'), iCls = col('lớp'), iRoom = col('phòng'), iArea = col('khu giảng đường'), iCa = col('ca học');
      if (iDate < 0 || iCls < 0 || iCa < 0) continue;
      if (head.some(h => h.startsWith('giám thị'))) {
        const iSub = col('mã môn');
        for (const r of rows) {
          const sub = txt(r.cells[iSub]);
          const m = /^(\S+)\s*\((.*)\)$/.exec(sub);
          out.exams.push({ date: txt(r.cells[iDate]).slice(0, 10), cls: txt(r.cells[iCls]), code: m ? m[1] : sub, subject: m ? m[2] : '',
            room: txt(r.cells[iRoom]), area: txt(r.cells[iArea]), ca: Number(txt(r.cells[iCa])) || 0 });
        }
      } else if (head.includes('điểm danh')) {
        const iCode = col('mã môn'), iAtt = col('điểm danh');
        for (const r of rows) {
          const d = txt(r.cells[iDate]);
          out.today.push({ date: d.slice(0, 10), time: (/(\d{2}:\d{2})/.exec(d) || [])[1] || '', cls: txt(r.cells[iCls]), code: txt(r.cells[iCode]),
            room: txt(r.cells[iRoom]), area: txt(r.cells[iArea]), ca: Number(txt(r.cells[iCa])) || 0, status: txt(r.cells[iAtt]) });
        }
      } else {
        const iCode = col('mã môn'), iSubj = col('tên môn');
        for (const r of rows) {
          out.week.push({ date: txt(r.cells[iDate]).slice(0, 10), cls: txt(r.cells[iCls]), code: txt(r.cells[iCode]), subject: txt(r.cells[iSubj]),
            room: txt(r.cells[iRoom]), area: txt(r.cells[iArea]), ca: Number(txt(r.cells[iCa])) || 0 });
        }
      }
    }
    return out;
  }

  // Gộp lịch mới vào lịch đã lưu (giữ ~200 ngày gần nhất), khóa theo ngày + lớp + môn (+ ca, phòng cho lịch thi)
  function mergeByKey(old, add, keyFn, minDate) {
    const map = new Map((old || []).filter(x => x.date >= minDate).map(x => [keyFn(x), x]));
    for (const x of add) map.set(keyFn(x), x);
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.ca - b.ca));
  }

  async function refreshDashboard() {
    const dash = parseDashboard(await getText('/admin'));
    const st = await chrome.storage.local.get(['slots', 'exams']);
    const minDate = minusDays(DD.today(), 200);
    const slots = mergeByKey(st.slots, dash.week.concat(dash.today), x => x.date + '|' + x.cls + '|' + x.code, minDate);
    const exams = mergeByKey(st.exams, dash.exams, x => [x.date, x.ca, x.cls, x.code, x.room].join('|'), minDate);
    await chrome.storage.local.set({ slots, exams, todayStatus: { t: Date.now(), date: DD.today(), list: dash.today } });
    return dash;
  }

  // Ghi nhật ký: buổi nào trước đây chưa vắng mà giờ thành vắng.
  function diff(oldC, newC, now) {
    if (!oldC || !oldC.students) return [];
    const ev = [];
    const prev = new Map(oldC.students.map(s => [s.code, s]));
    const dayOf = new Map(newC.sessions.map(s => [s.k, s.day]));
    for (const s of newC.students) {
      const p = prev.get(s.code);
      if (!p) continue;
      for (const [k, v] of Object.entries(s.att)) {
        if (v === 0 && p.att[k] !== 0) {
          ev.push({ t: now, classId: newC.id, cls: newC.name, subject: newC.code, code: s.code, name: s.name, k, day: dayOf.get(k) || '', absent: s.absent, total: s.total });
        }
      }
    }
    return ev;
  }

  async function sync(force) {
    const st = await chrome.storage.local.get(['lastSync', 'syncLock', 'forceNext']);
    const s = await DD.settings();
    if (st.forceNext) { force = true; await chrome.storage.local.remove('forceNext'); }
    if (!force && Date.now() - (st.lastSync || 0) < s.intervalMin * 60000) { await quickToday(); return { skipped: true }; }
    if (st.syncLock && Date.now() - st.syncLock < 120000) return { skipped: true, busy: true };
    await chrome.storage.local.set({ syncLock: Date.now() });

    try {
      const home = await getText('/teacher/my_class');
      const campus = (/campus_code=["']([^"']+)["']/.exec(home) || [])[1];
      const doc = new DOMParser().parseFromString(home, 'text/html');
      const terms = [...doc.querySelectorAll('#term_id option')].map(o => ({ id: o.value, name: o.textContent.trim() }));
      if (!campus || !terms.length) throw new Error('Chưa đăng nhập hoặc trang Lớp của tôi đã thay đổi');

      const list = [];
      for (const t of terms.slice(0, TERMS_TO_SCAN)) {
        list.push(...parseClasses(await getText('/teacher/my_class?term_id=' + encodeURIComponent(t.id)), t));
        await sleep(300);
      }

      assignBlocks(list);
      try { await refreshDashboard(); } catch (e) { /* bảng điều khiển lỗi: vẫn cập nhật điểm danh */ }
      const { classes: old = {}, log = [] } = await chrome.storage.local.get(['classes', 'log']);
      const classes = Object.assign({}, old);
      const cutoff = minusDays(DD.today(), GRACE_DAYS);
      const now = Date.now();
      let updated = 0, failed = 0, events = [], ids = [];

      for (const c of list) {
        const prev = old[c.id];
        if (c.end && c.end < cutoff && prev) { classes[c.id] = Object.assign({}, prev, c); continue; }
        if (c.end && c.end < cutoff && !prev) continue; // lớp đã xong từ lâu: bỏ qua
        try {
          const a = parseAttendance(await getJson('/teacher/group/get_attendance_by_group_id/' + c.id + '?campus_code=' + encodeURIComponent(campus)));
          let contacts = prev && prev.contacts;
          try {
            contacts = parseMembers(await getJson('/teacher/group/get_group_member_by_id/' + c.id + '?campus_code=' + encodeURIComponent(campus)));
          } catch (e) { /* giữ số cũ */ }
          const nc = Object.assign({}, c, a, { syncedAt: now, contacts });
          events = events.concat(diff(prev, nc, now));
          classes[c.id] = nc;
          ids.push(c.id);
          updated++;
        } catch (e) {
          failed++;
          if (prev) classes[c.id] = Object.assign({}, prev, c);
        }
        await sleep(300);
      }

      const newLog = events.concat(log).slice(0, LOG_MAX);
      await chrome.storage.local.set({ classes, log: newLog, lastSync: now, lastError: failed ? `Không lấy được ${failed} lớp` : '' });
      // Lưu file txt qua chương trình lưu file trên máy (chỉ khi máy có cài; không có thì bỏ qua)
      let save = null;
      if (ids.length) {
        try { save = await chrome.runtime.sendMessage({ type: 'export', ids }); } catch (e) { save = { ok: false, error: e.message }; }
      }
      return { updated, failed, events: events.length, classes, save };
    } catch (e) {
      await chrome.storage.local.set({ lastError: e.message });  // không ghi lastSync -> lần vào sau thử lại ngay
      return { error: e.message };
    } finally {
      await chrome.storage.local.remove('syncLock');
    }
  }

  // Làm mới nhanh (tối đa 2 phút/lần): bảng điều khiển + điểm danh của các lớp có buổi dạy hôm nay
  async function quickToday() {
    try {
      const st = await chrome.storage.local.get(['quickAt', 'classes', 'syncLock']);
      if (st.syncLock || Date.now() - (st.quickAt || 0) < 120000) return;
      await chrome.storage.local.set({ quickAt: Date.now() });
      const dash = await refreshDashboard();
      const classes = st.classes || {};
      const home = await getText('/teacher/my_class');
      const campus = (/campus_code=["']([^"']+)["']/.exec(home) || [])[1];
      if (!campus) return;
      const changed = {};
      for (const t of dash.today) {
        const c = Object.values(classes).find(x => x.name === t.cls && x.code === t.code && x.students);
        if (!c || changed[c.id]) continue;
        const a = parseAttendance(await getJson('/teacher/group/get_attendance_by_group_id/' + c.id + '?campus_code=' + encodeURIComponent(campus)));
        changed[c.id] = Object.assign({}, c, a, { syncedAt: Date.now() });
      }
      if (Object.keys(changed).length) {
        const cur = (await chrome.storage.local.get('classes')).classes || {};
        await chrome.storage.local.set({ classes: Object.assign(cur, changed) });
      }
    } catch (e) { /* bỏ qua */ }
  }

  // ===== Thông báo nhỏ ở góc trang sau khi cập nhật =====
  async function toast(res) {
    if (!res || res.skipped) return;
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646';
    const root = host.attachShadow({ mode: 'closed' });
    const box = document.createElement('div');
    box.style.cssText = 'font:13px/1.45 system-ui,Segoe UI,Arial;background:#fff;color:#222;border:1px solid #ddd;border-left:4px solid #f27024;border-radius:8px;padding:10px 14px;box-shadow:0 4px 16px rgba(0,0,0,.15);max-width:320px;cursor:pointer';
    const title = document.createElement('b');
    title.textContent = 'Trợ lý GV Poly';
    box.append(title, document.createElement('br'));

    const line = document.createElement('span');
    if (res.error) {
      line.textContent = 'Không cập nhật được: ' + res.error;
    } else {
      const s = await DD.settings();
      let red = 0, orange = 0;
      for (const c of Object.values(res.classes)) {
        if (!DD.isActive(c) || !c.students) continue;
        for (const st of c.students) {
          const l = DD.classify(st, s, c).level;
          if (l === 'red') red++; else if (l === 'orange') orange++;
        }
      }
      const parts = ['Đã cập nhật ' + res.updated + ' lớp'];
      if (res.events) parts.push(res.events + ' lượt vắng mới');
      if (red) parts.push(red + ' SV đã quá ' + s.limit + '%');
      if (orange) parts.push(orange + ' SV sắp quá');
      line.textContent = parts.join(' · ');
      if (res.save && !res.save.noHost) {
        const sv = document.createElement('div');
        sv.style.cssText = 'margin-top:4px;color:' + (res.save.ok ? '#188038' : '#d93025');
        sv.textContent = res.save.summary || res.save.error || '';
        box.append(sv);
      }
    }
    const hint = document.createElement('div');
    hint.style.cssText = 'color:#888;font-size:12px;margin-top:2px';
    hint.textContent = 'Bấm để xem chi tiết';
    box.append(line, hint);
    root.append(box);
    box.addEventListener('click', () => { chrome.runtime.sendMessage({ type: 'openReport' }); host.remove(); });
    document.documentElement.append(host);
    setTimeout(() => host.remove(), 8000);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg && msg.type === 'syncNow') {
      sync(true).then(r => { toast(r); reply({ ok: !r.error, error: r.error, updated: r.updated }); });
      return true;
    }
  });

  sync(false).then(toast).catch(() => {});
})();
