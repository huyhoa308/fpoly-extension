// Tính toán dùng chung cho dữ liệu EduNext (trang chi tiết, popup, nền)
const EN = (() => {
  const norm = s => String(s || '').replace(/\s+/g, '').toUpperCase();
  const toTime = s => (s ? Date.parse(String(s).replace(' ', 'T') + '+07:00') : NaN);
  const submitted = s => s.st !== 8 && !!(s.file || s.link || s.time);
  const graded = s => s.score != null && s.score !== 0;

  const codeOf = s => String(s || '').split(/[\s↔]/)[0].trim();
  const roomCode = (en, room) => codeOf(((en.courses || {})[room.courseId] || {}).code);
  // Các bài tập EduNext của một lớp gv.poly (khớp tên lớp + mã môn), mới nhất trước
  function forClass(en, c) {
    return forRooms(en, cid => { const r = en.rooms[cid]; return norm(r.name) === norm(c.name) && norm(roomCode(en, r)) === norm(c.code); });
  }
  // Lớp EduNext thuộc môn đang dạy nhưng không có trong gv.poly của mình (vd. lớp khác cùng mã môn)
  function extraRooms(en, classes) {
    if (!en || !en.rooms) return [];
    const codes = new Set(classes.map(c => norm(c.code)));
    return Object.entries(en.rooms).map(([cid, r]) => ({ cid, name: r.name, code: roomCode(en, r), term: r.term }))
      .filter(r => codes.has(norm(r.code)) && !classes.some(c => norm(c.name) === norm(r.name) && norm(c.code) === norm(r.code)));
  }
  function forRooms(en, pick) {
    if (!en || !en.asg) return [];
    const out = [];
    for (const [aid, a] of Object.entries(en.asg)) {
      const room = en.rooms && en.rooms[a.cid];
      if (!room || !pick(String(a.cid))) continue;
      const sub = en.subs && en.subs[aid];
      const list = sub ? sub.list : null;
      const dueT = toTime(a.due);
      out.push({
        aid, cid: a.cid, csid: a.csid, title: a.title, due: a.due, dueT, at: sub && sub.at, list,
        total: list ? list.length : 0,
        done: list ? list.filter(submitted) : [],
        missing: list ? list.filter(s => !submitted(s)) : [],
        ungraded: list ? list.filter(s => submitted(s) && !graded(s)) : [],
        passed: !isNaN(dueT) && dueT < Date.now()
      });
    }
    return out.sort((x, y) => (y.dueT || 0) - (x.dueT || 0));
  }

  // Số bài đã hết hạn mà sinh viên chưa nộp: { MSSV: số bài }
  function missingByRoll(en, c) {
    const m = {};
    for (const a of forClass(en, c)) if (a.passed) for (const s of a.missing) m[s.roll] = (m[s.roll] || 0) + 1;
    return m;
  }

  const fmtDue = a => (a.due ? a.due.slice(8, 10) + '/' + a.due.slice(5, 7) + ' ' + a.due.slice(11, 16) : 'không hạn');
  const url = a => 'https://edunext.fpl.edu.vn/course/activity/assignment?id=' + a.aid + '&classId=' + a.cid + '&sessionId=' + a.csid;
  const driveId = u => { const m = /[?&]id=([\w-]+)/.exec(u) || /\/d\/([\w-]+)/.exec(u); return m ? m[1] : ''; };

  return { forClass, forRooms, extraRooms, missingByRoll, submitted, graded, fmtDue, url, driveId, toTime };
})();
if (typeof self !== 'undefined') self.EN = EN;
