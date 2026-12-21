// Dùng chung cho content script (sync.js), popup và trang báo cáo.
// Dữ liệu chỉ lưu trong chrome.storage.local trên máy này, không gửi đi đâu.

var DD = (() => {
  const DEFAULTS = {
    limit: 20,       // % vắng tối đa (quá mức này là bị cấm thi)
    nearLeft: 1,     // còn được nghỉ <= số buổi này thì báo "sắp quá"
    warnPct: 10,     // đã vắng từ % này thì "cảnh báo"
    intervalMin: 15  // tự cập nhật lại sau bao nhiêu phút khi vào gv.poly
  };

  async function settings() {
    const { settings: s } = await chrome.storage.local.get('settings');
    return Object.assign({}, DEFAULTS, s || {});
  }

  // Số buổi (không tính buổi 300+) của lớp chưa học.
  function remaining(c) {
    return (c && c.sessions ? c.sessions : []).filter(x => Number(x.k) < 300 && !x.done).length;
  }

  // Mức độ của một sinh viên: red (đã quá), orange (sắp quá: còn buổi để vắng thêm mà chỉ còn được nghỉ ≤ nearLeft),
  // yellow (cảnh báo), ok, cancel (đã hủy/rút). c = lớp (để biết còn bao nhiêu buổi chưa học).
  function classify(st, s, c) {
    if (st.cancelled) return { level: 'cancel', allowed: 0, left: 0, pct: 0 };
    const total = st.total || 0;
    const absent = st.absent || 0;
    const allowed = Math.floor(total * s.limit / 100 + 1e-9);
    const left = allowed - absent;
    const pct = total ? Math.round(absent * 1000 / total) / 10 : 0;
    let level = 'ok';
    if (absent > allowed) level = 'red';
    else if (absent > 0 && left <= s.nearLeft && remaining(c) > left) level = 'orange';
    else if (pct >= s.warnPct) level = 'yellow';
    return { level, allowed, left, pct };
  }

  const LEVEL = {
    red: { label: 'Đã quá', order: 0 },
    orange: { label: 'Sắp quá', order: 1 },
    yellow: { label: 'Cảnh báo', order: 2 },
    ok: { label: 'Ổn', order: 3 },
    cancel: { label: 'Đã hủy', order: 4 }
  };

  // "11/02" (tháng/ngày trên hệ thống) -> "02/11"
  function dayVN(md) {
    const m = /^(\d{1,2})\/(\d{1,2})$/.exec(md || '');
    return m ? m[2].padStart(2, '0') + '/' + m[1].padStart(2, '0') : (md || '');
  }

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function todayStr() { return today(); }

  function isActive(c) { return !c.end || c.end >= today(); }

  function timeAgo(t) {
    if (!t) return 'chưa bao giờ';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'vừa xong';
    if (m < 60) return m + ' phút trước';
    const h = Math.round(m / 60);
    if (h < 24) return h + ' giờ trước';
    return new Date(t).toLocaleString('vi-VN');
  }

  // ===== File <Lớp>_DiemDanh.txt (cùng dạng với file cũ trong ChamSocSinhVien) =====
  function folderName(c) { return (c.term || 'Khong ro ky') + ' - Block ' + (c.block || 1); }

  function fileName(c, all) {
    const dup = (all || []).some(o => o.id !== c.id && o.name === c.name && folderName(o) === folderName(c));
    const safe = s => String(s || '').replace(/[^\w.\-]/g, '_');
    return safe(c.name) + (dup ? '_' + safe(c.code) : '') + '_DiemDanh.txt';
  }

  function buildTxt(c) {
    const total = (c.students[0] && c.students[0].total) || c.sessions.filter(s => Number(s.k) < 300).length;
    const mark = v => (v === 1 ? 'P' : v === 0 ? 'A' : '-');
    const L = [
      'Tên Lớp:\t' + c.name,
      'Mã Môn:\t' + c.code + ' (' + (c.skill || c.code) + ')',
      'Tên Môn:\t' + c.subject,
      'Tổng số buổi:\t' + total,
      'Ký hiệu:\tA = vắng, P = có mặt, - = chưa học',
      ['#', 'Mã sinh viên', 'Họ và tên', ...c.sessions.map(s => s.day), 'Tổng', 'Vắng(%)'].join('\t')
    ];
    c.students.forEach((st, i) => {
      const t = st.total || total;
      L.push([i + 1, st.code, st.name, ...c.sessions.map(s => mark(st.att[s.k])), st.absent + '/' + t,
        (t ? Math.round(st.absent * 100 / t) : 0) + '%'].join('\t'));
    });
    return L.join('\n') + '\n';
  }

  // ===== Lịch: giờ các ca (theo trang Lịch của gv.poly) =====
  const CA = { 1: ['07:15', '09:15'], 2: ['09:25', '11:25'], 3: ['12:00', '14:00'], 4: ['14:10', '16:10'], 5: ['16:20', '18:20'], 6: ['18:30', '20:30'] };

  // "11/02" của buổi học -> "2026-11-02" (năm suy ra từ ngày bắt đầu lớp)
  function sessionDate(c, s) {
    const m = /^(\d{1,2})\/(\d{1,2})$/.exec(s.day || '');
    if (!m || !c.start) return '';
    const y0 = Number(c.start.slice(0, 4)), m0 = Number(c.start.slice(5, 7));
    const mm = Number(m[1]), dd = Number(m[2]);
    const y = mm < m0 - 6 ? y0 + 1 : y0;
    return y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }

  function slotsOf(c, slots) { return (slots || []).filter(x => x.cls === c.name && x.code === c.code); }

  // Ca/phòng/khu thường dùng của lớp (lấy theo buổi gần nhất đã thấy trên lịch dạy)
  function place(c, slots) {
    const list = slotsOf(c, slots);
    if (!list.length) return null;
    const cnt = {};
    for (const x of list) { const k = x.ca + '|' + x.room + '|' + x.area; cnt[k] = (cnt[k] || 0) + 1; }
    const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0].split('|');
    return { ca: Number(best[0]), room: best[1], area: best[2] };
  }

  const THU = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

  // Một dòng cho sheet "Lịch học": Lớp, Tên môn, Mã môn, Ngày học, Ca học, Phòng, Khu giảng đường, Buổi 1
  function lichHoc(c, slots) {
    const dates = c.sessions.filter(s => Number(s.k) < 300).map(s => sessionDate(c, s)).filter(Boolean);
    const cnt = {};
    for (const d of dates) { const w = new Date(d + 'T00:00:00').getDay(); cnt[w] = (cnt[w] || 0) + 1; }
    const days = Object.keys(cnt).map(Number).filter(w => cnt[w] >= 3).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const first = c.sessions.find(s => s.k === '1');
    const fd = first ? sessionDate(c, first) : '';
    const p = place(c, slots) || {};
    return {
      lop: c.name, tenMon: c.subject, maMon: c.code,
      ngayHoc: days.map(w => THU[w]).join(' – '),
      ca: p.ca || null, phong: p.room || '', khu: p.area || '',
      buoi1: fd ? fd.slice(8, 10) + '/' + fd.slice(5, 7) + '/' + fd.slice(0, 4) : ''
    };
  }

  // Các buổi dạy hôm nay + đã điểm danh chưa (theo dữ liệu đã lưu)
  function todayPlan(classes, slots, todayStatus) {
    const today = todayStr();
    const list = (slots || []).filter(x => x.date === today);
    const status = todayStatus && todayStatus.date === today ? todayStatus.list : [];
    return list.map(x => {
      const c = Object.values(classes || {}).find(o => o.name === x.cls && o.code === x.code && o.sessions);
      const sess = c ? c.sessions.find(s => sessionDate(c, s) === today) : null;
      const st = status.find(o => o.cls === x.cls && o.code === x.code);
      const [b, e] = CA[x.ca] || [st && st.time || '00:00', '23:59'];
      return Object.assign({}, x, {
        start: b, end: e, session: sess ? sess.k : '',
        done: !!(sess && sess.done), closed: !!(st && /đóng|quá thời gian/i.test(st.status)),
        statusText: st ? st.status : ''
      });
    }).sort((a, b) => a.start.localeCompare(b.start));
  }

  // ===== File .ics (Google Calendar / Outlook) =====
  function buildIcs(classes, slots, exams, dues) {
    const esc = v => String(v || '').replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
    const dt = (d, t) => d.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Diem danh Poly//VI', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Lịch dạy & coi thi (gv.poly)',
      'BEGIN:VTIMEZONE', 'TZID:Asia/Ho_Chi_Minh', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0700', 'TZOFFSETTO:+0700', 'TZNAME:+07', 'END:STANDARD', 'END:VTIMEZONE'];
    let teach = 0, exam = 0, skipped = 0;
    const ev = (uid, d, ca, summary, loc, desc) => {
      const t = CA[ca];
      if (!d || !t) { skipped++; return false; }
      L.push('BEGIN:VEVENT', 'UID:' + uid + '@diemdanh-poly', 'DTSTAMP:' + stamp,
        'DTSTART;TZID=Asia/Ho_Chi_Minh:' + dt(d, t[0]), 'DTEND;TZID=Asia/Ho_Chi_Minh:' + dt(d, t[1]),
        'SUMMARY:' + esc(summary), 'LOCATION:' + esc(loc), 'DESCRIPTION:' + esc(desc), 'END:VEVENT');
      return true;
    };
    for (const c of Object.values(classes || {})) {
      if (!c.sessions || !isActive(c)) continue;
      const def = place(c, slots);
      const seen = slotsOf(c, slots);
      for (const s of c.sessions) {
        const d = sessionDate(c, s);
        const p = seen.find(x => x.date === d) || def;
        if (!p) { skipped++; continue; }
        const isExam = Number(s.k) >= 300;
        if (ev('day-' + c.id + '-' + s.k, d, p.ca, (isExam ? 'Thi/Bảo vệ ' : 'Dạy ') + c.name + ' · ' + c.code + ' (' + p.room + ')',
          p.room + ' – ' + p.area, c.subject + ' · Buổi ' + s.k + ' · Ca ' + p.ca)) teach++;
      }
    }
    for (const x of exams || []) {
      if (ev('thi-' + [x.date, x.ca, x.cls, x.code, x.room].join('-'), x.date, x.ca, 'Coi thi ' + x.cls + ' · ' + x.code + ' (' + x.room + ')',
        x.room + ' – ' + x.area, x.subject + ' · Ca ' + x.ca)) exam++;
    }
    // Hạn nộp bài EduNext: sự kiện 30 phút kết thúc đúng giờ hạn
    let nd = 0;
    for (const { c, a } of dues || []) {
      const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(a.due || '');
      if (!m) continue;
      const endM = Number(m[4]) * 60 + Number(m[5]), stM = Math.max(0, endM - 30);
      const hhmm = x => String(Math.floor(x / 60)).padStart(2, '0') + String(x % 60).padStart(2, '0') + '00';
      const d = m[1] + m[2] + m[3];
      L.push('BEGIN:VEVENT', 'UID:hw-' + a.aid + '@diemdanh-poly', 'DTSTAMP:' + stamp,
        'DTSTART;TZID=Asia/Ho_Chi_Minh:' + d + 'T' + hhmm(stM), 'DTEND;TZID=Asia/Ho_Chi_Minh:' + d + 'T' + hhmm(endM),
        'SUMMARY:' + esc('Hạn nộp ' + c.name + ' · ' + a.title), 'DESCRIPTION:' + esc(c.code + ' · EduNext'), 'END:VEVENT');
      nd++;
    }
    L.push('END:VCALENDAR');
    // Dòng dài > 75 byte phải gập theo chuẩn iCalendar
    const fold = line => { const out = []; let cur = ''; for (const ch of line) { if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch; } out.push(cur); return out.join('\r\n'); };
    return { text: L.map(fold).join('\r\n') + '\r\n', teach, exam, skipped, dues: nd };
  }

  return { CA, sessionDate, place, lichHoc, todayPlan, buildIcs, folderName, fileName, buildTxt, DEFAULTS, settings, classify, remaining, LEVEL, dayVN, today, isActive, timeAgo };
})();
