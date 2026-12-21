// EduNext (edunext.fpl.edu.vn): lưu dữ liệu bài tập / bài nộp mà trang tải về (edunext-hook.js chuyển sang),
// và khi được mở bởi Trợ lý GV Poly (#tlgv-sync) thì tự đi qua các lớp đang dạy của block hiện tại.
(() => {
  const AUTO = location.hash === '#tlgv-sync';
  const STALE_DAYS = 1;   // bài đã quá hạn hơn 1 ngày: coi như xong, không cập nhật lại
  const waiters = [];
  let queue = Promise.resolve();

  // EduNext ghi mã môn kèm kỳ: "AUT103 ↔ [FALL 2026]" -> "AUT103"
  const codeOf = s => String(s || '').split(/[\s↔]/)[0].trim();
  const toTime = s => (s ? Date.parse(String(s).replace(' ', 'T') + '+07:00') : NaN);

  function merge(m) {
    queue = queue.then(async () => {
      const { en = {} } = await chrome.storage.local.get('en');
      en.courses = en.courses || {}; en.rooms = en.rooms || {}; en.asg = en.asg || {}; en.subs = en.subs || {};
      const data = (m.data && m.data.data) || m.data || [];
      if (!Array.isArray(data)) return;
      if (m.path.endsWith('/class/home/lecturer')) {
        for (const c of data) en.courses[c.courseId] = { code: codeOf(c.courseCode), title: c.title };
      } else if (m.path.endsWith('/class/list-class')) {
        const courseId = new URLSearchParams(m.page.split('?')[1] || '').get('id') || m.q.courseId || '';
        for (const r of data) en.rooms[r.id] = { name: r.name, courseId: Number(courseId) || (en.rooms[r.id] || {}).courseId, term: r.semesterName };
      } else if (m.path.endsWith('/assignment/get-assignment-clr')) {
        for (const a of data) {
          en.asg[a.assignmentId] = { cid: a.classId, csid: a.classroomSessionId, title: String(a.title || '').trim(), due: a.dueDate || '', active: a.isActive !== false };
        }
      } else if (m.path.endsWith('/submission/get-submission')) {
        const aid = m.q.assignmentId;
        if (!aid) return;
        en.subs[aid] = {
          at: Date.now(),
          list: data.map(s => ({
            roll: s.rollNumber || '', name: s.userName || '', st: s.status, score: s.score,
            file: s.submissionFile || '', fname: s.fileName || '', link: s.submissionLink || '', time: s.submissionTime || ''
          }))
        };
      }
      en.capAt = Date.now();
      await chrome.storage.local.set({ en });
    }).catch(() => { });
    return queue;
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__tlgv !== 'en') return;
    const m = e.data;
    merge(m).then(() => { for (const w of waiters.slice()) if (w.test(m)) { waiters.splice(waiters.indexOf(w), 1); w.done(m); } });
  });

  if (!AUTO) return;

  // ===== Tự cập nhật trong tab nền =====
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const waitCap = (test, ms) => new Promise((res) => {
    const w = { test, done: res };
    waiters.push(w);
    setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); res(null); } }, ms);
  });
  const go = url => window.postMessage({ __tlgv: 'go', url }, location.origin);
  const findEl = (sel, re) => [...document.querySelectorAll(sel)].find(x => re.test(x.textContent.trim()));
  async function waitEl(sel, re, ms) {
    for (let t = 0; t < ms; t += 300) { const x = findEl(sel, re); if (x) return x; await sleep(300); }
    return null;
  }
  const norm = s => String(s || '').replace(/\s+/g, '').toUpperCase();
  const reText = s => new RegExp('^' + String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');

  async function run() {
    const { classes = {} } = await chrome.storage.local.get('classes');
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    // Chỉ lớp đang dạy và chưa dạy xong buổi cuối
    const reg = c => (c.sessions || []).filter(s => Number(s.k) < 300);
    const targets = Object.values(classes).filter(c => c.students && (!c.end || c.end >= today) && !(reg(c).length && reg(c).every(s => s.done)));
    if (!targets.length) throw new Error('Chưa có lớp đang dạy (cập nhật gv.poly trước)');
    const codes = new Set(targets.map(c => norm(c.code)));

    // 1. Danh sách môn của giảng viên
    const refresh = await waitEl('button', /^Refresh$/i, 20000);
    if (!refresh) throw new Error(/login|dang-nhap/i.test(location.href) ? 'Chưa đăng nhập EduNext' : 'Không thấy trang Môn học của EduNext (chưa đăng nhập?)');
    const p1 = waitCap(m => m.path.endsWith('/class/home/lecturer'), 15000);
    refresh.click();
    const home = await p1;
    if (!home) throw new Error('EduNext không trả danh sách môn');
    const courses = ((home.data && home.data.data) || []).filter(c => codes.has(norm(codeOf(c.courseCode))));

    let nAsg = 0, nSub = 0;
    for (const course of courses) {
      // 2. Tất cả các lớp của môn (một mã môn có thể có nhiều lớp)
      const p2 = waitCap(m => m.path.endsWith('/class/list-class'), 6000);
      go('/course?id=' + course.courseId);
      const lc = await p2;
      let rooms = (lc && lc.data && lc.data.data) || [];
      if (!lc) {
        // EduNext giữ danh sách lớp trong bộ nhớ trang 1 giờ (COURSES_CLASS_<môn>) nên không tải lại
        try { rooms = (JSON.parse(localStorage.getItem('COURSES_CLASS_' + course.courseId)) || {}).data || []; } catch (e) { rooms = []; }
        if (rooms.length) await merge({ path: '/class/list-class', q: {}, page: '/course?id=' + course.courseId, data: { data: rooms } });
      }
      for (const room of rooms) {
        // 3. Bài tập của lớp: chọn lớp rồi mở hộp "Assignments"
        try { localStorage.setItem('COURSE_CLASS_' + course.courseId + '_SELECTED', String(room.id)); } catch (e) { }
        go('/course?id=' + course.courseId + '&classId=' + room.id);
        await sleep(1500);
        // Chọn lớp trong cột "Classes" (không bấm nhầm tên lớp ở chỗ khác)
        const head = await waitEl('div,span,p', /^\d+\s*class(es)?$/i, 8000);
        let col = head; while (col && !(col.textContent || '').includes(room.name)) col = col.parentElement;
        const item = col && [...col.querySelectorAll('div,span,p,li')].find(x => reText(room.name).test(x.textContent.trim()));
        if (item) { item.click(); await sleep(1200); }
        // Nút "Assignments" trong hàng công cụ của môn (cạnh "Slot histories", "Materials"), không phải menu bên trái
        const anchor = await waitEl('button,div,span', /^Slot histories$/i, 8000);
        let bar = anchor; while (bar && !/Assignments/i.test(bar.textContent || '')) bar = bar.parentElement;
        const btn = bar && [...bar.querySelectorAll('button,div,span')].find(x => /^Assignments$/i.test(x.textContent.trim()));
        if (!btn) continue;
        const p3 = waitCap(m => m.path.endsWith('/assignment/get-assignment-clr') && String(m.q.classroomId) === String(room.id), 15000);
        btn.click();
        const ac = await p3;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        const cancel = findEl('button', /^Cancel$/i); if (cancel) cancel.click();
        const list = (ac && ac.data && ac.data.data) || [];
        nAsg += list.length;
        // 4. Bài nộp của các bài còn hạn (hoặc vừa hết hạn trong 1 ngày)
        const { en = {} } = await chrome.storage.local.get('en');
        for (const a of list) {
          const due = toTime(a.dueDate);
          if (!isNaN(due) && due < Date.now() - STALE_DAYS * 864e5) continue;   // đã xong, không cập nhật
          const p4 = waitCap(m => m.path.endsWith('/submission/get-submission') && String(m.q.assignmentId) === String(a.assignmentId), 15000);
          go('/course/activity/assignment?id=' + a.assignmentId + '&classId=' + room.id + '&sessionId=' + a.classroomSessionId);
          if (await p4) nSub++;
          await sleep(600);
        }
      }
    }
    return { courses: courses.length, asg: nAsg, sub: nSub };
  }

  run().then(
    r => chrome.runtime.sendMessage({ type: 'enDone', ok: true, r }),
    e => chrome.runtime.sendMessage({ type: 'enDone', ok: false, error: String(e && e.message || e) })
  );
})();
