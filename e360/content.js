// E360 Proctor - Giao diện mới. Chỉ đổi trình bày, không đụng vào chức năng của trang.
(function () {
  'use strict';
  var KEY = 'e360x-off';
  var root = document.documentElement;
  var IN_FRAME = window !== window.top;
  // Trang Nhập điểm mở bên trong panel trượt (iframe tên e360x-score): ẩn khung trang, chỉ giữ nội dung.
  var EMBED = IN_FRAME && window.name === 'e360x-score';
  if (IN_FRAME && !EMBED) return; // iframe khác của trang: không đụng tới
  if (EMBED) root.classList.add('e360x-embed');
  // Trang Yêu cầu / Lịch coi thi: ẩn phần gốc ngay từ đầu (trước khi trang hiện) để không chớp giao diện cũ
  if (/ProctorRequest/i.test(location.pathname)) root.classList.add('e360x-p-req');
  if (/\/Proctor\/Schedule/i.test(location.pathname)) root.classList.add('e360x-sched-page');

  // ===== Chuyển menu: hiệu ứng trượt mượt giữa các trang (View Transitions giữa 2 trang, Chrome 126+) =====
  // Ô menu đang chọn trượt tới mục mới, nội dung trang trượt theo hướng đi lên/xuống của menu.
  if (!EMBED) (function () {
    var st = document.createElement('style'); st.id = 'e360x-vt';
    st.textContent =
      '@view-transition { navigation: auto; }' +
      'html.e360x-on .main-sidebar .sidebar-menu > li.active:not(li.active ~ li.active) { view-transition-name: e360x-menu; }' +   // chỉ 1 mục, trùng tên là trình duyệt huỷ hiệu ứng
      'html.e360x-on .main-header { view-transition-name: e360x-header; }' +
      'html.e360x-on .main-sidebar { view-transition-name: e360x-side; }' +
      // Đặt tên cho phần thân trang (không đặt cho .content-wrapper: sẽ đè mất thanh tiêu đề cố định nằm trong nó)
      'html.e360x-on .content-wrapper > section.content { view-transition-name: e360x-main; }' +
      'html.e360x-on .content-header-big { view-transition-name: e360x-top; }' +
      '::view-transition-group(e360x-top) { animation-duration: .45s; }' +
      '::view-transition-old(root), ::view-transition-new(root) { animation: none; }' +
      '::view-transition-old(e360x-header), ::view-transition-new(e360x-header), ::view-transition-old(e360x-side), ::view-transition-new(e360x-side) { animation: none; }' +
      '::view-transition-group(e360x-menu) { animation-duration: .45s; animation-timing-function: cubic-bezier(.2,.8,.2,1); }' +
      '::view-transition-old(e360x-menu), ::view-transition-new(e360x-menu) { animation-duration: .45s; }' +
      '::view-transition-group(e360x-main) { animation-duration: .45s; }' +
      '::view-transition-old(e360x-main) { animation: e360x-vt-out .3s cubic-bezier(.4,0,.2,1) both; }' +
      '::view-transition-new(e360x-main) { animation: e360x-vt-in .45s cubic-bezier(.2,.8,.2,1) both; }' +
      'html:active-view-transition-type(e360x-up)::view-transition-old(e360x-main) { animation-name: e360x-vt-out-up; }' +
      'html:active-view-transition-type(e360x-up)::view-transition-new(e360x-main) { animation-name: e360x-vt-in-up; }' +
      '@keyframes e360x-vt-out { to { opacity: 0; transform: translateY(-60px); } }' +
      '@keyframes e360x-vt-in { from { opacity: 0; transform: translateY(90px); } }' +
      '@keyframes e360x-vt-out-up { to { opacity: 0; transform: translateY(60px); } }' +
      '@keyframes e360x-vt-in-up { from { opacity: 0; transform: translateY(-90px); } }' +
      '@media (prefers-reduced-motion: reduce) { @view-transition { navigation: none; } }';
    (document.head || root).appendChild(st);
    function menuIndex() {
      var lis = document.querySelectorAll('.main-sidebar .sidebar-menu > li');
      for (var i = 0; i < lis.length; i++) if (lis[i].classList.contains('active')) return i;
      return -1;
    }
    // Trang cũ: nhớ vị trí menu đang chọn. Trang mới: so sánh để biết đi xuống hay đi lên.
    window.addEventListener('pageswap', function (e) {
      if (!e.viewTransition) return;
      try { sessionStorage.setItem('e360x-mi', String(menuIndex())); } catch (x) {}
    });
    window.addEventListener('pagereveal', function (e) {
      if (!e.viewTransition) return;
      if (!root.classList.contains('e360x-on')) { e.viewTransition.skipTransition(); return; }
      var from = -1; try { from = parseInt(sessionStorage.getItem('e360x-mi'), 10); } catch (x) {}
      var to = menuIndex();
      if (from >= 0 && to >= 0 && to < from && e.viewTransition.types) e.viewTransition.types.add('e360x-up');
    });
  })();

  // ===== Ảnh sinh viên (file.poly.edu.vn) =====
  // Lý do ảnh chậm: (1) máy chủ mất 1-3 giây cho MỖI ảnh; (2) gọi nhiều ảnh cùng lúc là máy chủ từ chối hết, rồi chặn cả một lúc;
  // (3) link ảnh có timestamp + checksum đổi mỗi lần tải trang nên trình duyệt không bao giờ dùng lại ảnh đã tải.
  // Cách làm: giữ ảnh trong bộ nhớ đệm riêng (Cache Storage, theo đường dẫn file, 14 ngày) -> lần sau hiện ngay;
  // ảnh chưa có thì chặn trang tải ồ ạt, tự tải LẦN LƯỢT từng ảnh, cứ được 3 ảnh hiện lên một lần.
  var IMG_HOST = 'file.poly.edu.vn', IMG_CACHE = 'e360x-avatars-v1', IMG_TTL = 60 * 864e5;
  var BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  var imgPending = new Map();  // key -> { src, imgs: [], state: 'wait' | 'ok', n, url }
  var imgQueue = [], imgBusy = false, imgFlushTimer = null, imgUrls = new Map(), imgFails = 0;
  // Nhịp gọi tự điều chỉnh: máy chủ trả 429 thì giãn ra, tải được thì rút ngắn dần (ít bị chặn hơn so với gọi dồn rồi chờ lâu)
  var imgGap = 1200, IMG_GAP_MIN = 700, IMG_GAP_MAX = 12000;
  // Ảnh gần màn hình nhất được tải trước
  function imgNextKey() {
    var best = 0, bestD = Infinity, vh = innerHeight;
    for (var i = 0; i < imgQueue.length; i++) {
      var job = imgPending.get(imgQueue[i]); if (!job) continue;
      var im = job.imgs[0], d = 1e9;
      if (im && im.isConnected) { var r = im.getBoundingClientRect(); d = r.bottom < 0 ? -r.bottom + vh : r.top > vh ? r.top - vh : 0; if (!r.height && !r.width) d = 1e8; }
      if (d < bestD) { bestD = d; best = i; if (!d) break; }
    }
    return imgQueue.splice(best, 1)[0];
  }
  var cacheP = null;
  function imgCache() { if (!cacheP) cacheP = (window.caches ? caches.open(IMG_CACHE) : Promise.reject(new Error('no cache'))); return cacheP; }
  function imgGet(key) {
    return imgCache().then(function (c) { return c.match(key); }).then(function (r) {
      if (!r || Date.now() - Number(r.headers.get('x-e360x-t') || 0) >= IMG_TTL) return null;
      return r.blob().then(function (b) { return URL.createObjectURL(b); });
    });
  }
  function imgPut(key, b) {
    imgCache().then(function (c) { return c.put(key, new Response(b, { headers: { 'content-type': b.type, 'x-e360x-t': String(Date.now()) } })); }).catch(function () {});
    return Promise.resolve(URL.createObjectURL(b));
  }
  function imgKey(src) {
    try {
      var u = new URL(src, location.href);
      if (u.host !== IMG_HOST) return '';
      var path = u.searchParams.get('path');
      return path ? 'https://e360x.local/' + (u.searchParams.get('campus_code') || '') + '/' + encodeURIComponent(path) : '';
    } catch (e) { return ''; }
  }
  function imgShow(img, url) {
    img.dataset.e360xApply = '1';
    img.classList.remove('e360x-imgwait');
    img.removeAttribute('srcset');
    img.setAttribute('src', url);
    img.classList.remove('e360x-noimg');
  }
  function imgFlush() {
    clearTimeout(imgFlushTimer); imgFlushTimer = null;
    imgPending.forEach(function (job, key) {
      if (job.state !== 'ok') return;
      job.imgs.forEach(function (img) { imgShow(img, job.url); });
      imgPending.delete(key);
    });
  }
  function imgCheckDone() {
    // Cứ đủ 3 ảnh tải xong (hoặc hết ảnh chờ) thì cập nhật lên giao diện một lần; còn lẻ thì chờ tối đa 3 giây
    var waiting = false, okCount = 0;
    imgPending.forEach(function (job) { if (job.state === 'wait') waiting = true; else okCount++; });
    if (!okCount) return;
    if (!waiting || okCount >= 3) imgFlush();
    else if (!imgFlushTimer) imgFlushTimer = setTimeout(imgFlush, 3000);
  }
  function imgPump() {
    if (imgBusy || !imgQueue.length) return;
    var key = imgNextKey(), job = imgPending.get(key);
    if (!job || job.state === 'ok') return imgPump();
    imgBusy = true;
    var done = false, ctl = window.AbortController ? new AbortController() : null;
    function finish(url, wait) {
      if (done) return; done = true; imgBusy = false;
      if (url) {
        imgFails = 0; job.state = 'ok'; job.url = url; imgUrls.set(key, url); imgCheckDone();
        imgGap = Math.max(IMG_GAP_MIN, imgGap * 0.85);
        setTimeout(imgPump, imgGap);
      } else {
        // Máy chủ từ chối (429 = gọi quá nhiều): DỪNG CẢ HÀNG ĐỢI một lúc rồi thử lại đúng ảnh này,
        // không lao sang ảnh khác (càng gọi càng bị chặn lâu)
        if (wait === -1) {   // SV không có ảnh (404): bỏ qua, hiện hình mặc định, không chặn hàng đợi
          job.imgs.forEach(function (im) { im.classList.remove('e360x-imgwait'); });
          imgPending.delete(key); setTimeout(imgPump, imgGap); return;
        }
        imgFails++; job.n++;
        imgQueue.push(key);   // thử lại sau, cho ảnh khác lên trước
        imgGap = Math.min(IMG_GAP_MAX, imgGap * 1.6 + 800);
        var d = Math.max(wait || 0, imgGap);
        setTimeout(imgPump, d + Math.random() * 300);
      }
    }
    var to = setTimeout(function () { if (ctl) ctl.abort(); finish(null); }, 20000);
    fetch(job.src, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) {
          var ra = Number(r.headers.get('retry-after')) || 0;
          var err = new Error('bad'); err.wait = (r.status === 404 || r.status === 410) ? -1 : ra ? Math.min(ra, 60) * 1000 : 0; throw err;
        }
        return r.blob();
      })
      .then(function (b) { clearTimeout(to); return imgPut(key, b); })
      .then(function (url) { finish(url); })
      .catch(function (e) { clearTimeout(to); finish(null, e && e.wait); });
  }
  function imgEnqueue(img, key, src) {
    var job = imgPending.get(key);
    if (job) { if (job.imgs.indexOf(img) < 0) job.imgs.push(img); if (job.state === 'ok') imgCheckDone(); return; }
    imgPending.set(key, { src: src, imgs: [img], state: 'wait', n: 0 });
    imgQueue.push(key);
    setTimeout(imgPump, 50);
  }
  // Ảnh vừa xuất hiện trên trang: có trong bộ nhớ đệm -> hiện ngay; chưa có -> chặn tải ồ ạt, đưa vào hàng đợi
  function takeImg(img) {
    if (!img || img.dataset.e360xApply || img.dataset.e360xKey) return;
    var src = img.getAttribute('src');
    var key = src && imgKey(src);
    if (!key) return;
    img.dataset.e360xKey = key;
    img.dataset.e360xSrc = src;
    var mem = imgUrls.get(key);
    if (mem) return imgShow(img, mem);
    img.classList.add('e360x-noimg', 'e360x-imgwait');
    img.setAttribute('src', BLANK);   // huỷ lượt tải của trang (máy chủ sẽ từ chối khi bị gọi cùng lúc)
    imgGet(key).then(function (url) {
      if (url) { url = imgUrls.get(key) || url; imgUrls.set(key, url); return imgShow(img, url); }
      imgEnqueue(img, key, src);
    }).catch(function () { imgEnqueue(img, key, src); });
  }
  function scanImgs(rootEl) {
    if (!rootEl || !rootEl.querySelectorAll) return;
    if (rootEl.tagName === 'IMG') return takeImg(rootEl);
    rootEl.querySelectorAll('img[src*="' + IMG_HOST + '"]').forEach(takeImg);
  }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      if (m.type === 'attributes') { var t = m.target; if (t.tagName === 'IMG' && (t.getAttribute('src') || '').indexOf(IMG_HOST) >= 0) { delete t.dataset.e360xKey; delete t.dataset.e360xApply; takeImg(t); } return; }
      m.addedNodes.forEach(function (n) { if (n.nodeType === 1) scanImgs(n); });
    });
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  // Ảnh từ nơi khác (không phải máy chủ ảnh SV) bị lỗi: chỉ hiện hình mặc định
  function queueBrokenImg(img) {
    if (!img || !img.getAttribute('src')) return;
    var key = imgKey(img.getAttribute('src'));
    if (key) { delete img.dataset.e360xKey; delete img.dataset.e360xApply; return takeImg(img); }
    img.classList.add('e360x-noimg');
  }
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.closest && t.closest('.content, .content-wrapper') && !/^(blob|data):/.test(t.getAttribute('src'))) queueBrokenImg(t);
  }, true);
  function retryBrokenNow() { scanImgs(document); }

  // Đang lăn chuột: tạm tắt hiệu ứng rê chuột để Chrome không phải vẽ lại các dòng chạy qua dưới con trỏ
  var scrollTimer = null;
  window.addEventListener('scroll', function () {
    if (!scrollTimer) root.classList.add('e360x-scrolling');
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { scrollTimer = null; root.classList.remove('e360x-scrolling'); }, 140);
  }, { passive: true });

  // Ghi thuộc tính chỉ khi giá trị khác (setAttribute cùng giá trị vẫn tạo thay đổi DOM -> kích hoạt các bộ quan sát lặp lại)
  // Biểu tượng tab: logo FPT (trang e360 không có favicon)
  function setFavicon() {
    if (window !== window.top || !document.head || document.querySelector('link[rel~=icon]')) return;
    try { var l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/png'; l.href = chrome.runtime.getURL('e360/favicon.png'); document.head.appendChild(l); } catch (e) { }
  }
  function setA(el, k, v) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); }
  function isOn() { return localStorage.getItem(KEY) !== '1'; }
  function apply() { root.classList.toggle('e360x-on', isOn()); updateBtn(); }

  // Áp dụng ngay từ document_start để không bị nháy giao diện cũ
  apply();
  // Trang Điểm danh: ẩn thân bảng + dãy số máy tới khi tiện ích dựng xong (tối đa 3 giây) -> lần đầu thấy luôn giao diện cuối
  var bootOn = isOn() && /\/proctor\/checkin/i.test(location.pathname) && window === window.top;
  if (bootOn) { root.classList.add('e360x-boot'); setTimeout(function () { bootDone(true); }, 3000); }
  function bootDone(force) {
    if (!bootOn) return;
    if (!force) {
      var tr = document.querySelector('#checkInTable > tbody > tr');
      if (!tr || !(tr.querySelector('input.e360x-grp') || tr.querySelector('.dataTables_empty'))) return;
    }
    bootOn = false;
    requestAnimationFrame(function () { root.classList.remove('e360x-boot'); colLock(); });
  }
  // Khoá độ rộng cột bảng Điểm danh theo lần dựng đầu: chữ/số trong ô đổi (N/A -> 8.50, Đã ký...) không làm cả bảng xô lệch.
  // Tính lại khi đổi cỡ cửa sổ, ẩn/hiện cột, số dòng đổi. Màn hình hẹp (dạng thẻ) không khoá.
  var colSt = null, colN = -1;
  function colLock() {
    var t = document.getElementById('checkInTable'); if (!t || bootOn) return;
    if (!colSt) { colSt = document.createElement('style'); colSt.id = 'e360x-colw'; (document.head || root).appendChild(colSt); }
    var rows = t.querySelectorAll(':scope > tbody > tr'), n = rows.length;
    colSt.textContent = '';
    colN = n;
    if (!root.classList.contains('e360x-on') || window.innerWidth <= 900 || n < 1 || t.querySelector('.dataTables_empty')) return;
    var ths = t.querySelectorAll(':scope > thead > tr:first-child > th'), css = '', tw = t.getBoundingClientRect().width;
    if (!tw) return;
    [].forEach.call(ths, function (th, i) {
      var w = th.getBoundingClientRect().width; if (!w) return;
      w = Math.round(w * 100) / 100;
      css += 'html.e360x-on #checkInTable > thead > tr > th:nth-child(' + (i + 1) + '){width:' + w + 'px!important;min-width:' + w + 'px!important;max-width:' + w + 'px!important}';
    });
    css += 'html.e360x-on #checkInTable{table-layout:fixed!important;width:' + Math.round(tw) + 'px!important}' +
      'html.e360x-on #checkInTable > tbody > tr > td{overflow-wrap:break-word}';
    colSt.textContent = css;
  }
  function colCheck() {   // số dòng đổi -> khoá lại theo nội dung mới
    var t = document.getElementById('checkInTable'); if (!t || bootOn || !colSt) return;
    if (t.querySelectorAll(':scope > tbody > tr').length !== colN) colLock();
  }

  function toggle() {
    if (isOn()) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY);
    apply();
  }

  var btn;
  function updateBtn() {
    if (!btn) return;
    var on = isOn();
    btn.textContent = on ? '◐ Giao diện gốc' : '◑ Giao diện mới';
    btn.title = (on ? 'Quay lại giao diện gốc' : 'Bật giao diện mới') + ' (Alt+T)';
  }

  // Xử lý theo từng dòng bảng (chỉ dòng mới/đổi) để không quét lại cả trang mỗi lần DOM đổi.
  //  - data-label cho ô bảng (hiển thị dạng thẻ trên màn hình hẹp)
  //  - đánh dấu dòng có nút thao tác (ca đang mở) / dòng đang chờ
  //  - trang CheckIn: gói radio + chữ vào span để căn hàng và tô lựa chọn đang chọn (input giữ nguyên)
  var headCache = new WeakMap();
  function headsOf(t) {
    var h = headCache.get(t);
    if (!h || !h.length) {
      h = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
      headCache.set(t, h);
    }
    return h;
  }
  function processRow(tr) {
    var t = tr.closest('table');
    if (!t || !tr.parentNode || tr.parentNode.tagName !== 'TBODY') return;
    var heads = headsOf(t);
    for (var i = 0; i < tr.children.length; i++) {
      var td = tr.children[i];
      if (heads[i] && !td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i]);
    }
    // Mã SV: "PD13860 <br> USB:02" -> một dòng "PD13860 · USB:02"
    var codeTd = tr.parentNode && tr.parentNode.parentNode && tr.parentNode.parentNode.id === 'checkInTable' && tr.children[2];
    if (codeTd && !codeTd.dataset.e360xCode) {
      codeTd.dataset.e360xCode = '1';
      codeTd.querySelectorAll('br').forEach(function (br) { var s = document.createElement('span'); s.className = 'e360x-sep'; s.textContent = ' · '; br.replaceWith(s); });
      // Ẩn phần "USB:01" (vẫn giữ trong trang để tìm SV theo số máy)
      [].slice.call(codeTd.childNodes).forEach(function (n) {
        if (n.nodeType === 3 && /USB/i.test(n.textContent)) { var u = document.createElement('span'); u.className = 'e360x-usb'; n.replaceWith(u); u.appendChild(n); }
      });
    }
    // Bỏ cột Mã SV (ẩn bằng CSS, vẫn giữ trong trang để các chức năng khác đọc): mã SV hiện trên ảnh, ô Nhóm dưới ảnh
    var avTd = codeTd && tr.children[1];
    if (avTd && !avTd.querySelector('.e360x-code-top')) {
      var cm = (codeTd.textContent || '').match(/[A-Za-z]{2}\d{3,}/);
      if (cm) { var ct = document.createElement('div'); ct.className = 'e360x-code-top'; ct.textContent = cm[0]; avTd.insertBefore(ct, avTd.firstChild); }
    }
    if (codeTd && !tr.querySelector('.e360x-grp')) grpAddInput(avTd || codeTd, tr);
    var ready = !!tr.querySelector('a.btn, button.btn');
    tr.classList.toggle('e360x-ready', ready);
    var warn = tr.querySelector('.lbl-warning');
    tr.classList.toggle('e360x-wait', !ready && !!warn);
    // Ẩn dòng trống (br) trước nhãn "Chưa đến giờ..." trùng lặp ở cột 2
    if (warn && warn.previousElementSibling && warn.previousElementSibling.tagName === 'BR') warn.previousElementSibling.classList.add('e360x-hide');
    if (t.id === 'checkInTable') {
      nsSoon();
      // Điểm thay đổi (Tải lại điểm / lưu điểm) → xếp lại nhóm, đánh dấu SV thiếu điểm
      tr.querySelectorAll('[id^="scoreWrap_"], [id^="signWrap_"]').forEach(function (sw) {
        if (sw.e360xObs) return; sw.e360xObs = true;
        new MutationObserver(function () { grpSchedule(true); }).observe(sw, { childList: true, characterData: true, subtree: true });
      });
      tr.querySelectorAll('input[type=radio]').forEach(function (r) {
        if (r.parentNode.classList && r.parentNode.classList.contains('e360x-opt')) return;
        var txt = r.nextSibling;
        if (!txt || txt.nodeType !== 3 || !txt.textContent.trim()) return;
        var s = document.createElement('span');
        s.className = 'e360x-opt';
        r.parentNode.insertBefore(s, r);
        s.appendChild(r);
        s.appendChild(txt);
      });
      // Thời gian điểm danh (chữ đứng đầu ô "Ghi chú điểm danh") -> span nhỏ để định dạng
      var noteTd = tr.children[8];
      if (noteTd && !noteTd.querySelector('.e360x-ts')) {
        var first = noteTd.firstChild;
        while (first && first.nodeType === 3 && !first.textContent.trim()) first = first.nextSibling;
        if (first && first.nodeType === 3) {
          var ts = document.createElement('span');
          ts.className = 'e360x-ts';
          noteTd.insertBefore(ts, first);
          ts.appendChild(first);
          // Chuyển sang cột "Điểm danh?", chỉ hiện giờ (di chuột để xem đầy đủ)
          var raw = ts.textContent.trim(), tm = raw.match(/\d{1,2}:\d{2}(:\d{2})?/);
          ts.title = 'Điểm danh lúc ' + raw;
          if (tm) ts.textContent = tm[0];
          var attTd = tr.children[7];
          if (attTd) {
            attTd.querySelectorAll('.e360x-ts').forEach(function (o) { o.remove(); });   // ô ghi chú vừa vẽ lại: thay giờ cũ
            attTd.insertBefore(ts, attTd.firstChild);
          }
        }
      }
      tr.querySelectorAll('span[id^="saveCheck"]').forEach(saveMark);
      // Gói nội dung ô vào 1 khung flex để sắp hàng: [thời gian] [ô nhập] [ghi chú nhanh...] / [Xóa ghi chú][Lưu][Đã lưu]
      if (noteTd && !noteTd.querySelector('.e360x-note')) {
        var box = document.createElement('div');
        box.className = 'e360x-note';
        while (noteTd.firstChild) box.appendChild(noteTd.firstChild);
        noteTd.appendChild(box);
      }
      markRow(tr);
    }
  }
  function processAll() {
    document.querySelectorAll('.content table tbody > tr').forEach(processRow);
  }

  // Trang CheckIn: đo chiều cao thanh trên cố định để đẩy nội dung xuống đúng.
  function measureHeader() {
    var h = document.querySelector('.content-header-big');
    root.classList.toggle('e360x-bighdr', !!h);
    if (h) root.style.setProperty('--x-bighdr', h.offsetHeight + 'px');
  }

  function markRow(tr) {
    var absent = false, late = false;
    tr.querySelectorAll('.e360x-opt').forEach(function (s) {
      var r = s.querySelector('input');
      s.classList.toggle('is-on', !!(r && r.checked));
      var k = s.textContent.trim().toLowerCase();
      if (!s.dataset.k) {
        s.dataset.k = k.indexOf('có mặt') === 0 ? 'present' : k.indexOf('vắng') === 0 ? 'absent' :
          k.indexOf('đến muộn') === 0 ? 'late' : k.indexOf('xóa') === 0 ? 'clear' : 'note';
        s.title = s.textContent.trim();
      }
      if (r && r.checked) {
        if (k.indexOf('vắng') === 0) absent = true;
        if (k.indexOf('đến muộn') === 0) late = true;
      }
    });
    tr.classList.toggle('e360x-absent', absent);
    tr.classList.toggle('e360x-late', late);
  }

  // ===== Panel nhập điểm trượt từ phải (thay cho mở tab mới) =====
  var panel, frame, panelTitle, panelRow;
  function buildPanel() {
    panel = document.createElement('div');
    panel.id = 'e360x-panel';
    panel.innerHTML =
      '<div class="e360x-panel-backdrop"></div>' +
      '<aside class="e360x-panel-box" role="dialog" aria-label="Nhập điểm">' +
      '<header class="e360x-panel-head">' +
      '<div class="e360x-panel-title"></div>' +
      '<span class="e360x-panel-keys"><kbd>Alt</kbd>+<kbd>Enter</kbd> lưu · <kbd>Enter</kbd> đóng thông báo</span>' +
      '<a class="e360x-panel-newtab" target="_blank" title="Mở trong tab mới">↗ Tab mới</a>' +
      '<button type="button" class="e360x-panel-close" title="Đóng (Esc)">✕</button>' +
      '</header>' +
      '<div class="e360x-panel-pts" hidden></div>' +
      '<iframe name="e360x-score" class="e360x-panel-frame"></iframe>' +
      '</aside>';
    document.body.appendChild(panel);
    frame = panel.querySelector('iframe');
    panelTitle = panel.querySelector('.e360x-panel-title');
    panel.querySelector('.e360x-panel-backdrop').addEventListener('click', closePanel);
    panel.querySelector('.e360x-panel-close').addEventListener('click', closePanel);
    panel.querySelector('.e360x-panel-newtab').addEventListener('click', closePanel);
    frame.addEventListener('load', function () {
      if (frame.getAttribute('src') && frame.getAttribute('src') !== 'about:blank') {
        panel.classList.remove('is-loading');
        if (!panel.classList.contains('is-open')) return;
        // Đặt con trỏ vào ô điểm đầu tiên còn trống để gõ ngay (phím tắt hoạt động trong khung này)
        try {
          var d = frame.contentDocument, inputs = d.querySelectorAll('.score-input'), target = inputs[0];
          for (var i = 0; i < inputs.length; i++) { if (!inputs[i].value.trim()) { target = inputs[i]; break; } }
          frame.contentWindow.focus();
          if (target) { target.focus(); target.select(); }
        } catch (err) { /* khác nguồn: bỏ qua */ }
      }
    });
  }
  // Phần cố định của trang Nhập điểm (CSS, script, ảnh): ghi nhớ danh sách, nạp sẵn vào bộ nhớ đệm lúc rảnh -> mở panel chỉ còn tải phần dữ liệu
  var WARM_KEY = 'e360x-warm-assets', warmDone = false;
  function warmFetch(list) {
    var i = 0;
    (function next() {
      if (i >= list.length) return;
      var u = list[i++];
      fetch(u, { credentials: 'include' }).catch(function () { }).then(function () { setTimeout(next, 60); });
    })();
  }
  function warmAssets(html) {
    if (warmDone) return; warmDone = true;
    var list = [];
    try {
      var d = new DOMParser().parseFromString(html, 'text/html'), seen = {};
      d.querySelectorAll('link[rel=stylesheet][href], script[src], link[rel~=icon][href]').forEach(function (e) {
        var u = e.getAttribute('href') || e.getAttribute('src'); if (!u || /^(data|blob):/.test(u)) return;
        try { var a = new URL(u, location.origin); if (a.origin === location.origin && !seen[a.href]) { seen[a.href] = 1; list.push(a.pathname + a.search); } } catch (e2) { }
      });
      if (list.length) localStorage.setItem(WARM_KEY, JSON.stringify(list));
    } catch (e) { }
    if (list.length) warmFetch(list);
  }
  function warmStart() {
    var saved = null; try { saved = JSON.parse(localStorage.getItem(WARM_KEY) || 'null'); } catch (e) { }
    if (saved && saved.length) { warmDone = true; warmFetch(saved); }   // đã biết danh sách từ lần trước: nạp luôn, không chờ
    if (!panel) buildPanel();   // dựng sẵn khung panel (ẩn)
  }
  function openPanel(id, tr) {
    if (!panel) buildPanel();
    var url = '/Proctor/InputScore?sssID=' + encodeURIComponent(id);
    panelRow = tr || null;
    var name = '';
    if (tr && tr.children.length > 3) {
      name = (tr.children[3].innerText || '').trim() + ' · ' + (tr.children[2].innerText || '').trim().split(/\s+/)[0];
    }
    panelTitle.innerHTML = '<b>Nhập điểm</b><span></span>';
    panelTitle.querySelector('span').textContent = name;
    // Điểm chung hiện tại (ASM) + trạng thái nhập điểm 2 GT, cạnh tên SV
    var sw = tr && tr.querySelector('[id^="scoreWrap_"]'), st = tr && tr.querySelector('.e360x-ms');
    if (sw) {
      var asm = document.createElement('em'); asm.className = 'e360x-panel-asm';
      var sv = (sw.textContent || '').replace(/\s+/g, ' ').trim().replace(/:\s*/, ' ');
      asm.textContent = (/[a-z]/i.test(sv.replace(/N\/A/i, '')) ? sv : 'ASM ' + sv) +
        (st ? ' · ' + ({ both: 'đủ 2 GT', me: 'GT kia chưa nhập', other: 'GT kia đã nhập' }[st.getAttribute('data-st')] || '') : '');
      panelTitle.querySelector('span').appendChild(asm);
    }
    panelPts(tr);
    panel.querySelector('.e360x-panel-newtab').href = url;
    panel.classList.add('is-loading');
    // Khung đã dựng sẵn từ lúc tải trang: mở ngay và tải trang nhập điểm song song với hiệu ứng trượt (thư viện/CSS đã nằm sẵn trong bộ nhớ đệm)
    void panel.offsetWidth;
    panel.classList.add('is-open');
    frame.src = url;
    document.documentElement.classList.add('e360x-panel-open');
  }
  // Điểm khen/chê của SV (từ phần nhận xét nộp bài) hiện trên cửa sổ Nhập điểm để tham khảo
  function panelPts(tr) {
    var box = panel.querySelector('.e360x-panel-pts'); box.innerHTML = '';
    var w = tr && tr.querySelector('.e360x-pn');
    var it = w ? { pos: nsItems(w.querySelector('.e360x-pn-col[data-k=pos]')), neg: nsItems(w.querySelector('.e360x-pn-col[data-k=neg]')) } : { pos: [], neg: [] };
    if (!it.pos.length && !it.neg.length) { box.hidden = true; return; }
    box.hidden = false;
    [['pos', '+'], ['neg', '−']].forEach(function (x) {
      var list = it[x[0]]; if (!list.length) return;
      var sum = 0; list.forEach(function (y) { sum += y.p; });
      var g = document.createElement('div'); g.className = 'pp-g pp-' + x[0];
      var t = document.createElement('b'); t.className = 'pp-sum'; t.textContent = (x[0] === 'pos' ? 'Khen ' : 'Chê ') + x[1] + nsFmt(sum); g.appendChild(t);
      list.forEach(function (y) { var c = document.createElement('span'); c.className = 'pp-c'; c.textContent = x[1] + nsFmt(y.p) + ' ' + y.t; g.appendChild(c); });
      box.appendChild(g);
    });
  }
  function closePanel() {
    if (!panel || !panel.classList.contains('is-open')) return;
    panel.classList.remove('is-open');
    document.documentElement.classList.remove('e360x-panel-open');
    setTimeout(function () { if (!panel.classList.contains('is-open')) frame.src = 'about:blank'; }, 300);
    // Tải lại điểm của dòng vừa nhập (nút "Tải lại điểm" có sẵn của trang, chỉ đọc dữ liệu)
    if (panelRow) {
      var pid = rowScoreId(panelRow); if (pid) setTimeout(function () { myLoad(pid, true); }, 700);
      var r = panelRow.querySelector('[onclick*="RefreshScore("]');
      if (r) r.click();
    }
  }
  // ===== Màu nhấn theo Theme chọn ở bảng màu của trang (trang tự lưu lựa chọn vào localStorage "skin") =====
  var SKINS = { blue: ['#3c8dbc', '#367fa9'], black: ['#222222', '#111111'], purple: ['#605ca8', '#555299'], green: ['#00a65a', '#008d4c'],
    red: ['#dd4b39', '#d33724'], yellow: ['#f39c12', '#db8b0b'], orange: ['#f08a24', '#c95f16'], coffee: ['#7b4f35', '#5b3a29'], pink: ['#b24578', '#8e245f'] };
  function applySkin() {
    var b = document.body; if (!b) return;
    var m = (b.className.match(/\bskin-([a-z]+)/) || [])[1] || ((localStorage.getItem('skin') || '').match(/skin-([a-z]+)/) || [])[1];
    var c = m && SKINS[m];
    if (!c) { root.style.removeProperty('--x-accent'); root.style.removeProperty('--x-accent-dark'); root.removeAttribute('data-e360x-skin'); return; }
    root.style.setProperty('--x-accent', c[0]);
    root.style.setProperty('--x-accent-dark', c[1]);
    root.setAttribute('data-e360x-skin', m);
  }
  function setupSkin() {
    applySkin();
    if (document.body) new MutationObserver(applySkin).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('storage', function (e) { if (e.key === 'skin') applySkin(); });
  }

  // ===== Giao diện tiếng Việt: dịch các chữ tiếng Anh còn sót (ô chọn trạng thái, phân trang bảng) =====
  var VI = { '--All--': '-- Tất cả --', 'Absent': 'Vắng mặt', 'Present': 'Có mặt', 'Late': 'Đến muộn', 'Not CheckOut': 'Chưa nộp bài', 'CheckOut': 'Đã nộp bài',
    'Not Checkout': 'Chưa nộp bài', 'Checkout': 'Đã nộp bài', 'Previous': 'Trước', 'Next': 'Sau', 'No data available in table': 'Không có dữ liệu', 'Search:': 'Tìm:' };
  function isVi() {
    var l = document.querySelector('.e360-lang-btn.btn-warning, .e360-lang-btn.active');
    if (l) return /VI/i.test(l.textContent);
    return !/^en/i.test(document.documentElement.lang || '');
  }
  function translateVi() {
    if (!isVi()) return;
    document.querySelectorAll('select option, .dataTables_paginate a, .dataTables_paginate li > a, .dataTables_empty, .dataTables_filter label').forEach(function (el) {
      el.childNodes.forEach(function (n) {
        if (n.nodeType !== 3) return;
        var t = n.textContent.trim();
        if (VI[t]) n.textContent = n.textContent.replace(t, VI[t]);
      });
    });
    document.querySelectorAll('.dataTables_length label, .dataTables_info').forEach(function (el) {
      el.childNodes.forEach(function (n) {
        if (n.nodeType !== 3) return;
        n.textContent = n.textContent.replace(/^\s*Show\s*$/, 'Hiện ').replace(/^\s*entries\s*$/, ' dòng')
          .replace(/Showing (\d+) to (\d+) of (\d+) entries/, 'Dòng $1–$2 / $3').replace(/\(filtered from (\d+) total entries\)/, '(lọc từ $1 dòng)');
      });
    });
  }

  // ===== Trang Yêu cầu: gom các nút yêu cầu có sẵn theo nhóm (giữ nguyên nút gốc, chỉ di chuyển trong khung cũ) =====
  var REQ_GROUPS = [
    { k: 'sv', t: 'Sinh viên', ic: '👤', re: /sinh viên/i },
    { k: 'gt', t: 'Giám thị · Hội đồng thi', ic: '🧑‍🏫', re: /giám thị|hội đồng/i },
    { k: 'ph', t: 'Phòng thi', ic: '🏫', re: /phòng/i }
  ];
  function setupRequestPage() {
    var foot = document.querySelector('section.content .box-footer');
    if (!foot || foot.dataset.e360xReq) return;
    var btns = Array.prototype.filter.call(foot.querySelectorAll('a.btn, button.btn'), function (b) { return b.parentNode === foot; });
    if (btns.length < 2) return;
    foot.dataset.e360xReq = '1';
    var head = document.createElement('div'); head.className = 'e360x-req-head'; head.textContent = 'Gửi nhanh yêu cầu';
    var grid = document.createElement('div'); grid.className = 'e360x-req-grid';
    var cols = {}, other = null;
    REQ_GROUPS.forEach(function (g) {
      var c = document.createElement('div'); c.className = 'e360x-req-col e360x-req-' + g.k;
      c.innerHTML = '<div class="e360x-req-title"><span></span><b></b></div>';
      c.querySelector('span').textContent = g.ic; c.querySelector('b').textContent = g.t;
      cols[g.k] = c; grid.appendChild(c);
    });
    btns.forEach(function (b) {
      var txt = b.textContent.trim(), g = null;
      for (var i = 0; i < REQ_GROUPS.length; i++) if (REQ_GROUPS[i].re.test(txt)) { g = REQ_GROUPS[i]; break; }
      var col = g ? cols[g.k] : (other || (other = (function () {
        var c = document.createElement('div'); c.className = 'e360x-req-col'; c.innerHTML = '<div class="e360x-req-title"><span>•</span><b>Khác</b></div>'; grid.appendChild(c); return c;
      })()));
      b.title = txt;
      col.appendChild(b);
    });
    Object.keys(cols).forEach(function (k) { if (cols[k].children.length < 2) cols[k].remove(); });
    foot.appendChild(head);
    foot.appendChild(grid);
  }

  // ===== Trang Ca thi: "14/12/2026.AE21301.P1006.3" -> cột Ngày thi + cột Ca (Lớp, Phòng đã có cột riêng) =====
  function setupPlanCols() {
    var t = document.getElementById('scheduleTable'); if (!t) return;
    function head() {
      var ths = t.querySelectorAll('thead th'); if (!ths[1] || t.querySelector('th.e360x-ca')) return;
      ths[1].textContent = 'Ngày thi';
      var th = document.createElement('th'); th.className = 'e360x-ca'; th.textContent = 'Ca thi';
      ths[1].insertAdjacentElement('afterend', th);
    }
    function rows() {
      head();
      t.querySelectorAll('tbody > tr').forEach(function (tr) {
        var td = tr.children[1]; if (!td || tr.querySelector('td.e360x-ca') || tr.children.length < 3) return;
        var first = td.firstChild, s = first && first.nodeType === 3 ? first.nodeValue : '';
        var m = s.match(/^\s*(\d{1,2}\/\d{1,2}\/\d{4})\.([^.]+)\.(.+)\.(\d+)\s*\(?\s*$/);
        if (!m) return;
        first.nodeValue = m[1];
        // bỏ dấu ngoặc bao quanh nhãn "Closed"
        [].slice.call(td.childNodes, 1).forEach(function (n) { if (n.nodeType === 3) n.nodeValue = n.nodeValue.replace(/[()]/g, ' '); });
        td.title = s.trim();
        t.classList.add('e360x-pc'); var c = document.createElement('td'); c.className = 'e360x-ca'; c.textContent = m[4];
        td.insertAdjacentElement('afterend', c);
        tr.setAttribute('data-e360x-k', [m[1], m[2], m[3], m[4]].join('\u0001'));
      });
      gtCells(); actMerge(); splitClosed();
    }
    // Ca đã đóng (Closed) tách xuống khối riêng bên dưới, có tiêu đề
    function splitClosed() {
      var tb = t.tBodies[0]; if (!tb) return;
      var trs = [].slice.call(tb.querySelectorAll(':scope > tr[data-e360x-k]'));
      var open = [], closed = [];
      trs.forEach(function (tr) { var c = /Closed|Đã đóng/i.test(tr.children[1] ? tr.children[1].textContent : ''); tr.classList.toggle('e360x-closed', c); (c ? closed : open).push(tr); });
      // Xếp theo ngày rồi theo ca (ổn định)
      function sk(tr) { var k = tr.getAttribute('data-e360x-k').split('\u0001'), d = k[0].split('/'); return (d[2] || '') + (('0' + d[1]).slice(-2)) + (('0' + d[0]).slice(-2)) + ('00' + (parseInt(k[3], 10) || 0)).slice(-3); }
      function bySk(a, b) { var x = sk(a), y = sk(b); return x < y ? -1 : x > y ? 1 : trs.indexOf(a) - trs.indexOf(b); }
      open.sort(bySk); closed.sort(bySk);
      var sep = tb.querySelector('tr.e360x-closed-sep');
      if (!closed.length) { if (sep) sep.remove(); sep = null; }
      if (closed.length) {
        if (!sep) { sep = document.createElement('tr'); sep.className = 'e360x-closed-sep'; sep.innerHTML = '<td><div></div></td>'; }
        sep.firstChild.colSpan = (trs[0] || {}).children ? trs[0].children.length : 20;
        sep.firstChild.firstChild.textContent = 'Ca thi đã đóng · ' + closed.length + ' ca';
      }
      var want = open.concat(sep ? [sep] : [], closed), cur = [].slice.call(tb.children);
      if (want.length === cur.length && want.every(function (x, i) { return x === cur[i]; })) return;
      want.forEach(function (x) { tb.appendChild(x); });
    }
    // Nút "Vào ca thi"/"Nhận ca" chuyển vào chung cột Ghi chú (cột nút cuối ẩn đi)
    function actMerge() {
      var hr = t.querySelector('thead tr'); if (hr && hr.lastElementChild) hr.lastElementChild.classList.add('e360x-act-h');
      t.querySelectorAll('tbody > tr[data-e360x-k]').forEach(function (tr) {
        var last = tr.lastElementChild, note = last && last.previousElementSibling;
        if (!note || last === note || !last.children.length) return;
        last.classList.add('e360x-act-h');
        var box = note.querySelector('.e360x-act');
        if (!box) { box = document.createElement('div'); box.className = 'e360x-act'; note.appendChild(box); note.classList.add('e360x-note'); }
        while (last.firstChild) box.appendChild(last.firstChild);
      });
    }
    // 2 cột GT1, GT2 (từ GV) chèn sau cột Phòng
    function gtCells() {
      var hr = t.querySelector('thead tr');
      if (hr && !hr.querySelector('.e360x-gt1') && hr.children[9]) {
        var h1 = document.createElement('th'); h1.className = 'e360x-gt1'; h1.textContent = 'GT1';
        var h2 = document.createElement('th'); h2.className = 'e360x-gt2'; h2.textContent = 'GT2';
        hr.children[9].insertAdjacentElement('afterend', h1); h1.insertAdjacentElement('afterend', h2);
      }
      t.querySelectorAll('tbody > tr[data-e360x-k]').forEach(function (tr) {
        var k = tr.getAttribute('data-e360x-k').split('\u0001');
        var c1 = tr.querySelector('td.e360x-gt1'), c2 = tr.querySelector('td.e360x-gt2');
        if (!c1) {
          if (!tr.children[9]) return;
          c1 = document.createElement('td'); c1.className = 'e360x-gt1'; c2 = document.createElement('td'); c2.className = 'e360x-gt2';
          tr.children[9].insertAdjacentElement('afterend', c1); c1.insertAdjacentElement('afterend', c2);
        }
        var room = tr.children[9].textContent.trim() || k[2], cls = (tr.children[4] && tr.children[4].textContent.trim()) || k[1];
        var p = gtFind(k[0], cls, room, k[3]) || [];
        gtCell(c1, p[0]); gtCell(c2, p[1]);
      });
    }
    gtHooks.push(gtCells);
    rows();
    var tb = t.querySelector('tbody');
    new MutationObserver(function () { clearTimeout(rows.t); rows.t = setTimeout(rows, 30); }).observe(t, { childList: true, subtree: true });
  }

  // ===== Trang Lịch coi thi: tách "15/12/2026.AE21303.P1006.1" -> ngày / lớp / phòng / ca, nhóm theo ngày =====
  var WD = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  function setupSchedulePage() {
    var src = document.getElementById('scheduleTable');
    if (!src || document.getElementById('e360x-sched')) return;
    root.classList.add('e360x-sched-page');
    var KEY_T = 'e360x-sched-time';
    var bar = document.createElement('div'); bar.className = 'e360x-sched-bar';
    bar.innerHTML = '<label class="e360x-switch"><input type="checkbox"><span></span> Hiện giờ bắt đầu / kết thúc</label><span class="e360x-sched-sum"></span>';
    var chk = bar.querySelector('input');
    chk.checked = localStorage.getItem(KEY_T) === '1';
    var tbl = document.createElement('table'); tbl.id = 'e360x-sched'; tbl.className = 'e360x-sched';
    function setTime() { tbl.classList.toggle('show-time', chk.checked); localStorage.setItem(KEY_T, chk.checked ? '1' : '0'); }
    chk.addEventListener('change', setTime);
    src.parentNode.insertBefore(bar, src);
    src.parentNode.insertBefore(tbl, src);
    var today = new Date(); today.setHours(0, 0, 0, 0);
    function cellText(td) { return td ? (td.childNodes[0] && td.childNodes[0].nodeType === 3 ? td.childNodes[0].textContent : td.textContent).trim() : ''; }
    function render() {
      var rows = src.querySelectorAll('tbody > tr'), groups = [], map = {};
      Array.prototype.forEach.call(rows, function (tr) {
        var c = tr.children; if (c.length < 6) return;
        var plan = cellText(c[1]);
        var m = plan.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\.(.+)\.([^.]+)\.(\d+)$/);
        var lbl = c[1].querySelector('.lbl-warning, .label');
        var r = {
          date: m ? m[1] + '/' + m[2] + '/' + m[3] : plan, d: m ? new Date(+m[3], +m[2] - 1, +m[1]) : null,
          cls: m ? m[4] : '', room: (c[5].textContent.trim() || (m ? m[5] : '')), ca: m ? m[6] : '',
          mon: c[2].textContent.trim(), bd: c[3].textContent.trim(), kt: c[4].textContent.trim(),
          note: c[6] ? c[6].textContent.trim() : '', st: lbl ? lbl.textContent.trim() : '', plan: plan
        };
        if (!map[r.date]) { map[r.date] = { date: r.date, d: r.d, items: [] }; groups.push(map[r.date]); }
        map[r.date].items.push(r);
      });
      var h = '<thead><tr><th class="c-ca">Ca</th><th>Lớp</th><th>Môn thi</th><th>Phòng</th><th class="c-gt">GT1</th><th class="c-gt">GT2</th><th class="c-t">Bắt đầu</th><th class="c-t">Kết thúc</th><th>Ghi chú</th></tr></thead>';
      groups.sort(function (a, b) { return (a.d ? +a.d : 0) - (b.d ? +b.d : 0); });   // ngày tăng dần
      groups.forEach(function (g, gi) {
        var diff = g.d ? Math.round((g.d - today) / 864e5) : null;
        var tag = diff === 0 ? '<i class="tg tg-today">Hôm nay</i>' : diff === 1 ? '<i class="tg tg-next">Ngày mai</i>' : diff !== null && diff < 0 ? '<i class="tg tg-past">Đã qua</i>' : '';
        h += '<tbody class="g ' + (gi % 2 ? 'g-odd' : 'g-even') + (diff === 0 ? ' g-today' : '') + (diff !== null && diff < 0 ? ' g-past' : '') + '">';
        h += '<tr class="g-head"><td colspan="9"><b>' + esc(g.d ? WD[g.d.getDay()] : '') + '</b> <span class="g-date">' + esc(g.date) + '</span>' + tag + '<span class="g-count">' + g.items.length + ' ca</span></td></tr>';
        g.items.sort(function (a, b) { return (+a.ca || 0) - (+b.ca || 0); }).forEach(function (r) {
          h += '<tr title="' + esc(r.plan) + '"><td class="c-ca"><span class="ca">Ca ' + esc(r.ca) + '</span></td><td class="c-cls">' + esc(r.cls) + '</td><td>' + esc(r.mon) + '</td><td class="c-room">' + esc(r.room) +
            '</td>' + gtTds(gtFind(r.date, r.cls, r.room, r.ca)) + '<td class="c-t">' + esc(r.bd) + '</td><td class="c-t">' + esc(r.kt) + '</td><td class="c-note">' + esc(r.note) + (r.st ? ' <span class="st">' + esc(r.st) + '</span>' : '') + '</td></tr>';
        });
        h += '</tbody>';
      });
      if (!groups.length) h += '<tbody><tr><td colspan="9" class="empty">Không có lịch coi thi.</td></tr></tbody>';
      if (tbl.e360xH !== h) { tbl.e360xH = h; tbl.innerHTML = h; }   // giống lần trước: không dựng lại
      var n = 0; groups.forEach(function (g) { n += g.items.length; });
      bar.querySelector('.e360x-sched-sum').textContent = groups.length ? n + ' ca · ' + groups.length + ' ngày' : '';
      setTime();
    }
    function gtTds(p) { p = p || []; return [0, 1].map(function (i) { var v = p[i] || ''; return '<td class="c-gt' + (v && GT && v === GT.me ? ' is-me' : '') + '">' + esc(v) + '</td>'; }).join(''); }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
    var t = 0;
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(render, 60); }).observe(src, { childList: true, subtree: true, characterData: true });
    render(); gtHooks.push(render);
  }

  // ===== Giám thị coi cùng: lấy từ bảng "Lịch thi 7 ngày tới" trên gv.poly.edu.vn/admin (dùng phiên đăng nhập sẵn có của người dùng) =====
  var GT_KEY = 'e360x-gt', GT = null, GT_ST = '', gtHooks = [];
  function gtKey(d, cls, room, ca) {
    var m = String(d).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) d = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    return [d, cls, room, ca].map(function (s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); }).join('|');
  }
  function gtFind(d, cls, room, ca) { var v = GT && GT.map ? GT.map[gtKey(d, cls, room, ca)] : null; return Array.isArray(v) ? v : null; }
  // Ô GT1/GT2: ID của mình tô đậm màu xanh
  function gtCell(td, id) { td.textContent = id || ''; td.classList.toggle('is-me', !!id && !!GT && id === GT.me); }
  function gtParse(doc) {
    var t = [].filter.call(doc.querySelectorAll('table'), function (x) { return x.tHead && /Giám thị 2/.test(x.tHead.textContent); })[0];
    if (!t || !t.tBodies[0]) return null;
    var map = {}, me = '';
    [].forEach.call(t.tBodies[0].rows, function (tr) {
      var c = tr.cells; if (c.length < 9) return;
      var a = c[7].textContent.trim(), b = c[8].textContent.trim();
      var mine = c[7].querySelector('.text-info') ? 1 : c[8].querySelector('.text-info') ? 2 : 0;
      if (mine === 1) me = a; else if (mine === 2) me = b;
      map[gtKey(c[1].textContent.trim(), c[2].textContent, c[4].textContent, c[6].textContent)] = [a, b];
    });
    return { ts: Date.now(), me: me, map: map, v: 2 };
  }
  function gtRun() { gtHooks.forEach(function (f) { try { f(); } catch (e) { } }); }
  function gtSave(n) {
    var old = (GT && GT.map) || {}, lim = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
    Object.keys(old).forEach(function (k) { if (!(k in n.map) && k.slice(0, 10) >= lim && Array.isArray(old[k])) n.map[k] = old[k]; });
    GT = n; var o = {}; o[GT_KEY] = n; try { chrome.storage.local.set(o); } catch (e) { }
  }
  function setupGt() {
    if (window.top !== window || !window.chrome || !chrome.storage) return;
    chrome.storage.local.get(GT_KEY, function (r) {
      GT = (r && r[GT_KEY]) || null; gtRun();
      // Chỉ vào GV lấy lịch khi mở trang "Xem lịch coi thi" (hoặc chưa có dữ liệu nào); trang khác dùng dữ liệu đã lưu
      var onSched = /\/Proctor\/Schedule/i.test(location.pathname);
      if (!onSched && GT && GT.v === 2) return;
      GT_ST = 'loading';
      sendBg({ type: 'e360x-gt' }).then(function (res) {
        var n = res && res.html ? gtParse(new DOMParser().parseFromString(res.html, 'text/html')) : null;
        if (n) { gtSave(n); GT_ST = ''; }
        else if (res && res.opened) setTimeout(function () { if (GT_ST === 'loading') { GT_ST = 'login'; gtRun(); } }, 42000);   // tab nền GV đang đọc
        else GT_ST = GT ? '' : 'login';   // vừa thử gần đây (bỏ qua) mà đã có dữ liệu cũ thì dùng dữ liệu cũ
        gtRun();
      });
    });
    chrome.storage.onChanged.addListener(function (ch) { if (ch[GT_KEY] && ch[GT_KEY].newValue) { GT = ch[GT_KEY].newValue; GT_ST = ''; gtRun(); } });
  }

  // ===== Cập nhật: kiểm tra bản mới trên GitHub, hướng dẫn chép đè, nút tải lại tiện ích =====
  function sendBg(msg) {
    return new Promise(function (res) {
      try { chrome.runtime.sendMessage(msg, function (r) { void chrome.runtime.lastError; res(r || { error: 'Không liên lạc được với tiện ích' }); }); }
      catch (e) { res({ error: 'Tiện ích vừa được tải lại, hãy F5 trang' }); }
    });
  }
  function escH(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function setupUpdater() {
    if (!window.chrome || !chrome.runtime || !chrome.runtime.sendMessage) return;
    var pill = document.createElement('button');
    pill.type = 'button'; pill.id = 'e360x-upd';
    pill.title = 'Kiểm tra cập nhật tiện ích';
    pill.textContent = '⟳';
    document.body.appendChild(pill);
    var info = null;
    function show(r) {
      info = r;
      pill.classList.toggle('has-new', !!(r && r.hasUpdate));
      pill.textContent = r && r.hasUpdate ? '⬆ Có bản ' + r.latest : '⟳';
    }
    pill.addEventListener('click', function () {
      pill.textContent = '…';
      sendBg({ type: 'e360x-check', force: true }).then(function (r) { show(r); openDialog(r); });
    });
    sendBg({ type: 'e360x-check' }).then(show);

    function openDialog(r) {
      var old = document.getElementById('e360x-upd-dlg'); if (old) old.remove();
      var d = document.createElement('div'); d.id = 'e360x-upd-dlg';
      var body;
      if (r.error) body = '<h3>Không kiểm tra được</h3><p class="mut"></p><p>Bản đang dùng: <b>' + escH(r.current) + '</b></p>';
      else if (!r.hasUpdate) body = '<h3>Đang dùng bản mới nhất</h3><p>Phiên bản <b>' + escH(r.current) + '</b>.</p>';
      else body = '<h3>Có bản mới ' + escH(r.latest) + '</h3><p class="mut">Bạn đang dùng bản ' + escH(r.current) + '.</p>' +
        '<pre class="notes"></pre><p class="st mut"></p>' + 
        '<details><summary>Cập nhật thủ công</summary><ol><li>Tải và chạy bộ cài <b>CaiDat.bat</b> ở trang giới thiệu (tự tải và chép đè bản mới; lần đầu chạy cũng bật nút “Cập nhật ngay” cho máy này).<br><span class="mut">Hoặc bấm “Tải bản mới”, giải nén rồi chép đè vào thư mục đó.</span></li>' +
        '<li>Quay lại đây, bấm <b>Tải lại tiện ích</b>.</li></ol><div class="acts"><a class="b2 dl" target="_blank" rel="noopener">Tải bản mới</a><button type="button" class="b2 rl">Tải lại tiện ích</button></div></details>';
      if (!r.hasUpdate) body += '<p class="st mut"></p>';
      d.innerHTML = '<div class="box">' + body + '<div class="acts">' + '<button type="button" class="b2 of">Mở thư mục tiện ích</button>' +
        (r.hasUpdate ? '<button type="button" class="b1 up">Cập nhật ngay</button>' : '<a class="b2 pg" target="_blank" rel="noopener">Trang phát hành</a>') +
        '<button type="button" class="b2 cl">Đóng</button></div></div>';
      if (r.error) d.querySelector('.mut').textContent = r.error;
      var n = d.querySelector('.notes'); if (n) { if (r.notes) n.textContent = r.notes; else n.remove(); }
      var dl = d.querySelector('a.dl'); if (dl) dl.href = r.zip;
      var pg = d.querySelector('a.pg'); if (pg) pg.href = r.page;
      d.querySelector('.cl').addEventListener('click', function () { d.remove(); });
      d.addEventListener('click', function (e) { if (e.target === d) d.remove(); });
      function reloadExt() {
        sendBg({ type: 'e360x-reload' }).then(function () { setTimeout(function () { location.reload(); }, 1200); });
      }
      var rl = d.querySelector('.rl');
      if (rl) rl.addEventListener('click', function () { rl.textContent = 'Đang tải lại…'; reloadExt(); });
      var up = d.querySelector('.up'), st = d.querySelector('.st');
      // Mở thư mục cài tiện ích trong File Explorer (qua cầu nối; máy chưa bật thì hướng dẫn bật)
      var of = d.querySelector('.of');
      if (of) of.addEventListener('click', function () {
        of.disabled = true;
        sendBg({ type: 'e360x-open' }).then(function (res) {
          of.disabled = false;
          if (res && res.ok) { of.textContent = 'Đã mở thư mục'; return; }
          if (res && res.needSetup) { showSetup(); return; }
          st.textContent = 'Không mở được thư mục: ' + ((res && res.error) || 'lỗi không rõ');
        });
      });
      // Máy chưa có cầu nối: một nút tải + mở file bật cập nhật, người dùng chỉ việc bấm chạy
      function showSetup() {
        if (up) up.style.display = 'none';
        if (d.querySelector('.su')) return;
        st.innerHTML = '<b>Cần cài chương trình hỗ trợ trên máy (chỉ 1 lần, các bản sau không phải làm lại).</b><br>Trình duyệt không cho trang web tự mở thư mục hay ghi file, nên cần chương trình nhỏ này. Bấm nút dưới: Chrome tải và mở file <b>CaiDat-TroLyGVPoly.bat</b>. ' +
          'Chrome hỏi thì chọn <b>Giữ lại</b>; Windows cảnh báo thì chọn <b>More info → Run anyway</b>. Chạy xong bấm lại nút bạn vừa bấm.';
        var acts = d.querySelector('.box > .acts');
        var sb = document.createElement('button'); sb.type = 'button'; sb.className = 'b1 su'; sb.textContent = 'Bật cập nhật một chạm';
        var rb = document.createElement('button'); rb.type = 'button'; rb.className = 'b2'; rb.textContent = 'Tải lại tiện ích';
        rb.addEventListener('click', function () { rb.textContent = 'Đang tải lại…'; reloadExt(); });
        acts.insertBefore(rb, acts.firstChild); acts.insertBefore(sb, acts.firstChild);
        sb.addEventListener('click', function () {
          sb.disabled = true; sb.textContent = 'Đang tải file…';
          sendBg({ type: 'e360x-setup' }).then(function (r2) {
            sb.disabled = false; sb.textContent = 'Bật cập nhật một chạm';
            if (r2 && r2.ok) {
              sb.textContent = r2.opened ? 'Đã mở file, bấm chạy' : 'Đã mở thư mục, nhấp đúp file';
              rb.className = 'b1';
            } else st.insertAdjacentHTML('beforeend', '<br><span style="color:#b00">' + escH((r2 && r2.error) || 'Không tải được file') + '</span>');
          });
        });
      }
      if (up) up.addEventListener('click', function () {
        up.disabled = true; up.textContent = 'Đang tải bản mới…'; st.textContent = '';
        sendBg({ type: 'e360x-update', version: r.latest }).then(function (res) {
          if (res && res.ok) {
            up.textContent = 'Đã cập nhật lên ' + (res.version || r.latest) + ', đang tải lại…';
            reloadExt();
            return;
          }
          up.disabled = false; up.textContent = 'Cập nhật ngay';
          if (res && res.needSetup) { showSetup(); return; }
          st.textContent = 'Không cập nhật được: ' + ((res && res.error) || 'lỗi không rõ');
          var det = d.querySelector('details'); if (det) det.open = true;
        });
      });
      document.body.appendChild(d);
    }
  }

  // Gộp 2 nút VI / EN thành 1 nút: hiện ngôn ngữ đang dùng, bấm để chuyển sang ngôn ngữ còn lại
  function setupLangToggle() {
    var vi = document.querySelector('.e360-lang-btn[data-lang="vi"]'), en = document.querySelector('.e360-lang-btn[data-lang="en"]');
    if (!vi || !en || document.getElementById('e360x-lang')) return;
    var curVi = !en.classList.contains('btn-warning');
    var target = curVi ? en : vi;
    var b = document.createElement('a');
    b.id = 'e360x-lang'; b.href = target.getAttribute('href');
    b.className = 'btn btn-xs e360x-lang';
    b.title = curVi ? 'Đang dùng Tiếng Việt – bấm để chuyển sang English' : 'Using English – click for Tiếng Việt';
    b.innerHTML = '<span class="cur"></span><span class="sw">⇄</span>';
    b.querySelector('.cur').textContent = curVi ? 'VI' : 'EN';
    b.addEventListener('click', function () { b.querySelector('.cur').textContent = curVi ? 'EN' : 'VI'; b.classList.add('go'); });
    vi.parentNode.insertBefore(b, vi);
  }

  // Ô tick ẩn/hiện cột, đặt cạnh dòng "Bạn đang ở mục: ..." (nhớ lựa chọn). Cột bị ẩn mất hẳn để nhường chỗ.
  function setupColToggles() {
    var t = document.getElementById('checkInTable'); if (!t) return;
    var host = document.querySelector('#checkInTable_wrapper .datatable-menu-title, .dataTables_wrapper .datatable-menu-title');
    if (!host || host.querySelector('.e360x-colbar')) return;
    var ths = t.querySelectorAll('thead th');
    var bar = document.createElement('span'); bar.className = 'e360x-colbar';
    
    // Cột Môn thi luôn ẩn: tên môn hiện ở thẻ ca thi bên trái
    t.classList.add('e360x-hc5'); cwSubject();
    [5, 6, 8].forEach(function (i) {
      var th = ths[i]; if (!th) return;
      var key = 'e360x-hidecol-' + i, hidden = localStorage.getItem(key) === '1';
      var lab = document.createElement('label'); lab.className = 'e360x-colck';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !hidden;
      lab.appendChild(cb); lab.appendChild(document.createTextNode(th.textContent.trim()));
      cb.addEventListener('change', function () {
        try { localStorage.setItem(key, cb.checked ? '0' : '1'); } catch (x) {}
        t.classList.toggle('e360x-hc' + (i + 1), !cb.checked);
      });
      bar.appendChild(lab);
      t.classList.toggle('e360x-hc' + (i + 1), hidden);
    });
    // Dấu tick ẩn/hiện các gợi ý khen/chê (chip "+ Báo cáo"...) ở cột nhận xét
    var sk = 'e360x-hide-sug', lab2 = document.createElement('label'); lab2.className = 'e360x-colck';
    var cb2 = document.createElement('input'); cb2.type = 'checkbox'; cb2.checked = localStorage.getItem(sk) !== '1';
    lab2.appendChild(cb2); lab2.appendChild(document.createTextNode('Gợi ý khen/chê'));
    cb2.addEventListener('change', function () {
      try { localStorage.setItem(sk, cb2.checked ? '0' : '1'); } catch (x) {}
      root.classList.toggle('e360x-nosug', !cb2.checked);
    });
    root.classList.toggle('e360x-nosug', !cb2.checked);
    bar.appendChild(lab2);
    host.appendChild(bar);
    if (document.getElementById('number-pc-container') && !document.getElementById('e360x-dock-legend')) {
      var lg = document.createElement('span'); lg.id = 'e360x-dock-legend';
      lg.innerHTML = '<b>Số máy:</b><span><i style="background:#1d9d4a"></i>Có mặt</span><span><i style="background:#ff9f0a"></i>Muộn</span>' +
        '<span><i style="background:#d70015"></i>Vắng</span><span><i style="background:#c7c7cc"></i>Chưa điểm danh</span>' +
        '<span><i style="background:#c7c7cc;box-shadow:inset 0 0 0 3px #ffd60a"></i>Có điểm</span><span><i style="background:#c7c7cc;box-shadow:inset 0 0 0 2px #ffd60a,0 0 0 2px #7d3cf0"></i>Đã ký</span>';
      host.appendChild(lg);
    }
  }

  // ===== Nhóm SV: ô "Nhóm" dưới mã SV; nhập xong nhấn Enter, sau 1 giây SV cùng nhóm được xếp lại cạnh nhau =====
  // Lưu trong máy (theo mã SV, giữ 7 ngày), không gửi lên hệ thống.
  var GRP_KEY = 'e360x-groups', grpTimer = 0;
  function grpCode(tr) { var m = ((tr.children[2] && tr.children[2].textContent) || '').match(/[A-Za-z]{2}\d{3,}/); return m ? m[0].toUpperCase() : ''; }
  // Nhóm riêng theo lớp + môn: không mang nhóm của lớp/môn này sang lớp/môn khác
  function grpScope() {
    if (grpScope.v) return grpScope.v;
    var info = document.querySelector('.checkin-window-info');
    var m = info ? (info.textContent.split('|')[0] || '').replace(/\s+/g, '').split('.') : [];
    var cls = m.length >= 4 ? m[1] : (m[0] || location.search);
    var td = document.querySelector('#checkInTable > tbody > tr > td:nth-child(5)');
    var mon = td ? (td.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (!cls || !mon) return cls + '|?';   // chưa đủ thông tin: chưa ghi nhớ
    return (grpScope.v = (cls + '|' + mon).toUpperCase());
  }
  function grpAll() {
    var m = {}; try { m = JSON.parse(localStorage.getItem(GRP_KEY) || '{}'); } catch (e) {}
    var now = Date.now(), out = {};
    Object.keys(m).forEach(function (k) { if (k.indexOf('#') > 0 && m[k] && m[k].g && now - (m[k].t || 0) < 7 * 864e5) out[k] = m[k]; });
    return out;
  }
  function grpLoad() {
    var all = grpAll(), pre = grpScope() + '#', out = {};
    Object.keys(all).forEach(function (k) { if (k.indexOf(pre) === 0) out[k.slice(pre.length)] = all[k]; });
    return out;
  }
  function grpSet(code, g) {
    var m = grpAll(), k = grpScope() + '#' + code;
    if (g) m[k] = { g: g, t: Date.now() }; else delete m[k];
    try { localStorage.setItem(GRP_KEY, JSON.stringify(m)); } catch (e) {}
  }
  // Danh sách gợi ý tên nhóm: các nhóm đang có trên trang + đã nhập gần đây
  function grpList() {
    var dl = document.getElementById('e360x-grp-list');
    if (!dl) { dl = document.createElement('datalist'); dl.id = 'e360x-grp-list'; document.body.appendChild(dl); }
    var seen = {}, out = [];
    function add(g) { g = (g || '').trim(); var k = g.toLowerCase(); if (g && !seen[k]) { seen[k] = 1; out.push(g); } }
    document.querySelectorAll('#checkInTable > tbody > tr[data-e360x-grp]').forEach(function (tr) { add(tr.dataset.e360xGrp); });
    var m = grpLoad(); Object.keys(m).sort(function (a, b) { return m[b].t - m[a].t; }).forEach(function (c) { add(m[c].g); });
    for (var n = 1; n <= 10; n++) add('Nhóm ' + n);   // gợi ý sẵn Nhóm 1 … Nhóm 10
    out.sort(function (a, b) { return a.localeCompare(b, 'vi', { numeric: true }); });
    var key = out.join('\n'); if (dl.dataset.k === key) return; dl.dataset.k = key;
    dl.innerHTML = ''; out.forEach(function (g) { var o = document.createElement('option'); o.value = g; dl.appendChild(o); });
  }
  function grpPaint(tr, g) {
    tr.dataset.e360xGrp = g || '';
    clearTimeout(grpPaint.t); grpPaint.t = setTimeout(grpList, 50); nsSoon();
    if (g) {
      var h = 0; for (var i = 0; i < g.length; i++) h = (h * 31 + g.charCodeAt(i)) % 360;
      tr.style.setProperty('--grp-c', 'hsl(' + ((h * 47) % 360) + ' 65% 45%)');
    } else tr.style.removeProperty('--grp-c');
  }
  function grpAddInput(td, tr) {
    var code = grpCode(tr); if (!code) return;
    var it = grpLoad()[code], g = it ? it.g : '';
    var inp = document.createElement('input');
    inp.type = 'text'; inp.className = 'e360x-grp'; inp.placeholder = '+ Nhóm'; inp.maxLength = 12;
    inp.title = 'Nhập nhóm rồi nhấn Enter: SV cùng nhóm sẽ được xếp cạnh nhau';
    inp.value = g;
    inp.setAttribute('list', 'e360x-grp-list'); inp.autocomplete = 'off';
    td.appendChild(inp);
    grpPaint(tr, g);
    grpSchedule();
  }
  // Nhóm đọc từ ô nhận xét đã lưu trên hệ thống (GT kia đặt) -> áp vào ô Nhóm của dòng
  function grpDbg(o) {
    try { var L = JSON.parse(localStorage.getItem('e360x-dbg') || '[]'); o.at = new Date().toISOString().slice(11, 23); L.push(o); localStorage.setItem('e360x-dbg', JSON.stringify(L.slice(-40))); } catch (x) { }
  }
  // Nhóm vừa đặt ở máy này: 25 giây tới không để ghi chú cũ từ hệ thống (chưa kịp lưu xong) ghi đè lại
  function grpPend(tr, g) { tr.e360xPend = { g: g || '', t: Date.now() }; }
  function grpFromNote(tr, g) {
    var code = grpCode(tr); if (!code) return;
    var P = tr.e360xPend;
    if (P && Date.now() - P.t < 25000) {
      if (P.g === (g || '')) tr.e360xPend = null;
      else { grpDbg({ ev: 'note-ignored', code: code, note: g, mine: P.g }); return; }
    }
    var inp = tr.querySelector('input.e360x-grp');
    if (inp && document.activeElement === inp) return;
    if ((tr.dataset.e360xGrp || '') === g && (!inp || inp.value === g)) return;
    grpSet(code, g);
    if (inp) { inp.value = g; grpPaint(tr, g); grpSchedule(true); }
  }
  // Gán nhóm cho 1 dòng SV từ chỗ khác (hộp Quay chọn SV): như nhập ở ô Nhóm, tự lưu để đồng bộ
  function grpAssign(tr, g) {
    var lk = grpLock(tr); if (lk !== null && lk !== g) return false;
    var old = (tr.dataset.e360xGrp || '').trim();
    var inp = tr.querySelector('input.e360x-grp'); if (inp) inp.value = g;
    grpPend(tr, g); grpUserT = Date.now();
    grpSet(grpCode(tr), g); grpPaint(tr, g); grpToNote(tr, true); grpSchedule(true);
    if (old && old !== g) grpPrune(old);
    return true;
  }
  // Nhóm chỉ còn 1 người -> bỏ nhóm của người đó (lưu để đồng bộ)
  function grpPrune(g) {
    var m = [].filter.call(document.querySelectorAll('#checkInTable > tbody > tr[data-e360x-grp]'), function (tr) { return (tr.dataset.e360xGrp || '').trim() === g; });
    if (m.length === 1) grpAssign(m[0], '');
  }
  function grpPruneAll() {
    var cnt = {};
    document.querySelectorAll('#checkInTable > tbody > tr[data-e360x-grp]').forEach(function (tr) { var g = (tr.dataset.e360xGrp || '').trim(); if (g) cnt[g] = (cnt[g] || 0) + 1; });
    Object.keys(cnt).forEach(function (g) { if (cnt[g] === 1) grpPrune(g); });
  }
  // Tên nhóm mới: "Nhóm N" với N nhỏ nhất chưa dùng trong lớp
  function grpNextName() {
    var used = {};
    document.querySelectorAll('#checkInTable > tbody > tr').forEach(function (tr) { var i = tr.querySelector('input.e360x-grp'); [(tr.dataset.e360xGrp || ''), i ? i.value : ''].forEach(function (v) { var m = String(v).trim().match(/^Nh[oó]m\s*(\d+)$/i); if (m) used[+m[1]] = 1; }); });
    var st = grpLoad(); Object.keys(st).forEach(function (c) { var m = String(st[c].g || '').trim().match(/^Nh[oó]m\s*(\d+)$/i); if (m) used[+m[1]] = 1; });
    for (var n = 1; ; n++) if (!used[n]) return 'Nhóm ' + n;
  }
  // Lần đầu dựng trang (mỗi lần tải lại) trên máy GT1: nhóm của GT1 khác hệ thống -> lấy nhóm GT1 làm chung, lưu lên để GT2 đồng bộ theo.
  // Chỉ đẩy khi GT1 có nhóm cho SV đó (GT1 chưa chia thì lấy theo hệ thống). Sau lần đầu: ai lưu sau thì theo người đó.
  var grpInit = {}, grpPushN = 0;
  function grpGt1Push(tr, sv) {
    var code = grpCode(tr); if (!code || grpInit[code]) return false;
    grpInit[code] = 1;
    if (grpRole() !== 1) return false;
    var it = grpLoad()[code], mine = it ? it.g : '';
    if (!mine || mine === sv) return false;
    setTimeout(function () {
      var inp = tr.querySelector('input.e360x-grp'); if (inp) inp.value = mine;
      grpPaint(tr, mine); grpToNote(tr, true); grpSchedule(true);
    }, 300 + 250 * grpPushN++);   // lưu lần lượt
    return true;
  }
  // Mình là GT2 và GT1 đã chia nhóm SV này (lưu trên hệ thống) -> trả về nhóm của GT1, ngược lại null
  function grpLock(tr) {
    return null;   // không khoá: 2 giám thị đều sửa được
  }
  // Đổi nhóm -> ghi lại dòng "Nhóm: ..." vào ô nhận xét; save=true thì bấm Lưu của dòng đó
  var grpSaveQ = [], grpSaveBusy = false;
  function grpSaveEnq(fn) { grpSaveQ.push(fn); if (!grpSaveBusy) grpSaveRun(); }
  function grpSaveRun() {
    var fn = grpSaveQ.shift(); if (!fn) { grpSaveBusy = false; return; }
    grpSaveBusy = true; try { fn(); } catch (e) { }
    setTimeout(grpSaveRun, 1200);
  }
  function grpToNote(tr, save) {
    var w = tr.querySelector('.e360x-pn'); if (!w) return;
    var orig = w.previousElementSibling, before = orig && orig.value;
    if (orig && !(tr.dataset.e360xGrp || '').trim()) orig.dataset.e360xGclr = '1';
    nsCompose(w);
    if (save && orig && orig.value !== before) {
      // Trang chỉ xử lý được 1 lệnh lưu một lúc (2 lệnh sát nhau thì lệnh trước bị bỏ) -> xếp hàng, mỗi lệnh cách nhau ~1,2 giây
      var code = grpCode(tr);
      grpSaveEnq(function () {
        // lúc lưu thật: dùng dòng đang có trên trang và ghi lại dòng "Nhóm:" vào ô nhận xét ngay trước khi bấm Lưu
        // (trang có thể vừa tải lại ô nhận xét từ hệ thống trong lúc chờ -> mất dòng nhóm)
        var t = tr.isConnected ? tr : [].filter.call(document.querySelectorAll('#checkInTable > tbody > tr'), function (r) { return grpCode(r) === code; })[0];
        if (!t) return;
        var w2 = t.querySelector('.e360x-pn'); if (w2) nsCompose(w2);
        var sv = t.querySelector('i.fa[onclick*="SaveCheckOut"]'); if (sv) sv.click();
      });
    }
  }
  var grpLoadT = 0, grpUserT = 0;
  ['pointerdown', 'keydown', 'drop', 'dragend'].forEach(function (ev) { document.addEventListener(ev, function () { grpUserT = Date.now(); }, true); });
  // Dữ liệu đổi -> trang trí lại ngay trong cùng khung hình (trước khi màn hình vẽ): không thấy trạng thái nửa vời, không chớp
  var soonQ = { ns: false, grp: false, anim: false }, soonRaf = 0, soonIn = false;
  function soonRun() {
    if (soonRaf) { cancelAnimationFrame(soonRaf); soonRaf = 0; }
    if (soonIn) return; soonIn = true;
    try {
      for (var k = 0; k < 3 && (soonQ.ns || soonQ.grp); k++) {   // nsRefresh có thể đổi nhóm -> chạy lại grpApply trong cùng khung
        if (soonQ.ns) { soonQ.ns = false; clearTimeout(nsTimer); try { nsRefresh(); } catch (e) { } }
        if (soonQ.grp) { var an = soonQ.anim; soonQ.grp = soonQ.anim = false; clearTimeout(grpTimer); try { grpApply(an); } catch (e) { } }
      }
    } finally { soonIn = false; }
    bootDone(); colCheck();
  }
  function soonKick() { if (!soonIn && !soonRaf) soonRaf = requestAnimationFrame(function () { soonRaf = 0; soonRun(); }); }
  function nsSoon() { soonQ.ns = true; soonKick(); }
  function grpSchedule(anim) { soonQ.grp = true; if (anim) soonQ.anim = true; soonKick(); }
  // Điểm ASM của dòng: số > 0 là đã có điểm (N/A hoặc 0 là chưa)
  // SV đã ký: ô "Ký:" có nội dung khác N/A / chưa ký
  function grpSigned(tr) {
    var b = tr.querySelector('[id^="signWrap_"]'); if (!b) return false;
    var s = (b.textContent || '').replace(/^\s*Ký\s*:?/i, '').trim();
    return !!s && !/N\/?A|chưa|không/i.test(s);
  }
  function grpScore(tr) { var b = tr.querySelector('[id^="scoreWrap_"]'); var v = b ? parseFloat((b.textContent || '').replace(',', '.')) : NaN; return v > 0; }
  // Xếp lại: SV có nhóm lên đầu theo tên nhóm a-z, còn lại theo STT
  function grpApply(animate) {
    var tb = document.querySelector('#checkInTable > tbody'); if (!tb) return;
    var rows = [].filter.call(tb.children, function (tr) { return tr.tagName === 'TR' && grpCode(tr); });
    if (rows.length < 2) return;
    var base = rows.map(function (tr, i) { return { tr: tr, i: i, n: parseInt((tr.children[0].textContent || '').trim(), 10) }; });
    base.sort(function (a, b) { return (isNaN(a.n) ? a.i : a.n) - (isNaN(b.n) ? b.i : b.n) || a.i - b.i; });
    // SV đã có nhóm dồn lên đầu, xếp theo tên nhóm (a-z, số theo thứ tự tự nhiên); trong nhóm và SV chưa có nhóm giữ thứ tự STT
    var gOf = function (x) { return (x.tr.dataset.e360xGrp || '').trim(); };
    // SV đã ký xong xuống dưới cùng (theo STT, không xếp theo nhóm)
    var signed = base.filter(function (x) { return grpSigned(x.tr); });
    signed.forEach(function (x) { x.tr.classList.add('e360x-signed'); });
    base.forEach(function (x) { if (signed.indexOf(x) < 0) x.tr.classList.remove('e360x-signed'); });
    var grouped = base.filter(function (x) { return gOf(x) && signed.indexOf(x) < 0; }), rest = base.filter(function (x) { return !gOf(x) && signed.indexOf(x) < 0; });
    // Nhóm xếp theo tên (Nhóm 1, 2, 3...); SV trong nhóm đã có người được chấm mà còn 0 điểm thì tô đỏ nút Nhập điểm
    var done = {};
    base.forEach(function (x) { if (gOf(x) && (grpScore(x.tr) || grpSigned(x.tr))) done[gOf(x).toLowerCase()] = 1; });
    base.forEach(function (x) {
      var g = gOf(x).toLowerCase(), miss = !!(g && done[g] && !grpScore(x.tr) && !grpSigned(x.tr));
      if (miss) x.tr.dataset.e360xMiss = '1'; else delete x.tr.dataset.e360xMiss;
    });
    grouped.sort(function (a, b) { return gOf(a).localeCompare(gOf(b), 'vi', { numeric: true, sensitivity: 'base' }) || base.indexOf(a) - base.indexOf(b); });
    // SV đã ký: vẫn ở dưới cùng nhưng cùng nhóm đứng cạnh nhau (nhóm a-z, rồi SV không nhóm theo STT)
    var sgG = signed.filter(gOf).sort(function (a, b) { return gOf(a).localeCompare(gOf(b), 'vi', { numeric: true, sensitivity: 'base' }) || base.indexOf(a) - base.indexOf(b); });
    var sgR = signed.filter(function (x) { return !gOf(x); });
    var seq = grouped.concat(rest, sgG, sgR).map(function (x) { return x.tr; });
    dockMarks();
    var same = seq.every(function (tr, i) { return rows[i] === tr; });
    if (same) return false;
    // Không tự dời dòng khi dữ liệu cập nhật ngầm (màn hình không nhảy): chỉ xếp lại lúc mới tải trang (F5) hoặc ngay sau thao tác của người dùng
    var now = Date.now();
    if (!grpLoadT) grpLoadT = now;
    if (now - grpLoadT > 6000 && now - grpUserT > 3000) return false;
    var first = animate ? seq.map(function (tr) { return tr.getBoundingClientRect().top; }) : null;
    var sx = window.scrollX, sy = window.scrollY;
    root.style.overflowAnchor = 'none';   // trình duyệt không tự cuộn theo dòng vừa dời
    seq.forEach(function (tr) { tb.appendChild(tr); });
    var dbx = document.getElementById('number-pc-container'); if (dbx) { dockOrder(dbx); dockLinks(); }
    if (window.scrollY !== sy) window.scrollTo(sx, sy);
    setTimeout(function () { root.style.overflowAnchor = ''; }, 700);
    if (animate) {
      seq.forEach(function (tr, i) {
        var dy = first[i] - tr.getBoundingClientRect().top; if (!dy) return;
        tr.style.transition = 'none'; tr.style.transform = 'translateY(' + dy + 'px)';
        tr.getBoundingClientRect();
        tr.style.transition = 'transform .55s cubic-bezier(.2,.8,.2,1)'; tr.style.transform = '';
        setTimeout(function () { tr.style.transition = ''; }, 600);
      });
    }
    return true;
  }
  function setupGroups() {
    if (!document.getElementById('checkInTable')) return;
    document.addEventListener('keydown', function (e) {
      var t = e.target; if (!t.classList || !t.classList.contains('e360x-grp') || e.key !== 'Enter') return;
      e.preventDefault();
      var tr = t.closest('tr'), g = t.value.trim(), lk = grpLock(tr);
      if (lk !== null && lk !== g) { t.value = lk; t.title = 'GT1 đã chia nhóm cho SV này: ' + (lk || '(không nhóm)'); t.classList.add('is-locked'); setTimeout(function () { t.classList.remove('is-locked'); }, 1500); return; }
      var old0 = (tr.dataset.e360xGrp || '').trim();
      t.value = g; grpPend(tr, g); grpSet(grpCode(tr), g); grpPaint(tr, g); grpToNote(tr, true);
      if (old0 && old0 !== g) grpPrune(old0);
      t.classList.add('is-wait');
      setTimeout(function () {
        t.classList.remove('is-wait');
        grpApply(true);   // chỉ các dòng trượt, màn hình giữ nguyên vị trí
      }, 1000);
    }, true);
    document.addEventListener('change', function (e) {   // rời ô không nhấn Enter: lưu + đồng bộ, chưa xếp lại
      var t = e.target; if (!t.classList || !t.classList.contains('e360x-grp')) return;
      var tr = t.closest('tr'), g = t.value.trim(), lk = grpLock(tr);
      if (lk !== null && lk !== g) { t.value = lk; return; }
      var old1 = (tr.dataset.e360xGrp || '').trim();
      grpPend(tr, g); grpSet(grpCode(tr), g); grpPaint(tr, g); grpToNote(tr, true);
      if (old1 && old1 !== g) grpPrune(old1);   // rời ô / chọn từ danh sách: cũng tự lưu để đồng bộ
    }, true);
  }

  // Thông tin ca thi ("14/12/2026.AE21301.P1006.3 | Được phép check-in cho SV trước: 12:16") chuyển sang thẻ ở cột menu trái
  // Môn thi (lấy từ cột Môn thi của bảng, các dòng giống nhau) đưa vào thẻ ca thi
  function cwSubject() {
    var li = document.getElementById('e360x-cw'); if (!li || li.querySelector('.cw-mon')) return;
    var names = [];
    document.querySelectorAll('#checkInTable > tbody > tr > td:nth-child(5)').forEach(function (td) {
      var s = (td.innerText || '').replace(/\s+/g, ' ').trim(); if (s && names.indexOf(s) < 0) names.push(s);
    });
    if (!names.length) return;
    var d = document.createElement('div'); d.className = 'cw-mon';
    var a = document.createElement('span'); a.textContent = 'Môn thi';
    var b = document.createElement('b'); b.textContent = names.join(' · ');
    d.appendChild(a); d.appendChild(b); li.insertBefore(d, li.firstChild);
  }
  function setupCheckinInfo() {
    var info = document.querySelector('.checkin-window-info');
    var menu = document.querySelector('.main-sidebar .sidebar-menu');
    if (!info || !menu || document.getElementById('e360x-cw')) return;
    var txt = info.textContent.replace(/\s+/g, ' ').trim();
    var parts = txt.split('|');
    var code = (parts[0] || '').trim(), m = code.split('.');
    var dl = ((parts[1] || '').match(/(\d{1,2}:\d{2})/) || [])[1] || '';
    var li = document.createElement('li'); li.id = 'e360x-cw';
    function row(k, v) { if (!v) return; var d = document.createElement('div'); d.className = 'cw-r'; var a = document.createElement('span'); a.textContent = k; var b = document.createElement('b'); b.textContent = v; d.appendChild(a); d.appendChild(b); li.appendChild(d); }
    if (m.length >= 4 && /\d{1,2}\/\d{1,2}\/\d{4}/.test(m[0])) {
      row('Ngày', m[0]); row('Lớp', m[1]); row('Phòng', m[2]); row('Ca', m.slice(3).join('.'));
    } else row('Ca thi', code);
    row('Check-in trước', dl || (parts[1] || '').replace(/.*:\s*/, ''));
    li.title = txt;
    // Thanh thời gian check-in của trang (giữ nguyên phần tử để trang vẫn tự cập nhật) chuyển vào thẻ
    var bar = document.querySelector('.checkin-window-progress');
    if (bar) { var bl = document.createElement('div'); bl.className = 'cw-bl'; bl.textContent = 'Thời gian check-in'; li.appendChild(bl); li.appendChild(bar); }
    var hd = menu.querySelector(':scope > li.header');
    if (hd) hd.insertAdjacentElement('afterend', li); else menu.insertBefore(li, menu.firstChild);
    document.documentElement.classList.add('e360x-cw-moved');
    // Dòng GT1, GT2 của ca này (từ GV)
    if (m.length >= 4) gtHooks.push(function () {
      var p = gtFind(m[0], m[1], m[2], m.slice(3).join('.')), rows = li.querySelectorAll('.cw-r'), ref = rows[3] || rows[rows.length - 1];
      ['GT1', 'GT2'].forEach(function (lb, ix) {
        var r = li.querySelector('.cw-gt' + ix);
        if (!r) { r = document.createElement('div'); r.className = 'cw-r cw-gt cw-gt' + ix; r.innerHTML = '<span>' + lb + '</span><b></b>'; ref.insertAdjacentElement('afterend', r); }
        ref = r;
        var b = r.querySelector('b');
        // chỉ vẽ lại khi nội dung khác (không xoá rồi dựng lại mỗi lần cập nhật)
        var st = p ? 'p:' + (p[ix] || '—') + ':' + (GT && GT.me) : GT_ST === 'loading' ? 'loading' : (GT_ST === 'login' || !GT) ? 'login' : 'none';
        if (r.dataset.st === st) return; r.dataset.st = st;
        b.innerHTML = ''; b.className = '';
        if (p) gtCell(b, p[ix] || '—');
        else if (GT_ST === 'loading') { b.textContent = 'đang lấy…'; r.hidden = false; }   // giữ chỗ cả 2 dòng lúc đang lấy
        else if (ix) r.hidden = true;
        else if (GT_ST === 'login' || !GT) { var a = document.createElement('a'); a.href = 'https://gv.poly.edu.vn/admin'; a.target = '_blank'; a.textContent = 'Mở GV để lấy'; a.title = 'Đăng nhập gv.poly.edu.vn, tiện ích sẽ tự lấy giám thị'; b.appendChild(a); }
        else b.textContent = '—';
        if (p) r.hidden = false;
      });
    });
  }

  // Nút "↓ Xuống cuối" khi đang ở đầu trang (cùng chỗ, cùng kiểu với nút "↑ Lên đầu" của trang)
  function setupScrollBottom() {
    var top = document.getElementById('btnScrollTop');
    if (!top || document.getElementById('e360x-btm')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'e360x-btm'; b.className = top.className; b.textContent = '↓ Xuống cuối';
    var cs = getComputedStyle(top);
    ['position', 'left', 'right', 'bottom', 'zIndex'].forEach(function (k) { b.style[k] = cs[k]; });
    b.addEventListener('click', function () {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    });
    top.insertAdjacentElement('afterend', b);
    function upd() {
      var canScroll = document.documentElement.scrollHeight > innerHeight + 300;
      var atTop = window.scrollY < 300;
      root.classList.toggle('e360x-at-top', canScroll && atTop);
    }
    window.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    if (window.ResizeObserver) new ResizeObserver(upd).observe(document.body);   // bảng tải xong làm trang dài ra
    upd();
  }

  // Nhấn ảnh avatar SV: ảnh lớn giữa màn hình + mã SV, nhóm, môn, phòng, các ý khen/chê kèm điểm
  function setupAvatarView() {
    if (!document.getElementById('checkInTable')) return;
    var dlg;
    function close() { if (dlg) { dlg.classList.remove('is-open'); setTimeout(function () { if (dlg && !dlg.classList.contains('is-open')) dlg.hidden = true; }, 220); } }
    function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function open(tr, img) {
      if (!dlg) {
        dlg = el('div'); dlg.id = 'e360x-av'; dlg.hidden = true; document.body.appendChild(dlg);
        dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('.av-x')) close(); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dlg && !dlg.hidden) close(); });
      }
      var cw = {}; document.querySelectorAll('#e360x-cw .cw-r, #e360x-cw .cw-mon').forEach(function (r) {
        var k = r.querySelector('span'), v = r.querySelector('b'); if (k && v) cw[k.textContent.trim()] = v.textContent.trim();
      });
      var code = ((tr.querySelector('.e360x-code-top') || {}).textContent || grpCode(tr) || '').trim();
      var name = ((tr.children[3] && tr.children[3].querySelector('a, b, span:not(.e360x-pnc)')) || tr.children[3] || {}).innerText || '';
      name = name.split('\n')[0].trim();
      var g = (tr.dataset.e360xGrp || '').trim();
      var score = ((tr.querySelector('[id^="scoreWrap_"]') || {}).textContent || '').trim();
      var signed = ((tr.querySelector('[id^="signWrap_"]') || {}).textContent || '').trim();
      dlg.innerHTML = '';
      var box = el('div', 'av-box'); dlg.appendChild(box);
      box.appendChild(el('button', 'av-x', '✕'));
      var pic = el('img', 'av-img'); pic.src = img.currentSrc || img.src; pic.alt = name; box.appendChild(pic);
      var info = el('div', 'av-info'); box.appendChild(info);
      info.appendChild(el('div', 'av-name', name));
      var meta = el('div', 'av-meta'); info.appendChild(meta);
      function m(k, v, cls) { if (!v) return; var d = el('div', 'av-m' + (cls ? ' ' + cls : '')); d.appendChild(el('span', '', k)); d.appendChild(el('b', '', v)); meta.appendChild(d); }
      m('Mã SV', code); m('Nhóm', g || 'Chưa có nhóm', g ? '' : 'is-none');
      m('Môn thi', cw['Môn thi'] || cw['Ca thi']); m('Phòng', cw['Phòng']); m('Lớp', cw['Lớp']); m('Ca', cw['Ca']);
      if (score) m('Điểm ASM', score); if (/đã ký/i.test(signed)) m('Ký', 'Đã ký', 'is-ok');
      if (g) grpApplyColor(box, tr);
      // SV vắng thi: không có điểm cộng/trừ, chỉ ghi "VẮNG THI"
      if (tr.classList.contains('e360x-absent')) { info.appendChild(el('div', 'av-absent', 'VẮNG THI')); box.classList.add('is-absent'); }
      var w = tr.classList.contains('e360x-absent') ? null : tr.querySelector('.e360x-pn');
      var it = w ? { pos: nsItems(w.querySelector('.e360x-pn-col[data-k=pos]')), neg: nsItems(w.querySelector('.e360x-pn-col[data-k=neg]')) } : null;
      if (it) [['pos', '+', 'Điểm cộng'], ['neg', '−', 'Điểm trừ']].forEach(function (x) {
        var list = it[x[0]], sum = 0; list.forEach(function (y) { sum += y.p; });
        var sec = el('div', 'av-sec av-' + x[0]); info.appendChild(sec);
        var hd = el('div', 'av-hd'); hd.appendChild(el('span', '', x[2])); hd.appendChild(el('b', '', x[1] + nsFmt(sum))); sec.appendChild(hd);
        if (!list.length) sec.appendChild(el('div', 'av-empty', 'Chưa có'));
        list.forEach(function (y) { var r = el('div', 'av-it'); r.appendChild(el('b', '', x[1] + nsFmt(y.p))); r.appendChild(el('span', '', y.t)); sec.appendChild(r); });
      });
      dlg.hidden = false; void dlg.offsetWidth; dlg.classList.add('is-open');
    }
    function grpApplyColor(box, tr) { var c = tr.style.getPropertyValue('--grp-c'); if (c) box.style.setProperty('--grp-c', c); }
    document.addEventListener('click', function (e) {
      var img = e.target.closest && e.target.closest('#checkInTable img.imgAvatar'); if (!img) return;
      e.preventDefault(); e.stopPropagation();
      open(img.closest('tr'), img);
    }, true);
  }

  // Trạng thái lưu ("Đã lưu"/"Chưa lưu") của trang: Đã lưu -> ẩn chữ, tô xanh nút Lưu
  function saveMark(sp) {
    var td = sp.closest('td'); if (!td) return;
    var t = (sp.textContent || '').trim().toLowerCase();
    var st = !t || sp.style.display === 'none' ? '' : (/chưa|lỗi|error|fail/.test(t) ? 'dirty' : (/đã lưu|saved|thành công/.test(t) ? 'ok' : 'busy'));
    if (td.dataset.e360xSave !== st) td.dataset.e360xSave = st;
    if (!sp.dataset.e360xObs) {
      sp.dataset.e360xObs = '1';
      new MutationObserver(function () { saveMark(sp); }).observe(sp, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    }
  }

  // ===== Nhận xét nộp bài: 2 cột Khen / Chê, mỗi ý 1 dòng kèm số điểm (mặc định 1), gợi ý riêng cho từng cột =====
  // Ô gốc (ẩn) giữ nội dung gửi lên, mỗi dòng: "+ ý" (1 điểm) hoặc "+2 ý" (2 điểm); chê là "- ý" / "-0.5 ý".
  // Nút Lưu của trang vẫn đọc ô gốc.
  var nsTimer = 0, NS_KEYS = { pos: 'e360x-out-pos', neg: 'e360x-out-neg' }, DEF_KEYS = { pos: 'e360x-def-pos', neg: 'e360x-def-neg' };
  // Gợi ý chỉ dùng trong 1 ca thi: khóa lưu theo mã ca ("14/12/2026.AE21301.P1006.3"); sang ca mới thì xóa gợi ý ca cũ
  function nsScopeCa() {
    var info = document.querySelector('.checkin-window-info');
    var ca = info ? (info.textContent.split('|')[0] || '').replace(/\s+/g, '').trim() : '';
    if (!ca) return;
    NS_KEYS = { pos: 'e360x-out-pos@' + ca, neg: 'e360x-out-neg@' + ca };
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (/^e360x-out-(pos|neg)(@|$)/.test(k) && k !== NS_KEYS.pos && k !== NS_KEYS.neg) localStorage.removeItem(k);
      }
    } catch (e) {}
  }
  // Ý mặc định (lớp nào cũng có): nhập ở khu vực bên trái, mỗi dòng 1 ý, có thể ghi điểm ở đầu dòng: "2 Bản vẽ đẹp"
  function nsDefaults(k) {
    var s = ''; try { s = localStorage.getItem(DEF_KEYS[k]) || ''; } catch (e) {}
    var out = [], seen = {};
    s.split('\n').forEach(function (l) {
      var m = l.trim().match(/^([+\-–−]?\s*(\d+(?:[.,]\d+)?))?\s*(.*)$/);
      var t = nsClean(m ? m[3] : ''), p = m && m[2] ? nsNum(m[2]) : 1;
      if (t && !seen[t]) { seen[t] = 1; out.push({ t: t, p: p }); }
    });
    return out;
  }
  function setupDefaults() {
    var menu = document.querySelector('.main-sidebar .sidebar-menu');
    if (!document.getElementById('checkInTable') || !menu || document.getElementById('e360x-def')) return;
    var li = document.createElement('li'); li.id = 'e360x-def';
    var det = document.createElement('details'); li.appendChild(det);
    try { det.open = localStorage.getItem('e360x-def-open') !== '0'; } catch (e) {}
    det.addEventListener('toggle', function () { try { localStorage.setItem('e360x-def-open', det.open ? '1' : '0'); } catch (e) {} });
    var sm = document.createElement('summary'); sm.textContent = 'Ý mặc định (mọi lớp)'; det.appendChild(sm);
    [['pos', 'Khen', 'VD:\nThuyết trình rõ ràng\n2 Bản vẽ 3D đẹp'], ['neg', 'Chê', 'VD:\nKhông hiểu rõ code\n0.5 Trễ giờ']].forEach(function (x) {
      var lb = document.createElement('label'); lb.className = 'def-' + x[0]; lb.textContent = x[1];
      var ta = document.createElement('textarea'); ta.rows = 4; ta.placeholder = x[2]; ta.spellcheck = false;
      try { ta.value = localStorage.getItem(DEF_KEYS[x[0]]) || ''; } catch (e) {}
      ta.addEventListener('input', function () {
        try { localStorage.setItem(DEF_KEYS[x[0]], ta.value); } catch (e) {}
        nsSchedule();
      });
      lb.appendChild(ta); det.appendChild(lb);
    });
    var hint = document.createElement('div'); hint.className = 'def-hint'; hint.textContent = 'Mỗi dòng 1 ý; số ở đầu dòng là điểm (mặc định 1).'; det.appendChild(hint);
    var after = document.getElementById('e360x-cw');
    if (after) after.insertAdjacentElement('afterend', li); else menu.insertBefore(li, menu.firstChild);
  }
  function nsSchedule() { clearTimeout(nsTimer); nsTimer = setTimeout(nsRefresh, 200); }
  function nsNum(s) {
    var n = parseFloat(String(s == null ? '' : s).replace(',', '.'));
    return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 1;
  }
  function nsFmt(n) { return String(Math.round(n * 100) / 100); }
  function nsLines(t) {
    return String(t || '').split(/\r?\n/).map(function (l) { return l.trim().replace(/\s+/g, ' '); }).filter(Boolean);
  }
  // Nhóm SV lưu ở dòng đầu ô nhận xét ("Nhóm: Nhóm 1") để 2 giám thị cùng thấy
  // Dạng "Nhóm: Nhóm 1 | GT1": ghi kèm vai trò người đặt; nhóm do GT1 đặt được ưu tiên
  var NS_GRP_RE = /^Nh[oó]m\s*:\s*(.*)$/i;
  function nsGrpOf(v) {
    var ls = nsLines(v);
    for (var i = 0; i < ls.length; i++) {
      var m = ls[i].replace(/^['‘’`"]+\s*/, '').match(NS_GRP_RE); if (!m) continue;
      var t = m[1].match(/^(.*?)\s*\|\s*GT\s*([12])\s*$/i);
      return t ? { g: t[1].trim().slice(0, 12), r: +t[2] } : { g: m[1].trim().slice(0, 12), r: 0 };
    }
    return null;
  }
  // Vai trò của mình trong ca: dòng "GT: congtv11 (GT:2)" ở menu trái của trang
  function grpRole() {
    if (grpRole.v) return grpRole.v;
    var h = [].map.call(document.querySelectorAll('.sidebar-menu li.header'), function (e) { return e.textContent; }).join(' ');
    var m = h.match(/\(\s*GT\s*[:\-]?\s*([12])\s*\)/i);
    return m ? (grpRole.v = +m[1]) : 0;
  }
  function nsGrpLine(orig, mine) {
    var me = grpRole() || 2;   // 2 giám thị đều sửa được: ai lưu sau thì nhóm đó được dùng
    if (mine) return 'Nhóm: ' + mine + ' | GT' + me;
    // Đã xoá nhóm: ghi dòng trống "Nhóm: | GTx" để máy kia cũng xoá theo
    return orig.dataset.e360xGl || orig.dataset.e360xGclr ? 'Nhóm: | GT' + me : '';
  }
  function nsParse(v) {
    var r = { pos: [], neg: [] };
    nsLines(v).forEach(function (l) {
      l = l.replace(/^['‘’`"]+\s*/, '');   // bỏ dấu nháy thừa đầu dòng (vd "'+ ...")
      if (NS_GRP_RE.test(l)) return;   // dòng "Nhóm: ..." là tên nhóm, không phải nhận xét
      var m = l.match(/^([+\-–−])(\d+(?:[.,]\d+)?)?\s*(.*)$/);
      var k = 'pos', p = 1, t = l;
      if (m) { k = m[1] === '+' ? 'pos' : 'neg'; p = m[2] ? nsNum(m[2]) : 1; t = m[3].trim(); }
      if (t) r[k].push({ t: t, p: p });
    });
    return r;
  }
  function nsClean(s) { return String(s).replace(/^['‘’`"]+\s*/, '').replace(/^[-–−+]\d*(?:[.,]\d+)?\s*/, '').trim(); }
  function nsStored(k) {
    var a = []; try { a = JSON.parse(localStorage.getItem(NS_KEYS[k]) || '[]'); } catch (e) {}
    var out = [], seen = {};
    a.forEach(function (x) {
      var it = typeof x === 'string' ? { t: nsClean(x), p: 1 } : { t: nsClean(x && x.t || ''), p: nsNum(x && x.p) };
      if (it.t && !seen[it.t]) { seen[it.t] = 1; out.push(it); }
    });
    return out;
  }
  function nsSave(k, a) { try { localStorage.setItem(NS_KEYS[k], JSON.stringify(a.slice(0, 40))); } catch (e) {} }
  function nsRemember(k, items) {
    items = items.filter(function (x) { return x && x.t; });
    if (!items.length) return;
    var ts = items.map(function (x) { return x.t; });
    nsSave(k, items.concat(nsStored(k).filter(function (x) { return ts.indexOf(x.t) < 0; })));
  }
  function nsOrigs() { return document.querySelectorAll('#checkInTable textarea[id^="txtAreaCheckOut"]'); }
  function nsGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; }
  function nsRow(k, it) {
    var row = document.createElement('div'); row.className = 'e360x-pn-row';
    var pt = document.createElement('input'); pt.type = 'number'; pt.className = 'e360x-pt'; pt.min = '0'; pt.step = '0.5';
    pt.value = it ? nsFmt(it.p) : '1'; pt.title = 'Số điểm ' + (k === 'pos' ? 'cộng' : 'trừ') + ' cho ý này';
    var tx = document.createElement('textarea'); tx.className = 'e360x-tx'; tx.rows = 1;
    tx.placeholder = k === 'pos' ? 'Thêm ý khen…' : 'Thêm ý chê…';
    if (it) tx.value = it.t;
    var rm = document.createElement('button'); rm.type = 'button'; rm.className = 'e360x-rm'; rm.title = 'Xoá ý này'; rm.textContent = '×';
    row.appendChild(pt); row.appendChild(tx); row.appendChild(rm);
    return row;
  }
  // Luôn có 1 dòng trống cuối danh sách để gõ ý mới
  function nsEnsureEmpty(list) {
    var rows = list.querySelectorAll('.e360x-pn-row'), last = rows[rows.length - 1];
    if (!last || last.querySelector('.e360x-tx').value.trim()) list.appendChild(nsRow(list.parentNode.dataset.k));
  }
  function nsItems(col) {
    var out = [];
    col.querySelectorAll('.e360x-pn-row').forEach(function (row) {
      var t = row.querySelector('.e360x-tx').value.replace(/\s+/g, ' ').trim();
      if (t) out.push({ t: t, p: nsNum(row.querySelector('.e360x-pt').value) });
    });
    return out;
  }
  function nsBuild(orig) {
    if (orig.dataset.e360xPn) return orig.parentNode.querySelector('.e360x-pn');
    orig.dataset.e360xPn = '1';
    orig.classList.add('e360x-pn-orig');
    var g0 = nsGrpOf(orig.value), tr0 = orig.closest('tr');
    if (g0) orig.dataset.e360xGl = JSON.stringify(g0);
    if (g0 && tr0) {
      if (!grpGt1Push(tr0, g0.g)) grpFromNote(tr0, g0.g);   // nhóm đã lưu trên hệ thống (lần lưu mới nhất) được dùng
    } else if (tr0) grpGt1Push(tr0, '');
    var w = document.createElement('div'); w.className = 'e360x-pn';
    var r = nsParse(orig.value);
    var sync = document.createElement('button'); sync.type = 'button'; sync.className = 'e360x-pn-sync'; sync.hidden = true;
    w.appendChild(sync);
    ['pos', 'neg'].forEach(function (k) {
      var col = document.createElement('div'); col.className = 'e360x-pn-col'; col.dataset.k = k;
      var hd = document.createElement('div'); hd.className = 'e360x-pn-hd'; hd.textContent = k === 'pos' ? 'Khen' : 'Chê';
      var list = document.createElement('div'); list.className = 'e360x-pn-list';
      r[k].forEach(function (it) { list.appendChild(nsRow(k, it)); });
      var box = document.createElement('div'); box.className = 'e360x-sug'; box.dataset.k = k;
      col.appendChild(hd); col.appendChild(list); col.appendChild(box); w.appendChild(col);
      nsEnsureEmpty(list);
    });
    orig.insertAdjacentElement('afterend', w);
    // Nút Lưu (và chữ trạng thái) của trang chuyển sang dưới cột Chê để bớt 1 dòng
    var td = orig.closest('td'), sv = td && td.querySelector('i.fa[onclick*="SaveCheckOut"]'), st = td && td.querySelector('span[id^="saveCheckOut"]');
    if (sv) {
      var sb = document.createElement('div'); sb.className = 'e360x-pn-save';
      sb.appendChild(sv); if (st) sb.appendChild(st);
      w.querySelector('.e360x-pn-col[data-k=neg]').appendChild(sb);
    }
    setTimeout(function () { w.querySelectorAll('.e360x-tx').forEach(nsGrow); }, 0);
    return w;
  }
  function nsCompose(w) {
    var orig = w.previousElementSibling;
    if (!orig || !orig.classList.contains('e360x-pn-orig')) return;
    var lines = [], trc = orig.closest('tr'), gc = trc && (trc.dataset.e360xGrp || '').trim();
    var gl = nsGrpLine(orig, gc); if (gl) lines.push(gl);
    [['pos', '+'], ['neg', '-']].forEach(function (x) {
      nsItems(w.querySelector('.e360x-pn-col[data-k=' + x[0] + ']')).forEach(function (it) {
        lines.push(x[1] + (it.p !== 1 ? nsFmt(it.p) : '') + ' ' + it.t);
      });
    });
    var v = lines.join('\n');
    if (orig.value === v) return;
    orig.value = v;
    orig.dispatchEvent(new Event('input', { bubbles: true }));
    orig.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function nsBadge(el, p, n, always) {
    var b = el.querySelector('.e360x-pnc');
    if (!b) { b = document.createElement('span'); b.className = 'e360x-pnc'; el.appendChild(b); }
    // Chữ đặt bằng CSS (attr) để không lẫn vào tên SV khi đọc innerText
    if (p || always) { if (b.dataset.p !== '+' + nsFmt(p)) b.dataset.p = '+' + nsFmt(p); } else if ('p' in b.dataset) delete b.dataset.p;
    if (n || always) { if (b.dataset.n !== '−' + nsFmt(n)) b.dataset.n = '−' + nsFmt(n); } else if ('n' in b.dataset) delete b.dataset.n;
    if (b.title !== 'Tổng điểm khen / chê') b.title = 'Tổng điểm khen / chê';
  }
  // Nút Xếp hạng + Quay chọn SV đưa vào hàng tiêu đề cột (ô Nhận xét), canh phải
  function moveActBtns() {
    // Bỏ chữ "Bạn đang ở mục: ..." ở dòng trên bảng (giữ nguyên phần tử, chỉ ẩn chữ)
    var mt = document.querySelector('#checkInTable_wrapper .datatable-menu-title');
    if (mt) [].slice.call(mt.childNodes).forEach(function (n) {
      if (n.nodeType === 3 && n.nodeValue.trim()) { var s = document.createElement('span'); s.className = 'e360x-hide'; n.parentNode.insertBefore(s, n); s.appendChild(n); }
    });
    var host = document.querySelectorAll('#checkInTable thead th')[10]; if (!host) return;   // cùng hàng tiêu đề cột, ô Nhận xét
    var box = host.querySelector('.e360x-menu-act');
    if (!box) {
      box = document.createElement('span'); box.className = 'e360x-menu-act'; host.appendChild(box);
      ['click', 'mousedown'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.stopPropagation(); }); });   // không kích hoạt sắp xếp cột
    }
    ['e360x-rank-btn', 'e360x-pick-btn'].forEach(function (id) { var b = document.getElementById(id); if (b && b.parentNode !== box) box.appendChild(b); });
  }
  function nsRefresh() {
    cwSubject(); dockMarks(); moveActBtns();
    setupColToggles();   // dòng "Bạn đang ở mục" chỉ có sau khi bảng dựng xong
    var origs = nsOrigs(); if (!origs.length) return;
    var ws = [], cnt = { pos: {}, neg: {} }, pts = { pos: {}, neg: {} }, order = { pos: [], neg: [] }, tp = 0, tn = 0;
    origs.forEach(function (o) {
      var w = nsBuild(o); ws.push(w);
      var it = { pos: nsItems(w.querySelector('.e360x-pn-col[data-k=pos]')), neg: nsItems(w.querySelector('.e360x-pn-col[data-k=neg]')) };
      var sp = 0, sn = 0;
      it.pos.forEach(function (x) { sp += x.p; }); it.neg.forEach(function (x) { sn += x.p; });
      tp += sp; tn += sn;
      var tr = o.closest('tr'); if (tr && tr.children[3]) nsBadge(tr.children[3], sp, sn);
      ['pos', 'neg'].forEach(function (k) {
        var seen = {};
        it[k].forEach(function (x) {
          if (seen[x.t]) return; seen[x.t] = 1;
          if (!cnt[k][x.t]) { cnt[k][x.t] = 0; order[k].push(x.t); }
          cnt[k][x.t]++; pts[k][x.t] = x.p;
        });
      });
    });
    var isDef = {};
    ['pos', 'neg'].forEach(function (k) {
      order[k].sort(function (a, b) { return cnt[k][b] - cnt[k][a]; });
      var defs = {}; nsDefaults(k).forEach(function (x) { defs[x.t] = 1; if (!cnt[k][x.t]) { cnt[k][x.t] = 0; pts[k][x.t] = x.p; order[k].push(x.t); } });
      isDef[k] = defs;
      nsStored(k).forEach(function (x) { if (!cnt[k][x.t] && !defs[x.t]) { cnt[k][x.t] = 0; pts[k][x.t] = x.p; order[k].push(x.t); } });
    });
    var th = document.querySelectorAll('#checkInTable thead th')[10];
    if (th) nsBadge(th, tp, tn, true);
    ws.forEach(nsSyncBtn);
    ws.forEach(function (w) {
      w.querySelectorAll('.e360x-sug').forEach(function (box) {
        var k = box.dataset.k;
        var mine = nsItems(box.parentNode).map(function (x) { return x.t; });
        var list = order[k].filter(function (t) { return mine.indexOf(t) < 0; }).slice(0, 30);
        var key = list.map(function (t) { return t + '|' + pts[k][t] + '|' + (cnt[k][t] ? 1 : 0) + (isDef[k][t] ? 'd' : ''); }).join('\n');
        if (box.dataset.key === key) return;
        box.dataset.key = key; box.innerHTML = '';
        list.forEach(function (t) {
          var p = pts[k][t];
          var b = document.createElement('button'); b.type = 'button'; b.className = 'e360x-sg'; b.dataset.l = t; b.dataset.p = p;
          b.title = 'Thêm ý này (' + nsFmt(p) + ' điểm)' + (cnt[k][t] ? ' · đang dùng cho ' + cnt[k][t] + ' SV' : '');
          var s = document.createElement('span'); s.textContent = (k === 'pos' ? '+' : '−') + (p !== 1 ? nsFmt(p) : '') + ' ' + t; b.appendChild(s);
          if (isDef[k][t]) { b.classList.add('is-def'); b.title += ' · ý mặc định'; }
          if (!cnt[k][t] && !isDef[k][t]) { var x = document.createElement('i'); x.className = 'e360x-sgx'; x.title = 'Bỏ gợi ý này'; x.textContent = '×'; b.appendChild(x); }
          box.appendChild(b);
        });
      });
    });
  }
  // Ý khen/chê của các bạn cùng nhóm mà SV này chưa có
  function nsGroupMissing(w) {
    var tr = w.closest('tr'), g = tr && (tr.dataset.e360xGrp || '').trim().toLowerCase();
    var res = { g: tr && tr.dataset.e360xGrp, pos: [], neg: [], n: 0 };
    if (!g) return res;
    var mine = {};
    ['pos', 'neg'].forEach(function (k) { mine[k] = nsItems(w.querySelector('.e360x-pn-col[data-k=' + k + ']')).map(function (x) { return x.t; }); });
    document.querySelectorAll('#checkInTable > tbody > tr').forEach(function (o) {
      if (o === tr || (o.dataset.e360xGrp || '').trim().toLowerCase() !== g) return;
      var ow = o.querySelector('.e360x-pn'); if (!ow) return;
      ['pos', 'neg'].forEach(function (k) {
        nsItems(ow.querySelector('.e360x-pn-col[data-k=' + k + ']')).forEach(function (x) {
          if (mine[k].indexOf(x.t) < 0) { mine[k].push(x.t); res[k].push(x); res.n++; }
        });
      });
    });
    return res;
  }
  function nsSyncBtn(w) {
    var b = w.querySelector('.e360x-pn-sync'); if (!b) return;
    var m = nsGroupMissing(w);
    if (b.hidden !== !m.n) b.hidden = !m.n;
    if (m.n) {
      var bt = '⇄ Lấy điểm từ ' + (/^nh[oó]m/i.test(m.g) ? '' : 'nhóm ') + m.g + ' (+' + m.n + ' ý)';
      var tt = m.pos.concat(m.neg).map(function (x) { return x.t + ' (' + nsFmt(x.p) + 'đ)'; }).join('\n');
      if (b.textContent !== bt) b.textContent = bt;
      if (b.title !== tt) b.title = tt;
    }
  }
  function nsSyncApply(w) {
    var m = nsGroupMissing(w); if (!m.n) return;
    ['pos', 'neg'].forEach(function (k) {
      var lst = w.querySelector('.e360x-pn-col[data-k=' + k + '] .e360x-pn-list');
      m[k].forEach(function (x) {
        nsEnsureEmpty(lst);
        var rows = lst.querySelectorAll('.e360x-pn-row'), last = rows[rows.length - 1];
        last.querySelector('.e360x-tx').value = x.t; last.querySelector('.e360x-pt').value = nsFmt(x.p);
        nsGrow(last.querySelector('.e360x-tx'));
      });
      nsEnsureEmpty(lst);
    });
    nsCompose(w); nsSchedule();
  }
  function setupNoteSuggest() {
    if (!document.getElementById('checkInTable')) return;
    function inPn(t) { return t && t.closest && t.closest('.e360x-pn'); }
    document.addEventListener('input', function (e) {
      var t = e.target, w = inPn(t); if (!w) return;
      if (t.classList.contains('e360x-tx')) { nsGrow(t); nsEnsureEmpty(t.closest('.e360x-pn-list')); }
      nsCompose(w); nsSchedule();
    }, true);
    document.addEventListener('keydown', function (e) {
      var t = e.target; if (!inPn(t) || !t.classList.contains('e360x-tx')) return;
      if (e.key === 'Enter' && !e.shiftKey) {   // Enter: sang dòng ý tiếp theo
        e.preventDefault();
        var list = t.closest('.e360x-pn-list'); nsEnsureEmpty(list);
        var next = t.closest('.e360x-pn-row').nextElementSibling;
        if (next) next.querySelector('.e360x-tx').focus();
      } else if (e.key === 'Backspace' && !t.value) {   // xoá dòng trống, về dòng trên
        var row = t.closest('.e360x-pn-row'), prev = row.previousElementSibling;
        if (prev && row.nextElementSibling) { e.preventDefault(); row.remove(); var pt = prev.querySelector('.e360x-tx'); pt.focus(); pt.setSelectionRange(pt.value.length, pt.value.length); nsCompose(inPn(prev)); nsSchedule(); }
        else if (prev) { e.preventDefault(); var pt2 = prev.querySelector('.e360x-tx'); pt2.focus(); pt2.setSelectionRange(pt2.value.length, pt2.value.length); }
      }
    }, true);
    document.addEventListener('focusout', function (e) {
      var t = e.target; if (!inPn(t)) return;
      var row = t.closest('.e360x-pn-row'); if (!row) return;
      var tx = row.querySelector('.e360x-tx').value.replace(/\s+/g, ' ').trim();
      if (tx) nsRemember(t.closest('.e360x-pn-col').dataset.k, [{ t: tx, p: nsNum(row.querySelector('.e360x-pt').value) }]);
      nsSchedule();
    }, true);
    document.addEventListener('mousedown', function (e) {
      if (e.target.closest && e.target.closest('.e360x-sg')) e.preventDefault();
    }, true);
    document.addEventListener('click', function (e) {
      var sy = e.target.closest && e.target.closest('.e360x-pn-sync');
      if (sy) { e.preventDefault(); nsSyncApply(sy.closest('.e360x-pn')); return; }
      var rm = e.target.closest && e.target.closest('.e360x-pn .e360x-rm');
      if (rm) {
        var row = rm.closest('.e360x-pn-row'), list = row.parentNode, w = inPn(row);
        if (row.nextElementSibling) row.remove(); else { row.querySelector('.e360x-tx').value = ''; row.querySelector('.e360x-pt').value = '1'; }
        nsEnsureEmpty(list); nsCompose(w); nsSchedule();
        return;
      }
      var b = e.target.closest && e.target.closest('.e360x-sg'); if (!b) return;
      e.preventDefault();
      var box = b.parentNode, k = box.dataset.k, l = b.dataset.l, p = nsNum(b.dataset.p);
      if (e.target.classList.contains('e360x-sgx')) { nsSave(k, nsStored(k).filter(function (x) { return x.t !== l; })); nsSchedule(); return; }
      var col = box.parentNode, lst = col.querySelector('.e360x-pn-list');
      nsEnsureEmpty(lst);
      var rows = lst.querySelectorAll('.e360x-pn-row'), last = rows[rows.length - 1];
      last.querySelector('.e360x-tx').value = l; last.querySelector('.e360x-pt').value = nsFmt(p);
      nsGrow(last.querySelector('.e360x-tx'));
      nsEnsureEmpty(lst); nsCompose(inPn(col));
      nsRemember(k, [{ t: l, p: p }]); nsSchedule();
    }, true);
    nsRefresh();
  }

  // ===== Quay ngẫu nhiên chọn sinh viên (trang Điểm danh/Nộp bài) =====
  // ===== Bảng xếp hạng điểm cộng/trừ của lớp (cả lớp hoặc theo nhóm; xếp theo tổng / điểm cộng / điểm trừ) =====
  function setupRanking() {
    var tbl = document.getElementById('checkInTable');
    var bar = document.querySelector('.content-header-big .main-action') || document.querySelector('.main-action');
    if (!tbl || !bar || document.getElementById('e360x-rank-btn')) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'e360x-rank-btn'; btn.className = 'btn e360x-rank-btn';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg> Xếp hạng';
    btn.title = 'Bảng xếp hạng điểm cộng / trừ của lớp';
    var pick = document.getElementById('e360x-pick-btn');
    if (pick) bar.insertBefore(btn, pick); else bar.appendChild(btn);
    btn.addEventListener('click', openRanking);
  }
  // Điểm ASM chung của SV (ô điểm, hoặc chữ "ASM:x" khi đã ký); không có -> NaN
  function asmOf(tr) {
    var sw = tr.querySelector('[id^="scoreWrap_"]'), t = sw ? sw.textContent : '';
    var v = parseFloat(String(t).replace(/^[^\d-]*/, '').replace(',', '.'));
    if (isNaN(v)) { var m = (tr.innerText || '').match(/ASM\s*:\s*([\d.,]+)/i); v = m ? parseFloat(m[1].replace(',', '.')) : NaN; }
    return v;
  }
  function rankData() {
    var out = [];
    document.querySelectorAll('#checkInTable > tbody > tr').forEach(function (tr) {
      var code = ((tr.querySelector('.e360x-code-top') || {}).textContent || grpCode(tr) || '').trim();
      if (!code) return;
      var nm = ((tr.children[3] || {}).innerText || '').split('\n')[0].trim();
      var w = tr.querySelector('.e360x-pn');
      var pos = w ? nsItems(w.querySelector('.e360x-pn-col[data-k=pos]')) : [], neg = w ? nsItems(w.querySelector('.e360x-pn-col[data-k=neg]')) : [];
      var sp = 0, sn = 0; pos.forEach(function (x) { sp += x.p; }); neg.forEach(function (x) { sn += x.p; });
      var img = tr.querySelector('img.imgAvatar');
      out.push({ tr: tr, code: code, name: nm, g: (tr.dataset.e360xGrp || '').trim(), c: tr.style.getPropertyValue('--grp-c'),
        absent: tr.classList.contains('e360x-absent'), pos: pos, neg: neg, sp: sp, sn: sn, net: sp - sn, asm: asmOf(tr),
        img: img && /^blob:/.test(img.getAttribute('src') || '') ? img.getAttribute('src') : '' });
    });
    return out;
  }
  function openRanking() {
    var dlg = document.getElementById('e360x-rank');
    if (!dlg) {
      dlg = document.createElement('div'); dlg.id = 'e360x-rank';
      dlg.innerHTML = '<div class="rk-box"><header class="rk-hd"><b>Bảng xếp hạng</b><span class="rk-sub"></span>' +
        '<div class="rk-seg rk-mode"><button data-v="sv" class="on">Cả lớp</button><button data-v="grp">Theo nhóm</button></div>' +
        '<div class="rk-seg rk-by"><button data-v="net" class="on">Tổng</button><button data-v="sp">Điểm cộng</button><button data-v="sn">Điểm trừ</button><button data-v="asm">Điểm ASM</button></div>' +
        '<button class="rk-x" title="Đóng (Esc)">✕</button></header><div class="rk-body"></div></div>';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', function (e) {
        if (e.target === dlg || e.target.closest('.rk-x')) return closeRanking();
        var b = e.target.closest('.rk-seg button');
        if (b) { b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); renderRanking(); return; }
        var row = e.target.closest('.rk-row[data-code]');
        if (row) {   // nhấn 1 SV: đóng bảng, cuộn tới dòng SV đó
          var tr = [].find.call(document.querySelectorAll('#checkInTable > tbody > tr'), function (t) { return ((t.querySelector('.e360x-code-top') || {}).textContent || '').trim() === row.dataset.code; });
          closeRanking(); if (tr) { tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); tr.classList.add('e360x-flash'); setTimeout(function () { tr.classList.remove('e360x-flash'); }, 1600); }
        }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dlg.classList.contains('is-open')) closeRanking(); });
    }
    renderRanking();
    dlg.hidden = false; void dlg.offsetWidth; dlg.classList.add('is-open');
    root.classList.add('e360x-rank-open');
  }
  function closeRanking() {
    var dlg = document.getElementById('e360x-rank'); if (!dlg) return;
    dlg.classList.remove('is-open'); root.classList.remove('e360x-rank-open');
    setTimeout(function () { if (!dlg.classList.contains('is-open')) dlg.hidden = true; }, 220);
  }
  function renderRanking() {
    var dlg = document.getElementById('e360x-rank'), body = dlg.querySelector('.rk-body');
    var mode = dlg.querySelector('.rk-mode .on').dataset.v, by = dlg.querySelector('.rk-by .on').dataset.v;
    var data = rankData(), present = data.filter(function (x) { return !x.absent; });
    var info = []; var cw = document.querySelectorAll('#e360x-cw .cw-r b, #e360x-cw .cw-mon b');
    dlg.querySelector('.rk-sub').textContent = [].map.call(cw, function (b) { return b.textContent; }).slice(0, 4).join(' · ') + ' · ' + present.length + ' SV dự thi';
    function el(t, c, s) { var e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; }
    // điểm trừ: xếp ít trừ nhất lên đầu? -> người dùng muốn xem ai bị trừ nhiều: xếp giảm dần
    function kv(v) { return isNaN(v) ? -1e9 : v; }   // chưa có điểm ASM xếp cuối
    function cmp(a, b) { return kv(b[by]) - kv(a[by]) || b.net - a.net || a.name.localeCompare(b.name, 'vi'); }
    function fmt(v, k) { if (k === 'asm') return isNaN(v) ? 'N/A' : (Math.round(v * 100) / 100).toString(); if (!Math.round(v * 100)) return '0'; return (k === 'sn' ? '−' : v > 0 ? '+' : v < 0 ? '−' : '') + nsFmt(Math.abs(v)); }
    body.innerHTML = '';
    var list;
    if (mode === 'sv') {
      list = present.slice().sort(cmp);
    } else {
      var gm = {};
      present.forEach(function (x) {
        var k = x.g || 'Chưa có nhóm';
        if (!gm[k]) gm[k] = { name: k, c: x.c, mem: [], sp: 0, sn: 0, net: 0, none: !x.g };
        var G = gm[k]; G.mem.push(x); G.sp += x.sp; G.sn += x.sn; G.net += x.net;
      });
      list = Object.keys(gm).map(function (k) {
        var G = gm[k], n = G.mem.length, a = G.mem.filter(function (m) { return !isNaN(m.asm); });
        G.avg = { sp: G.sp / n, sn: G.sn / n, net: G.net / n, asm: a.length ? a.reduce(function (s, m) { return s + m.asm; }, 0) / a.length : NaN };
        return G;
      });
      // nhóm so theo điểm trung bình mỗi người (nhóm đông/ít người vẫn công bằng)
      list.sort(function (a, b) { return a.none - b.none || kv(b.avg[by]) - kv(a.avg[by]) || b.avg.net - a.avg.net || a.name.localeCompare(b.name, 'vi', { numeric: true }); });
    }
    if (!list.length) { body.appendChild(el('div', 'rk-empty', 'Chưa có dữ liệu nhận xét.')); return; }
    var rank = 0, prev = null;
    list.forEach(function (x, i) {
      var key = kv(mode === 'sv' ? x[by] : x.avg[by]);
      if (!(mode === 'grp' && x.none)) { if (prev === null || key !== prev) rank = i + 1; prev = key; }
      var row = el('div', 'rk-row' + (rank <= 3 && !(mode === 'grp' && x.none) ? ' top' + rank : ''));
      var noTop = !(mode === 'grp' && x.none) && rank <= 3 && key > -1e9;   // top 1-2-3: cúp vàng / huy chương bạc / đồng
      var no = el('div', 'rk-no' + (noTop ? ' rk-cup' : ''), mode === 'grp' && x.none ? '–' : noTop ? ['🏆', '🥈', '🥉'][rank - 1] : String(rank));
      if (noTop) no.title = 'Hạng ' + rank;
      row.appendChild(no);
      if (mode === 'sv') {
        row.dataset.code = x.code;
        var av = el('div', 'rk-av'); if (x.img) { var im = el('img'); im.src = x.img; av.appendChild(im); } row.appendChild(av);
        var who = el('div', 'rk-who'); who.appendChild(el('b', '', x.name));
        var sm = el('small', '', x.code + (x.g ? ' · ' + x.g : '')); who.appendChild(sm);
        if (x.c) row.style.setProperty('--grp-c', x.c);
        row.appendChild(who);
      } else {
        if (x.c) row.style.setProperty('--grp-c', x.c);
        var who2 = el('div', 'rk-who'); who2.appendChild(el('b', '', x.name));
        who2.appendChild(el('small', '', x.mem.map(function (m) { return m.name.split(' ').pop(); }).join(', ')));
        row.appendChild(who2);
      }
      var nums = el('div', 'rk-nums');
      var src = mode === 'sv' ? x : x.avg;
      [['sp', 'Cộng'], ['sn', 'Trừ'], ['net', 'Tổng'], ['asm', 'ASM']].forEach(function (k) {
        var c = el('div', 'rk-n rk-' + k[0] + (k[0] === by ? ' is-by' : ''));
        c.appendChild(el('span', '', k[1] + (mode === 'grp' ? ' TB' : ''))); c.appendChild(el('b', '', fmt(src[k[0]], k[0])));
        nums.appendChild(c);
      });
      if (mode === 'grp') { var t = el('div', 'rk-n rk-tot'); t.appendChild(el('span', '', 'Cả nhóm')); t.appendChild(el('b', '', fmt(x.net, 'net'))); nums.appendChild(t); }
      row.appendChild(nums);
      if (mode === 'sv') {
        var bars = el('div', 'rk-items');
        x.pos.forEach(function (y) { bars.appendChild(el('span', 'p', '+' + nsFmt(y.p) + ' ' + y.t)); });
        x.neg.forEach(function (y) { bars.appendChild(el('span', 'n', '−' + nsFmt(y.p) + ' ' + y.t)); });
        if (bars.children.length) row.appendChild(bars);
      }
      body.appendChild(row);
    });
    var ab = data.filter(function (x) { return x.absent; });
    if (ab.length && mode === 'sv') body.appendChild(el('div', 'rk-absent', 'Vắng thi: ' + ab.map(function (x) { return x.name; }).join(', ')));
  }
  function setupPicker() {
    var tbl = document.getElementById('checkInTable');
    var bar = document.querySelector('.content-header-big .main-action') || document.querySelector('.main-action');
    if (!tbl || !bar || document.getElementById('e360x-pick-btn')) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'e360x-pick-btn'; btn.className = 'btn e360x-pick-btn';
    btn.innerHTML = '<svg class="e360x-pk-ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg> Quay chọn SV';
    btn.title = 'Quay ngẫu nhiên chọn sinh viên';
    bar.appendChild(btn);
    btn.addEventListener('click', openPicker);
  }
  function pickStudents() {
    var out = [];
    document.querySelectorAll('#checkInTable > tbody > tr').forEach(function (tr) {
      var c = tr.children; if (!c || c.length < 5) return;
      var code = ((c[2].textContent || '').match(/[A-Za-z]{2}\d{3,}/) || [''])[0];
      var pc = ((c[2].textContent || '').match(/USB\s*:?\s*0*(\d+)/i) || [])[1] || '';
      var name = (c[3].innerText || '').trim().replace(/\s+/g, ' ');
      if (!name) return;
      var img = tr.querySelector('.imgAvatar, td:nth-child(2) img');
      var src = img && img.naturalWidth > 1 ? (img.currentSrc || img.src) : '';
      var att = tr.querySelector('.e360x-opt.is-on[data-k]:not([data-k=note]):not([data-k=clear])');
      out.push({ tr: tr, code: code, pc: pc, name: name, src: src, att: att ? att.dataset.k : '' });
      var me = out[out.length - 1]; me.asm = asmOf(tr); me.signed = grpSigned(tr); me.scored = me.asm > 0;
      // Trang có thể dựng lại cả bảng khi đang mở hộp này (dòng cũ bị gỡ khỏi trang): luôn trỏ về dòng đang có của SV đó
      (function (cur, code) {
        Object.defineProperty(me, 'tr', { enumerable: true, get: function () {
          if (!cur.isConnected) {
            var t = [].filter.call(document.querySelectorAll('#checkInTable > tbody > tr'), function (r) { return grpCode(r) === code; })[0];
            if (t) cur = t;
          }
          return cur;
        } });
      })(tr, code);
    });
    return out;
  }
  function rand(n) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
  function openPicker() {
    if (document.getElementById('e360x-pick')) return;
    grpPruneAll();   // người đứng 1 mình trong nhóm: bỏ nhóm
    var all = pickStudents(), byCode = {};
    all.forEach(function (s) { byCode[s.code] = s; });
    var sig = all.slice(0, 3).map(function (s) { return s.code; }).join(',');
    var store = {}; try { store = JSON.parse(sessionStorage.getItem('e360x-pick') || '{}'); } catch (e) {}
    if (store.sig !== sig || !store.v2) {
      // Mặc định: tick SV có mặt/đến muộn; nếu chưa ai điểm danh có mặt thì tick tất cả
      var pres = all.filter(function (s) { return s.att === 'present' || s.att === 'late'; });
      var on = pres.length ? pres : all;
      store = { v2: 1, sig: sig, list: [], order: all.map(function (s) { return s.code; }),
                off: all.filter(function (s) { return on.indexOf(s) < 0; }).map(function (s) { return s.code; }) };
    }
    // Giữ dữ liệu khớp với danh sách hiện có trên trang
    store.list = store.list.filter(function (c) { return byCode[c]; });
    store.order = store.order.filter(function (c) { return byCode[c]; });
    all.forEach(function (s) { if (store.order.indexOf(s.code) < 0) store.order.push(s.code); });
    function save() { try { sessionStorage.setItem('e360x-pick', JSON.stringify(store)); } catch (e) {} }
    var ic = '<svg class="e360x-pk-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>';
    var d = document.createElement('div'); d.id = 'e360x-pick';
    d.innerHTML =
      '<div class="pk-box">' +
        '<div class="pk-head"><b>' + ic + ' Quay chọn sinh viên</b><button type="button" class="pk-x" title="Đóng (Esc)">×</button></div>' +
        '<div class="pk-body">' +
          '<div class="pk-left">' +
            '<div class="pk-stage"><div class="pk-card"><div class="pk-ph"><img alt=""></div><div class="pk-nm">Sẵn sàng</div><div class="pk-mt">Bấm Quay hoặc phím Cách</div></div></div>' +
            '<div class="pk-acts"><button type="button" class="pk-go b1">Quay</button><button type="button" class="pk-to b2" disabled>Tới dòng SV</button></div>' +
            '<div class="pk-cnt"></div>' +
          '</div>' +
          '<div class="pk-right">' +
            '<div class="pk-sec"><div class="pk-st">Thứ tự lên thi <span class="n1"></span><button type="button" class="pk-lnk pk-reset">Xoá hết</button></div>' +
              '<ol class="pk-list pk-ord" data-l="ord"></ol></div>' +
            '<div class="pk-sec"><div class="pk-st">Danh sách quay <span class="n2"></span>' +
              '<button type="button" class="pk-lnk" data-sel="in">SV có mặt</button><button type="button" class="pk-lnk" data-sel="all">Tất cả</button><button type="button" class="pk-lnk" data-sel="none">Bỏ chọn</button><button type="button" class="pk-lnk pk-clrg" title="Xoá nhóm của tất cả SV (lưu để đồng bộ)">Xoá nhóm</button></div>' +
              '<ul class="pk-list pk-pool" data-l="pool"></ul></div>' +
            '<div class="pk-tip">Tick để cho SV vào lượt quay · Kéo ⠿ để sắp xếp · Kéo thả 1 SV vào giữa SV khác để ghép nhóm</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);
    var card = d.querySelector('.pk-card'), img = d.querySelector('.pk-ph img'), nm = d.querySelector('.pk-nm'), mt = d.querySelector('.pk-mt');
    var cnt = d.querySelector('.pk-cnt'), go = d.querySelector('.pk-go'), to = d.querySelector('.pk-to');
    var ordEl = d.querySelector('.pk-ord'), poolEl = d.querySelector('.pk-pool');
    var spinning = false, chosen = null, ph = d.querySelector('.pk-ph');
    function inOrder(c) { return store.list.indexOf(c) >= 0; }
    function gOf(s) { return (s && s.tr.dataset.e360xGrp || '').trim(); }
    function pool() {
      return store.order.filter(function (c) { return !inOrder(c) && store.off.indexOf(c) < 0; }).map(function (c) { return byCode[c]; });
    }
    // Lượt quay theo nhóm: SV cùng nhóm là 1 lượt (lên cùng nhau), SV chưa có nhóm là 1 lượt riêng
    function units() {
      var out = [], at = {};
      pool().forEach(function (s) {
        var g = gOf(s);
        if (!g) { out.push({ g: '', m: [s] }); return; }
        if (at[g] === undefined) { at[g] = out.length; out.push({ g: g, m: [] }); }
        out[at[g]].m.push(s);
      });
      return out;
    }
    // Xếp SV cùng nhóm liền nhau (giữ vị trí của người đầu tiên trong nhóm)
    function cluster(codes) {
      var out = [], done = {};
      codes.forEach(function (c) {
        if (done[c]) return;
        var g = gOf(byCode[c]);
        if (!g) { out.push(c); done[c] = 1; return; }
        codes.forEach(function (x) { if (!done[x] && gOf(byCode[x]) === g) { out.push(x); done[x] = 1; } });
      });
      return out;
    }
    function show(u, final) {
      var m = u.m || [u];
      ph.querySelectorAll('img.pk-x2').forEach(function (x) { x.remove(); });
      card.classList.toggle('is-grp', m.length > 1);
      if (m[0].src) { img.src = m[0].src; card.classList.remove('no-img'); } else { img.removeAttribute('src'); card.classList.add('no-img'); }
      m.slice(1).forEach(function (s) { var x = document.createElement('img'); x.className = 'pk-x2'; x.alt = ''; if (s.src) x.src = s.src; ph.appendChild(x); });
      nm.textContent = m.map(function (s) { return s.name; }).join(' · ');
      mt.textContent = (u.g ? u.g + ' · ' : '') + m.map(function (s) { return (s.pc ? 'Máy ' + s.pc : s.code); }).join(', ');
      card.classList.toggle('is-final', !!final);
    }
    function item(s, ord, i) {
      var li = document.createElement('li'); li.className = 'pk-it'; li.dataset.c = s.code;
      if (chosen && (chosen.m || [chosen]).some(function (x) { return x.code === s.code; })) li.classList.add('is-new');
      var sp = document.createElement('span'); sp.className = 'pk-gh is-sp'; li.appendChild(sp);   // chỗ cho nút kéo cả nhóm (giữ thẳng hàng)
      var h = document.createElement('span'); h.className = 'pk-h'; h.textContent = '⠿'; h.title = 'Kéo để sắp xếp';
      li.appendChild(h);
      if (ord) { var no = document.createElement('b'); no.className = 'pk-no'; no.textContent = i + 1; li.appendChild(no); }
      else {
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = store.off.indexOf(s.code) < 0; cb.title = 'Cho vào lượt quay';
        cb.addEventListener('change', function () {
          var k = store.off.indexOf(s.code);
          if (cb.checked && k >= 0) store.off.splice(k, 1); else if (!cb.checked && k < 0) store.off.push(s.code);
          save(); li.classList.toggle('is-off', !cb.checked); counts();
        });
        li.appendChild(cb); li.classList.toggle('is-off', !cb.checked);
      }
      // Ô tròn trạng thái (giống dãy số máy): màu = điểm danh, viền vàng = có điểm, viền tím = đã ký
      var dot = document.createElement('i'); dot.className = 'pk-dot is-' + (s.att || 'none') + (s.scored ? ' is-score' : '') + (s.signed ? ' is-sign' : '');
      dot.title = ({ present: 'Có mặt', late: 'Muộn', absent: 'Vắng' }[s.att] || 'Chưa điểm danh') + (s.scored ? ' · Có điểm' : '') + (s.signed ? ' · Đã ký' : '');
      li.appendChild(dot);
      var av = document.createElement('span'); av.className = 'pk-av';
      if (s.src) av.style.backgroundImage = 'url("' + s.src + '")';
      li.appendChild(av);
      var t = document.createElement('span'); t.className = 'pk-tx';
      t.innerHTML = '<span class="a"></span><span class="b"></span>';
      t.firstChild.textContent = s.name;
      t.lastChild.textContent = (s.pc ? 'Máy ' + s.pc + ' · ' : '') + s.code;
      li.appendChild(t);
      // Điểm ASM: chữ thường, giữa dòng (trạng thái ký đã có ở ô tròn)
      var ea = document.createElement('span'); ea.className = 'pk-asm' + (s.scored ? '' : ' is-na'); ea.textContent = s.scored ? String(Math.round(s.asm * 10) / 10) : 'N/A'; ea.title = 'Điểm ASM';
      li.appendChild(ea);
      var gn = gOf(s);
      if (gn) {
        var gp = document.createElement('i'); gp.className = 'pk-gp'; gp.textContent = gn;
        var gx = document.createElement('b'); gx.className = 'pk-gx'; gx.textContent = '×'; gx.title = 'Bỏ ' + s.name + ' khỏi ' + gn;
        gx.addEventListener('click', function (e) { e.stopPropagation(); if (grpAssign(s.tr, '')) { flashTip(s.name + ' đã ra khỏi ' + gn); save(); render(); } });
        gp.appendChild(gx);
        var gc = s.tr.style.getPropertyValue('--grp-c'); if (gc) { gp.style.setProperty('--grp-c', gc); li.style.setProperty('--grp-c', gc); }
        li.appendChild(gp); li.classList.add('in-grp'); li.dataset.g = gn;
      }
      if (s.att === 'absent') { var ab = document.createElement('i'); ab.className = 'pk-ab'; ab.textContent = 'Vắng'; li.appendChild(ab); }
      var g = document.createElement('button'); g.type = 'button'; g.className = 'pk-go1'; g.title = 'Tới dòng SV'; g.textContent = '↗';
      g.addEventListener('click', function () { goRow(s); });
      li.appendChild(g);
      if (ord) {
        var rm = document.createElement('button'); rm.type = 'button'; rm.className = 'pk-rm'; rm.title = 'Bỏ khỏi thứ tự (trả về danh sách quay)'; rm.textContent = '×';
        rm.addEventListener('click', function () { store.list.splice(store.list.indexOf(s.code), 1); save(); render(); });
        li.appendChild(rm);
      }
      bindDrag(li, h);
      return li;
    }
    function counts() {
      var n = pool().length;
      d.querySelector('.n1').textContent = '(' + store.list.length + ')';
      d.querySelector('.n2').textContent = '(' + n + '/' + (all.length - store.list.length) + ' được tick)';
      var un = units().length;
      cnt.textContent = n + ' SV trong lượt quay' + (un !== n ? ' · ' + un + ' lượt (theo nhóm)' : '');
      go.disabled = spinning || !n;
      if (!n && !spinning && !chosen) { nm.textContent = 'Không còn SV để quay'; mt.textContent = 'Tick thêm SV ở danh sách bên phải'; card.classList.remove('is-final'); }
    }
    function render() {
      ordEl.innerHTML = ''; poolEl.innerHTML = '';
      store.list = cluster(store.list);
      store.list.forEach(function (c, i) { ordEl.appendChild(item(byCode[c], true, i)); });
      if (!store.list.length) { var e = document.createElement('li'); e.className = 'pk-empty'; e.textContent = 'Chưa có ai. Bấm Quay, hoặc kéo SV từ dưới lên đây.'; ordEl.appendChild(e); }
      store.order = cluster(store.order);
      store.order.forEach(function (c) { if (!inOrder(c)) poolEl.appendChild(item(byCode[c], false)); });
      [ordEl, poolEl].forEach(function (ul) {
        var its = ul.querySelectorAll('.pk-it');
        its.forEach(function (li, i) {
          var g = li.dataset.g; if (!g) return;
          var top = !(its[i - 1] && its[i - 1].dataset.g === g);
          li.classList.toggle('g-top', top);
          li.classList.toggle('g-bot', !(its[i + 1] && its[i + 1].dataset.g === g));
          if (top && its[i + 1] && its[i + 1].dataset.g === g) {   // nhóm từ 2 người: nút kéo cả nhóm
            var gh = document.createElement('span'); gh.className = 'pk-gh'; gh.textContent = '⇅'; gh.title = 'Kéo cả ' + g + ' để xếp thứ tự';
            li.replaceChild(gh, li.querySelector('.pk-gh.is-sp'));
            gh.addEventListener('mousedown', function () { li.draggable = true; li.dataset.gdrag = '1'; });
          }
        });
      });
      counts();
    }
    // Kéo thả: sắp xếp trong từng danh sách và kéo qua lại giữa 2 danh sách
    var drag = null, joinCand = null, joinT = 0, joinX = 0, joinY = 0, moveT = 0, joinReady = null;
    function bindDrag(li, handle) {
      handle.addEventListener('mousedown', function () { li.draggable = true; delete li.dataset.gdrag; });
      li.addEventListener('dragstart', function (e) {
        drag = li; joinCand = null; joinReady = null; li.classList.add('is-drag');
        if (li.dataset.gdrag) d.querySelectorAll('.pk-it[data-g="' + li.dataset.g.replace(/"/g, '\\"') + '"]').forEach(function (x) { x.classList.add('is-drag', 'is-gdrag'); });
        e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', li.dataset.c); } catch (x) {}
      });
      li.addEventListener('dragend', function (ev) {
        li.draggable = false; li.classList.remove('is-drag');
        if (!drag) return; drag = null;
        if (li.dataset.gdrag) {   // kéo cả nhóm: các thành viên còn lại theo ngay sau người đầu
          delete li.dataset.gdrag;
          var after = li;
          d.querySelectorAll('.pk-it.is-gdrag').forEach(function (x) { x.classList.remove('is-drag', 'is-gdrag'); if (x !== li) { after.parentNode.insertBefore(x, after.nextSibling); after = x; } });
          d.querySelectorAll('.pk-it.is-join').forEach(function (x) { x.classList.remove('is-join'); });
          commit(); return;
        }
        var jt = joinReady; joinReady = null;
        dbg({ ev: 'dragend', src: li.dataset.c, gs: li.dataset.g || '', jt: jt ? jt.dataset.c : '', gjt: jt ? (jt.dataset.g || '') : '', x: ev.clientX, y: ev.clientY, state: dbgState() });
        d.querySelectorAll('.pk-it.is-join').forEach(function (x) { x.classList.remove('is-join'); });
        if (jt && (jt === li || !jt.isConnected)) jt = null;
        if (jt) { var jr = jt.getBoundingClientRect(); if (ev.clientX < jr.left || ev.clientX > jr.right || ev.clientY < jr.top || ev.clientY > jr.bottom) { jt.classList.remove('is-join'); jt = null; } }
        if (jt) { commit.skip = true; joinGroup(li.dataset.c, jt.dataset.c); }
        else if (li.dataset.g) {   // kéo 1 người ra xa nhóm (không còn đứng cạnh thành viên nào) -> ra khỏi nhóm
          var g0 = li.dataset.g, pv = li.previousElementSibling, nx = li.nextElementSibling;
          if (!(pv && pv.dataset.g === g0) && !(nx && nx.dataset.g === g0)) {
            var s0 = byCode[li.dataset.c];
            if (s0 && grpAssign(s0.tr, '')) flashTip(s0.name + ' đã ra khỏi ' + g0);
          }
        }
        commit();
      });
    }
    [ordEl, poolEl].forEach(function (ul) {
      ul.addEventListener('dragover', function (e) {
        if (!drag) return; e.preventDefault();
        var emp = ul.querySelector('.pk-empty'); if (emp) emp.remove();
        var items = [].slice.call(ul.querySelectorAll('.pk-it:not(.is-drag)')), before = null, join = null;
        for (var i = 0; i < items.length; i++) {
          var r = items[i].getBoundingClientRect();
          // Thả vào giữa 1 SV (và lệch sang phải phần tay kéo) -> ghép nhóm với SV đó
          if (items[i].classList.contains('is-gdrag')) continue;
          if (!drag.dataset.gdrag && !(drag.dataset.g && items[i].dataset.g === drag.dataset.g) && e.clientY > r.top + r.height * 0.32 && e.clientY < r.bottom - r.height * 0.32 && e.clientX > r.left + 60) { join = items[i]; break; }
          if (e.clientY < r.top + r.height / 2) { before = items[i]; break; }
        }
        // Chỉ ghép nhóm khi giữ chuột trên SV đó ~0,6 giây (lướt qua khi đang xếp thứ tự thì không ghép)
        // phải giữ yên chuột (không di chuyển >6px) ~0,6 giây trên cùng 1 SV mới ghép
        if (join !== joinCand || Math.abs(e.clientX - joinX) > 6 || Math.abs(e.clientY - joinY) > 6) { joinCand = join; joinT = Date.now(); joinX = e.clientX; joinY = e.clientY; }
        var joinOn = join && Date.now() - joinT > 600;
        d.querySelectorAll('.pk-it.is-join').forEach(function (x) { if (x !== join || !joinOn) x.classList.remove('is-join'); });
        joinReady = joinOn ? join : null;   // đích ghép chỉ tính khi đã giữ đủ lâu ĐÚNG trên SV đó
        if (join) { if (joinOn) join.classList.add('is-join'); return; }
        // Thả vào GIỮA một nhóm khác thì dính về mép nhóm đó (trước thành viên đầu / sau thành viên cuối), không chen vào giữa nhóm
        if (before && before.dataset.g) {
          var bi = items.indexOf(before), pv = items[bi - 1], G = before.dataset.g;
          if (pv && pv.dataset.g === G && drag.dataset.g !== G) {
            var f = bi, l = bi; while (items[f - 1] && items[f - 1].dataset.g === G) f--; while (items[l + 1] && items[l + 1].dataset.g === G) l++;
            var gt = items[f].getBoundingClientRect().top, gb = items[l].getBoundingClientRect().bottom;
            before = e.clientY < (gt + gb) / 2 ? items[f] : (items[l + 1] || null);
          }
        }
        if (Date.now() - moveT < 90) return;   // chống rung khi vừa đổi chỗ
        if (before ? drag.nextSibling !== before : ul.lastElementChild !== drag) {
          moveT = Date.now();
          flip(ul, function () { if (before) ul.insertBefore(drag, before); else ul.appendChild(drag); });
        }
      });
      ul.addEventListener('dragleave', function (e) {
        var ur = ul.getBoundingClientRect();   // relatedTarget không đáng tin: chỉ xoá khi con trỏ thật sự ra ngoài danh sách
        if (e.clientX >= ur.left && e.clientX <= ur.right && e.clientY >= ur.top && e.clientY <= ur.bottom) return;
        joinCand = null; joinReady = null; d.querySelectorAll('.pk-it.is-join').forEach(function (x) { x.classList.remove('is-join'); });
      });
      ul.addEventListener('drop', function (e) { e.preventDefault(); });
    });
    // Đổi chỗ mượt: các dòng trượt về vị trí mới thay vì nhảy
    function flip(ul, fn) {
      var its = [].slice.call(ul.querySelectorAll('.pk-it')), t0 = new Map();
      its.forEach(function (x) { t0.set(x, x.getBoundingClientRect().top); });
      fn();
      its.forEach(function (x) {
        if (x === drag || x.classList.contains('is-gdrag')) return;
        var dy = t0.get(x) - x.getBoundingClientRect().top; if (!dy) return;
        x.style.transition = 'none'; x.style.transform = 'translateY(' + dy + 'px)';
        requestAnimationFrame(function () { requestAnimationFrame(function () { x.style.transition = 'transform .14s ease'; x.style.transform = ''; setTimeout(function () { x.style.transition = ''; }, 180); }); });
      });
    }
    // Ghép SV a vào nhóm của SV b; b chưa có nhóm thì tạo nhóm mới "Nhóm N" cho cả 2
    function dbg(o) {
      try {
        var L = JSON.parse(localStorage.getItem('e360x-dbg') || '[]'); o.at = new Date().toISOString().slice(11, 23); L.push(o);
        localStorage.setItem('e360x-dbg', JSON.stringify(L.slice(-40)));
      } catch (x) { }
    }
    function dbgState() { return all.map(function (s) { return s.code + ':' + (gOf(s) || '-'); }).join(' '); }
    function joinGroup(a, b) {
      var sa = byCode[a], sb = byCode[b]; if (!sa || !sb || a === b) return;
      var g = gOf(sb) || grpNextName();
      dbg({ ev: 'join', a: a, b: b, ga: gOf(sa), gb: gOf(sb), g: g, before: dbgState() });
      setTimeout(function () { dbg({ ev: 'join+1s', g: g, state: dbgState() }); }, 1000);
      setTimeout(function () { dbg({ ev: 'join+6s', g: g, state: dbgState() }); }, 6000);
      if (!gOf(sb) && !grpAssign(sb.tr, g)) { flashTip('GT1 đã chia nhóm cho ' + sb.name); return; }
      if (!grpAssign(sa.tr, g)) { flashTip('GT1 đã chia nhóm cho ' + sa.name); return; }
      // Người được kéo vào đứng ngay sau thành viên cuối của nhóm, cùng danh sách với nhóm
      [store.list, store.order].forEach(function (arr) { var k = arr.indexOf(a); if (k >= 0) arr.splice(k, 1); });
      var tgt = inOrder(b) ? store.list : store.order, last = tgt.indexOf(b);
      tgt.forEach(function (c, i) { if (gOf(byCode[c]) === g) last = i; });
      tgt.splice(last + 1, 0, a);
      if (tgt === store.order) { var k2 = store.off.indexOf(a); if (k2 >= 0) store.off.splice(k2, 1); }
      flashTip(sa.name + ' → ' + g);
    }
    function flashTip(t) {
      var tp = d.querySelector('.pk-tip'); if (!tp.dataset.o) tp.dataset.o = tp.textContent;
      tp.textContent = t; tp.classList.add('is-msg');
      clearTimeout(flashTip.t); flashTip.t = setTimeout(function () { tp.textContent = tp.dataset.o; tp.classList.remove('is-msg'); }, 2500);
    }
    function applyMain() { grpUserT = Date.now(); grpSchedule(true); }
    function commit() {
      applyMain();
      if (commit.skip) { commit.skip = false; save(); render(); return; }   // vừa ghép nhóm: thứ tự đã sửa trong joinGroup
      store.list = [].map.call(ordEl.querySelectorAll('.pk-it'), function (li) { return li.dataset.c; });
      var poolCodes = [].map.call(poolEl.querySelectorAll('.pk-it'), function (li) { return li.dataset.c; });
      store.order = poolCodes.concat(store.order.filter(function (c) { return poolCodes.indexOf(c) < 0; }));
      save(); render();
    }
    function spin() {
      var p = units(); if (spinning || !p.length) return;
      spinning = true; chosen = null; to.disabled = true; counts();
      var win = p[rand(p.length)];
      var steps = 26 + rand(8), i = 0, k = rand(p.length);
      card.classList.add('is-spin');
      (function step() {
        i++;
        if (i >= steps) {
          card.classList.remove('is-spin');
          show(win, true); chosen = win; spinning = false;
          win.m.forEach(function (s) { store.list.push(s.code); }); save(); render();
          to.disabled = false; go.textContent = 'Quay tiếp';
          var ni = ordEl.querySelector('.is-new'); if (ni) ni.scrollIntoView({ block: 'nearest' });
          return;
        }
        k = (k + 1 + rand(Math.max(1, p.length - 1))) % p.length;
        if (p.length > 1 && p[k] === win && i > steps - 3) k = (k + 1) % p.length;
        show(p[k], false);
        setTimeout(step, 45 + Math.pow(i / steps, 3) * 380);
      })();
    }
    function goRow(s) { close(); s.tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); flashRowAfterScroll(s.tr); }
    function close() { document.removeEventListener('keydown', onKey, true); d.remove(); applyMain(); }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
      else if (e.key === ' ' && !(e.target && /INPUT|BUTTON/.test(e.target.tagName))) { e.preventDefault(); e.stopImmediatePropagation(); spin(); }
    }
    document.addEventListener('keydown', onKey, true);
    d.addEventListener('mousedown', function (e) { if (e.target === d) close(); });
    d.querySelector('.pk-x').addEventListener('click', close);
    go.addEventListener('click', spin);
    to.addEventListener('click', function () { if (chosen) goRow(chosen.m ? chosen.m[0] : chosen); });
    d.querySelector('.pk-reset').addEventListener('click', function () { store.list = []; chosen = null; save(); render(); });
    d.querySelector('.pk-clrg').addEventListener('click', function () {
      var has = all.filter(function (s) { return gOf(s); });
      if (!has.length) { flashTip('Chưa có SV nào có nhóm'); return; }
      if (!confirm('Xoá nhóm của ' + has.length + ' SV? Thay đổi sẽ được lưu để đồng bộ với GT kia.')) return;
      has.forEach(function (s, i) { setTimeout(function () { grpAssign(s.tr, ''); if (i === has.length - 1) { save(); render(); } }, i * 250); });   // lưu lần lượt, tránh dồn yêu cầu
      flashTip('Đang xoá nhóm của ' + has.length + ' SV…');
    });
    d.querySelectorAll('[data-sel]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.dataset.sel;
        store.off = all.filter(function (s) {
          if (m === 'all') return false;
          if (m === 'none') return true;
          return !(s.att === 'present' || s.att === 'late');
        }).map(function (s) { return s.code; });
        save(); render();
      });
    });
    render();
  }

  // Chân trang: cạnh "Version 1.0" của trang, ghi thêm phiên bản tiện ích đang chạy
  function showExtVersion() {
    var f = document.querySelector('.main-footer .pull-right');
    if (!f || f.querySelector('.e360x-ver')) return;
    var v = ''; try { v = chrome.runtime.getManifest().version; } catch (e) {}
    if (!v) return;
    var s = document.createElement('span'); s.className = 'e360x-ver';
    s.textContent = ' · Giao diện gọn v' + v;
    f.appendChild(s);
  }

  // Mã cho trang nhập điểm (sssID): lấy từ nút Nhập điểm; nếu đã ẩn (SV đã ký) thì lấy từ nút điểm danh (cùng mã)
  function rowScoreId(tr) {
    var el = tr && tr.querySelector('[onclick*="InputScore("], [onclick*="ChooseAnswerCheckIn("], [onclick*="RefreshSign("], [onclick*="SaveCheckOutContent("]');
    var m = el && (el.getAttribute('onclick') || '').match(/\(\s*['"]?(\d+)/);
    return m ? m[1] : '';
  }
  function hookInputScore() {
    // Bắt ở pha capture để chặn onclick gốc (window.open sang tab mới)
    document.addEventListener('click', function (e) {
      if (!isOn() || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      var el = e.target.closest && e.target.closest('[onclick*="InputScore("]');
      var m = el && (el.getAttribute('onclick') || '').match(/InputScore\(\s*['"]?([\w-]+)/);
      var tr = el && el.closest('tr');
      // Bấm vào ô Họ tên SV cũng mở nhập điểm của SV đó
      if (!m && e.target.closest) {
        var nameTd = e.target.closest('#checkInTable > tbody > tr > td:nth-child(4)');
        if (nameTd) { tr = nameTd.parentNode; m = [0, rowScoreId(tr)]; }
      }
      if (!m || !m[1]) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openPanel(m[1], tr);
    }, true);
    // Đúp chuột vào chỗ trống trong dòng SV -> mở nhập điểm
    document.addEventListener('dblclick', function (e) {
      if (!isOn() || !e.target.closest) return;
      var tr = e.target.closest('#checkInTable > tbody > tr');
      if (!tr || e.target.closest('input, textarea, select, button, a, label, .e360x-opt, i.fa, [onclick]')) return;
      var id = rowScoreId(tr);
      if (!id) return;
      var sel = window.getSelection && window.getSelection(); if (sel) sel.removeAllRanges();
      openPanel(id, tr);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });
    // Trang nhập điểm trong panel báo đã lưu xong và đã đóng hết thông báo -> đóng panel
    window.addEventListener('message', function (e) {
      if (e.origin === location.origin && e.data && e.data.type === 'e360x-score-saved') closePanel();
    });
  }

  // ===== Trang Nhập điểm: phím tắt =====
  //  Alt+Enter: bấm "Lưu điểm" (SaveAllScore của trang)
  //  Enter: bấm nút chính của hộp thông báo đang mở (Xác nhận / Đóng); Esc: Hủy/Đóng
  //  Lưu thành công + đóng hết thông báo -> báo trang cha đóng panel
  function visibleModals() {
    return Array.prototype.filter.call(document.querySelectorAll('.modal'), function (m) {
      return m.classList.contains('in') || (m.style.display && m.style.display !== 'none' && m.offsetParent !== null);
    });
  }
  function setupScoreHotkeys() {
    var savedOk = false;
    function maybeFinish() {
      setTimeout(function () {
        if (savedOk && !visibleModals().length) {
          savedOk = false;
          if (EMBED) window.parent.postMessage({ type: 'e360x-score-saved' }, location.origin);
        }
      }, 400);
    }
    // Ghi nhận khi hộp "thành công" được đóng (bằng Enter hay chuột đều được)
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.modal [data-role=ok], .modal [data-role=close], .modal [data-dismiss=modal]');
      if (!b) return;
      var m = b.closest('.modal');
      if (m && /thành công/i.test(m.textContent || '')) savedOk = true;
      maybeFinish();
    }, true);
    // Nhập ô điểm đầu tiên rồi nhấn Tab: các ô điểm còn lại (đang trống hoặc do lần chép trước điền) nhận cùng điểm đó
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey) return;
      var ins = [].slice.call(document.querySelectorAll('.score-input'));
      if (ins.length < 2 || e.target !== ins[0]) return;
      var v = String(ins[0].value || '').trim(); if (!v) return;
      var rest = ins.slice(1).filter(function (x) { return !x.disabled && !x.readOnly; });
      var vals = rest.map(function (x) { return String(x.value || '').trim(); });
      // các ô còn lại đồng đều (cùng 1 điểm cũ / trống / do lần chép trước) -> ghi đè; nếu đã có điểm khác nhau từng ô thì giữ nguyên
      var f0 = vals.filter(Boolean)[0]; var uni = vals.every(function (c, i) { return !c || c === f0 || rest[i].dataset.e360xAuto === c; });
      rest.forEach(function (x) {
        var cur = String(x.value || '').trim();
        if (!uni && cur && x.dataset.e360xAuto !== cur) return;
        if (cur === v) return;
        x.value = v; x.dataset.e360xAuto = v;
        ['input', 'keyup', 'change'].forEach(function (t) { x.dispatchEvent(new Event(t, { bubbles: true })); });
      });
    }, true);
    window.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || visibleModals().length) return; // hộp thông báo: setupModalKeys lo
      if (e.altKey && !e.ctrlKey && !e.shiftKey) {
        var save = document.querySelector('[onclick*="SaveAllScore"]');
        if (save) {
          e.preventDefault(); e.stopImmediatePropagation();
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          save.click();
        }
      }
    }, true);
  }

  // ===== Trang CheckIn: dãy số máy kiểu Dock macOS + popup ảnh/tên/điểm SV =====
  // Dãy số máy: màu nền = điểm danh (xanh có mặt / cam muộn / đỏ vắng / xám chưa), vòng trong cam = đã có điểm, vòng ngoài tím = đã ký
  function dockMarks() {
    var box = document.getElementById('number-pc-container'); if (!box) return;
    box.querySelectorAll('a.circle').forEach(function (a) {
      var n = parseInt((a.getAttribute('data-no') || a.textContent).trim(), 10);
      var tr = isNaN(n) ? null : rowForPc(n);
      var att = '', sc = false, sg = false, tip = [];
      if (tr) {
        att = tr.classList.contains('e360x-absent') ? 'absent' : tr.classList.contains('e360x-late') ? 'late'
          : tr.querySelector('.e360x-opt.is-on[data-k=present]') ? 'present' : '';
        sc = grpScore(tr); sg = grpSigned(tr);
        tip.push(att === 'present' ? 'Có mặt' : att === 'late' ? 'Đến muộn' : att === 'absent' ? 'Vắng mặt' : 'Chưa điểm danh');
        tip.push(sg ? 'Đã ký' : sc ? 'Đã có điểm' : 'Chưa có điểm');
      }
      if (a.dataset.e360xAtt !== att) a.dataset.e360xAtt = att;
      // Dãy máy (trang cập nhật ~10 giây) đã báo ký mà ô "Ký:" của dòng còn N/A -> bấm 🔄 Ký của dòng đó để lấy ngay (chỉ đọc)
      if (tr && !sg) {
        var km = (a.getAttribute('data-title') || '').match(/Ký\s*(\d+)\s*\//);
        if (km && +km[1] > 0) {
          var rs = tr.querySelector('[onclick*="RefreshSign("]'), now = Date.now();
          if (rs && now - (+tr.dataset.e360xRs || 0) > 20000) { tr.dataset.e360xRs = now; rs.click(); }
        }
      }
      a.classList.toggle('e360x-sc', sc && !sg);
      a.classList.toggle('e360x-sg', sg);
      setA(a, 'aria-label', 'Máy ' + n + (tip.length ? ': ' + tip.join(', ') : ''));
      // Hiện tên (chữ cuối của họ tên) thay cho số máy; nhóm + màu nhóm để vẽ đường nối
      var nm = '', g = '', gc = '';
      if (tr) {
        var full = ((tr.children[3] && tr.children[3].innerText) || '').trim().split('\n')[0].trim();
        nm = full.split(/\s+/).pop() || '';
        g = (tr.dataset.e360xGrp || '').trim(); gc = g ? tr.style.getPropertyValue('--grp-c') : '';
      }
      if ((a.dataset.e360xNm || '') !== nm) { if (nm) a.dataset.e360xNm = nm; else delete a.dataset.e360xNm; }
      if ((a.dataset.e360xG || '') !== g) { if (g) a.dataset.e360xG = g; else delete a.dataset.e360xG; }
      if (a.style.getPropertyValue('--grp-c') !== gc) { if (gc) a.style.setProperty('--grp-c', gc); else a.style.removeProperty('--grp-c'); }
    });
    dockOrder(box);
    dockLinks();
    mineApply(); rowFilter();
  }
  // Thứ tự ô trên dãy máy = thứ tự dòng đang xếp ở bảng (SV cùng nhóm đứng cạnh nhau); chỉ dời khi thứ tự khác
  function dockOrder(box) {
    var rows = [].slice.call(document.querySelectorAll('#checkInTable > tbody > tr'));
    var cs = [].slice.call(box.querySelectorAll('a.circle'));
    if (cs.length < 2) return;
    var key = cs.map(function (a, i) {
      var n = parseInt((a.getAttribute('data-no') || a.textContent).trim(), 10), tr = isNaN(n) ? null : rowForPc(n), k = tr ? rows.indexOf(tr) : -1;
      return { a: a, k: k < 0 ? 1e6 + (isNaN(n) ? i : n) : k };
    });
    var sorted = key.slice().sort(function (x, y) { return x.k - y.k; });
    if (sorted.every(function (x, i) { return x.a === cs[i]; })) return;
    sorted.forEach(function (x) { box.appendChild(x.a); });
  }
  // Đường nối các thành viên cùng nhóm ở dưới dãy tên + tên nhóm ở giữa đường nối
  function dockLinks() {
    var box = document.getElementById('number-pc-container'); if (!box || !box.parentElement) return;
    var host = box.parentElement, svg = document.getElementById('e360x-dock-links');
    var NS = 'http://www.w3.org/2000/svg';
    if (!svg) {
      svg = document.createElementNS(NS, 'svg'); svg.id = 'e360x-dock-links';
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.appendChild(svg);
    }
    var groups = {}, order = [];
    box.querySelectorAll('a.circle[data-e360x-g]').forEach(function (a) {
      var g = a.dataset.e360xG; if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(a);
    });
    var hr = host.getBoundingClientRect(), parts = [], key = [];
    order.forEach(function (g) {
      var m = groups[g]; if (m.length < 2) return;
      var pts = m.map(function (a) {
        // vị trí gốc (bỏ qua hiệu ứng phóng to của Dock)
        var x = a.offsetLeft + a.offsetWidth / 2, y = a.offsetTop + a.offsetHeight;
        var el = a.offsetParent, bx = 0, by = 0;
        if (el) { var r = el.getBoundingClientRect(); bx = r.left - hr.left + el.clientLeft; by = r.top - hr.top + el.clientTop; }
        return [Math.round(x + bx), Math.round(y + by)];
      });
      key.push(g + ':' + pts.join(';'));
      parts.push({ g: g, c: m[0].style.getPropertyValue('--grp-c') || '#8e8e93', p: pts });
    });
    var k = key.join('|') + '#' + Math.round(hr.width);
    if (svg.dataset.k === k) return;
    svg.dataset.k = k;
    svg.setAttribute('width', Math.round(hr.width)); svg.setAttribute('height', Math.round(hr.height));
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    box.classList.toggle('e360x-haslinks', parts.length > 0);
    // Mỗi nhóm 1 "tầng": thả đường dọc từ từng thành viên xuống rồi nối ngang (kiểu ngoặc). Nhóm có khoảng chồng nhau nằm khác tầng -> không đè tên
    parts.sort(function (a, b) { return (a.p[a.p.length - 1][0] - a.p[0][0]) - (b.p[b.p.length - 1][0] - b.p[0][0]); });
    var lv = [], GAP = 12, TOP = 9, labels = [];
    parts.forEach(function (o) {
      var x0 = o.p[0][0] - 6, x1 = o.p[o.p.length - 1][0] + 6, L = 0;
      while (lv[L] && lv[L].some(function (r) { return !(x1 < r[0] || x0 > r[1]); })) L++;
      (lv[L] = lv[L] || []).push([x0, x1]); o.L = L;
    });
    // chỉ nới ra, không co lại (bớt nhóm không làm thanh trên thấp xuống -> bảng không nhảy); F5 tính lại
    var pb = parts.length ? TOP + lv.length * GAP + 6 : 0; box.e360xPb = Math.max(box.e360xPb || 0, pb);
    if (box.style.getPropertyValue('padding-bottom') !== box.e360xPb + 'px') box.style.setProperty('padding-bottom', box.e360xPb + 'px', 'important');
    parts.forEach(function (o) {
      var p = o.p, y = p[0][1] + TOP + o.L * GAP, r = 4, d = '';
      var gEl = document.createElementNS(NS, 'g'); gEl.setAttribute('data-g', o.g);
      var x0 = p[0][0], x1 = p[p.length - 1][0];
      p.forEach(function (q) { d += 'M' + q[0] + ' ' + (q[1] + 1) + ' V' + y + ' '; });
      d += 'M' + x0 + ' ' + y + ' H' + x1;
      var path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', o.c);
      path.setAttribute('stroke-width', '2.5'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
      gEl.appendChild(path);
      p.forEach(function (q) { var c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', q[0]); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('fill', o.c); gEl.appendChild(c); });
      // tên nhóm: đặt ở khoảng trống dài nhất giữa 2 thành viên kề nhau
      var bi = 0, bw = -1; for (var i = 1; i < p.length; i++) if (p[i][0] - p[i - 1][0] > bw) { bw = p[i][0] - p[i - 1][0]; bi = i; }
      var t = document.createElementNS(NS, 'text');
      t.setAttribute('x', Math.round((p[bi - 1][0] + p[bi][0]) / 2)); t.setAttribute('y', y); t.setAttribute('text-anchor', 'middle'); t.setAttribute('dominant-baseline', 'central');
      t.setAttribute('fill', o.c); t.textContent = o.g;
      var tg = document.createElementNS(NS, 'g'); tg.setAttribute('data-g', o.g); tg.appendChild(t); labels.push(tg);
      svg.appendChild(gEl);
    });
    labels.forEach(function (tg) { svg.appendChild(tg); });   // tên nhóm nằm trên cùng, không bị đường nhóm khác cắt
  }
  // ===== Ai đã nhập điểm: điểm mình nhập (trang Nhập điểm, chỉ đọc) so với điểm chung ở cột Nộp bài (= trung bình 2 GT) =====
  // N/A: chưa ai nhập · mình chưa nhập mà có điểm: GT kia đã nhập · điểm chung ≈ 1/2 điểm mình: GT kia chưa nhập · còn lại: cả 2 đã nhập
  var MY = {}, myQ = [], myBusy = false;
  function myParse(html) {
    var d = new DOMParser().parseFromString(html, 'text/html'), ins = d.querySelectorAll('.score-input');
    if (!ins.length) return 'x';
    var s = 0, any = false;
    [].forEach.call(ins, function (i) {
      var v = parseFloat(String(i.getAttribute('value') || '').replace(',', '.')), w = parseFloat(i.getAttribute('data-weight')) || 0;
      if (!isNaN(v)) { any = true; s += v * w / 100; }
    });
    return any ? Math.round(s * 10 + 1e-9) / 10 : null;
  }
  function myNext() {
    if (myBusy || !myQ.length) return;
    var id = myQ.shift(); myBusy = true;
    fetch('/Proctor/InputScore?sssID=' + encodeURIComponent(id), { credentials: 'include' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (h) { if (h) warmAssets(h); MY[id] = h ? myParse(h) : 'x'; }, function () { MY[id] = 'x'; })
      .then(function () { myBusy = false; mineApply(); rowFilter(); setTimeout(myNext, 150); });
  }
  function myLoad(id, force) {
    if (!id) return;
    if (force) delete MY[id]; else if (id in MY) return;
    if (myQ.indexOf(id) < 0) myQ.push(id);
    myNext();
  }
  var MS_TXT = { both: 'Đủ điểm 2 GT', me: 'GT kia chưa nhập', other: 'GT kia đã nhập · bạn chưa', none: '' };
  function mineState(tr) {
    var id = rowScoreId(tr); if (!id) return '';
    if (!(id in MY)) myLoad(id);
    var sw = tr.querySelector('[id^="scoreWrap_"]'), t = sw ? (sw.textContent || '').trim() : '';
    if (!sw) return '';   // SV đã ký: trang không còn hiện điểm chung
    var out = /N\/A/i.test(t) || !t ? NaN : parseFloat(t.replace(/^[^\d-]*/, '').replace(',', '.'));
    if (isNaN(out)) return 'none';
    var my = MY[id]; if (!(id in MY) || my === 'x') return '';
    if (my === null) return out > 0 ? 'other' : 'none';
    return Math.abs(out - my / 2) <= 0.1 ? 'me' : 'both';
  }
  function mineApply() {
    document.querySelectorAll('#checkInTable > tbody > tr').forEach(function (tr) {
      if (tr.children.length < 3) return;
      var st = mineState(tr), sw = tr.querySelector('[id^="scoreWrap_"]');
      if (tr.dataset.e360xMs !== st) { if (st) tr.dataset.e360xMs = st; else delete tr.dataset.e360xMs; }
      tr.classList.toggle('e360x-low', lowScore(tr, st));
      if (!sw) return;
      var host = sw.closest('td') || sw.parentNode, b = host.querySelector('.e360x-ms');
      var my = MY[rowScoreId(tr)], txt = MS_TXT[st] || '';
      // giữ sẵn chỗ (ô rỗng vẫn chiếm 1 dòng) -> dòng không cao/thấp khi trạng thái điểm đổi
      if (!b) { b = document.createElement('div'); b.className = 'e360x-ms'; host.appendChild(b); }
      if (!txt) { if (b.textContent) b.textContent = ''; if (b.hasAttribute('data-st')) b.removeAttribute('data-st'); return; }
      if (b.getAttribute('data-st') !== st) b.setAttribute('data-st', st);
      var full = txt + (typeof my === 'number' ? ' · bạn ' + my.toFixed(1) : '');
      if (b.textContent !== full) b.textContent = full;
    });
    lowSync();
    afUpdate();
  }
  // Điểm thấp (<5): 1 GT nhập thì ×2, đủ 2 GT thì lấy điểm chung -> tên SV (bảng + dãy máy) tô đỏ
  function lowScore(tr, st) {
    if (st !== 'me' && st !== 'other' && st !== 'both') return false;
    var sw = tr.querySelector('[id^="scoreWrap_"]'), t = sw ? (sw.textContent || '').trim() : '';
    var out = parseFloat(t.replace(/^[^\d-]*/, '').replace(',', '.'));
    if (isNaN(out) || out <= 0) return false;
    return (st === 'both' ? out : out * 2) < 5 - 1e-9;
  }
  function lowSync() {
    var box = document.getElementById('number-pc-container'); if (!box) return;
    box.querySelectorAll('a.circle').forEach(function (a) {
      var n = parseInt((a.getAttribute('data-no') || a.textContent).trim(), 10), tr = isNaN(n) ? null : rowForPc(n);
      var low = !!tr && tr.classList.contains('e360x-low');
      if (a.classList.contains('e360x-low') !== low) a.classList.toggle('e360x-low', low);
    });
  }
  // ===== Auto fill (chỉ GT2): GT1 đã nhập mà mình chưa -> điền điểm = điểm chung × 2 vào mọi cột điểm rồi lưu (qua trang Nhập điểm, bằng nút Lưu của trang) =====
  var afBusy = false;
  function amGT2() {
    var info = document.querySelector('.checkin-window-info'); if (!info || !GT || !GT.me) return false;
    var m = info.textContent.replace(/\s+/g, ' ').trim().split('|')[0].trim().split('.');
    if (m.length < 4) return false;
    var p = gtFind(m[0], m[1], m[2], m.slice(3).join('.'));
    return !!p && p[1] === GT.me;
  }
  function afTargets() {
    var out = [];
    document.querySelectorAll('#checkInTable > tbody > tr').forEach(function (tr) {
      if (tr.children.length < 3 || mineState(tr) !== 'other') return;
      var sw = tr.querySelector('[id^="scoreWrap_"]'), t = sw ? (sw.textContent || '').trim() : '';
      var v = Math.round(parseFloat(t.replace(/^[^\d-]*/, '').replace(',', '.')) * 20) / 10;
      if (v > 0 && v <= 10) out.push({ id: rowScoreId(tr), v: v, tr: tr });
    });
    return out;
  }
  function afToast(t) {
    var d = document.getElementById('e360x-aft');
    if (!t) { if (d) d.remove(); return; }
    if (!d) { d = document.createElement('div'); d.id = 'e360x-aft'; d.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99999;background:#1f6e43;color:#fff;padding:10px 16px;border-radius:10px;font-weight:600;box-shadow:0 4px 16px rgba(0,0,0,.25)'; document.body.appendChild(d); }
    d.textContent = t;
  }
  function afUpdate() {
    var o = document.getElementById('e360x-af'), g = document.getElementById('e360x-afg'); if (!o || !g) return;
    var show = amGT2(), n = show ? afTargets().length : 0;
    if (g.hidden === show) g.hidden = !show;
    var t = 'Auto fill' + (n ? ' (' + n + ' SV)' : ' (chưa có SV cần điền)');
    if (o.textContent !== t) o.textContent = t;
    if (o.disabled !== (afBusy || !n)) o.disabled = afBusy || !n;
  }
  // Chia điểm tròn cho từng cột sao cho trung bình có trọng số = đúng v (hoặc gần nhất): mỗi cột là floor(v) hoặc ceil(v)
  function afSplit(v, ws) {
    var n = ws.length, lo = Math.floor(v + 1e-9), hi = Math.ceil(v - 1e-9), tot = ws.reduce(function (a, b) { return a + b; }, 0);
    if (!tot) { ws = ws.map(function () { return 1; }); tot = n; }
    if (lo === hi || n > 16) return ws.map(function () { return Math.round(v); });
    var best = null, bm = 0;
    for (var m = 0; m < (1 << n); m++) {
      var sum = 0, dev = 0;
      for (var i = 0; i < n; i++) { var up = (m >> i) & 1; sum += (up ? hi : lo) * ws[i]; dev += up ? 0 : 0; }
      var d = sum / tot - v;
      // ưu tiên tổ hợp không thấp hơn điểm cần và cao hơn tối đa 0.2 (gần nhất); không có thì lấy gần nhất bất kể chiều
      var err = (d >= -1e-9 && d <= 0.2 + 1e-9) ? d : 1 + Math.abs(d);
      if (best === null || err < best - 1e-9) { best = err; bm = m; }
    }
    return ws.map(function (_, i) { return ((bm >> i) & 1) ? hi : lo; });
  }
  // Điền + lưu 1 SV trong iframe ẩn; resolve true/false
  function afOne(job) {
    return new Promise(function (res) {
      var f = document.createElement('iframe'), done = false, t0 = Date.now(), saved = false, clicked = false, iv = 0;
      f.name = 'e360x-auto'; f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1100px;height:800px;border:0;visibility:hidden';
      function end(ok) { if (done) return; done = true; clearInterval(iv); setTimeout(function () { f.remove(); }, 50); res(ok); }
      function vis(d) { return [].filter.call(d.querySelectorAll('.modal'), function (m) { return m.classList.contains('in') || (m.style.display && m.style.display !== 'none' && m.offsetParent !== null); }); }
      f.addEventListener('load', function () {
        var d; try { d = f.contentDocument; } catch (e) { return end(false); }
        var ins = [].filter.call(d.querySelectorAll('.score-input'), function (x) { return !x.disabled && !x.readOnly; });
        var save = d.querySelector('[onclick*="SaveAllScore"]');
        if (!ins.length || !save) return end(false);
        var vals = afSplit(job.v, ins.map(function (x) { return parseFloat(x.getAttribute('data-weight')) || 0; }));
        ins.forEach(function (x, k) {
          x.value = String(vals[k]);
          ['input', 'keyup', 'change'].forEach(function (t) { x.dispatchEvent(new f.contentWindow.Event(t, { bubbles: true })); });
        });
        if (d.activeElement && d.activeElement.blur) d.activeElement.blur();
        setTimeout(function () { clicked = true; save.click(); }, 150);
        iv = setInterval(function () {
          if (Date.now() - t0 > 20000) return end(false);
          if (!clicked) return;
          var ms = vis(d);
          if (!ms.length) { if (saved) end(true); return; }
          var txt = ms.map(function (m) { return m.textContent || ''; }).join(' ');
          var btn = ms[ms.length - 1].querySelector('[data-role=ok]') || ms[ms.length - 1].querySelector('[data-role=close], [data-dismiss=modal]');
          if (/thành công/i.test(txt)) saved = true;
          else if (/lỗi|thất bại|không thể|không hợp lệ/i.test(txt) && !/xác nhận|bạn có chắc/i.test(txt)) { if (btn) btn.click(); return end(false); }
          if (btn) btn.click();
        }, 300);
      });
      f.src = '/Proctor/InputScore?sssID=' + encodeURIComponent(job.id);
      document.body.appendChild(f);
    });
  }
  function afRun() {
    if (afBusy || !amGT2()) return;
    var jobs = afTargets(); if (!jobs.length) return;
    if (!confirm('Auto fill: điền điểm (= điểm GT1 hiện có, các cột là điểm tròn) cho ' + jobs.length + ' sinh viên GT2 chưa nhập và LƯU lên hệ thống?\nVí dụ: ' + jobs[0].v.toFixed(1) + ' điểm trung bình (cột lẻ chia thành điểm tròn).')) return;
    afBusy = true; afUpdate();
    var ok = 0, bad = 0, i = 0;
    (function next() {
      if (i >= jobs.length) {
        afBusy = false; afToast('Auto fill xong: ' + ok + ' lưu' + (bad ? ', ' + bad + ' lỗi' : '')); setTimeout(afToast, 6000);
        jobs.forEach(function (j) { myLoad(j.id, true); });
        afUpdate(); setTimeout(afUpdate, 4000); return;
      }
      var j = jobs[i++]; afToast('Auto fill: đang lưu ' + i + '/' + jobs.length + '…');
      afOne(j).then(function (r) { if (r) ok++; else bad++; setTimeout(next, 250); });
    })();
  }
  // ===== Lọc nhanh SV (thay ô lọc trạng thái của trang): có mặt/vắng, có điểm/chưa, đã ký/chưa; vẫn giữ các lựa chọn gốc (nộp bài) =====
  var FLT_KEY = 'e360x-flt';
  function rowFilter() {
    var sel = document.getElementById('e360x-flt'); if (!sel) return;
    var v = sel.value.indexOf('o:') === 0 ? '' : sel.value, n = 0, tot = 0;
    document.querySelectorAll('#checkInTable > tbody > tr').forEach(function (tr) {
      if (tr.children.length < 3) return;
      tot++;
      var abs = tr.classList.contains('e360x-absent'), pre = !abs && (tr.classList.contains('e360x-late') || !!tr.querySelector('.e360x-opt.is-on[data-k=present]'));
      var ok = !v || (v === 'present' ? pre : v === 'absent' ? abs : v === 'scored' ? grpScore(tr) : v === 'noscore' ? !grpScore(tr) && !abs
        : v === 'signed' ? grpSigned(tr) : v === 'unsigned' ? !grpSigned(tr) && !abs
        : v === 'my-yes' ? typeof MY[rowScoreId(tr)] === 'number' : v === 'my-no' ? MY[rowScoreId(tr)] === null && !abs
        : v === 'ms-both' ? tr.dataset.e360xMs === 'both' : true);
      tr.classList.toggle('e360x-fhide', !ok); if (ok) n++;
    });
    var st = v ? 'Đang lọc: ' + n + '/' + tot + ' SV' : 'Lọc sinh viên'; if (sel.title !== st) sel.title = st;
    sel.classList.toggle('is-on', !!v);
  }
  function setupStatusFilter() {
    var org = document.getElementById('CheckInStatus'); if (!org || document.getElementById('e360x-flt')) return;
    var sel = document.createElement('select'); sel.id = 'e360x-flt'; sel.className = org.className;
    var h = '<option value="">-- Tất cả --</option><optgroup label="Điểm danh"><option value="present">Có mặt</option><option value="absent">Vắng mặt</option></optgroup>' +
      '<optgroup label="Điểm"><option value="scored">Đã có điểm</option><option value="noscore">Chưa có điểm</option></optgroup>' +
      '<optgroup label="Ký"><option value="signed">Đã ký</option><option value="unsigned">Chưa ký</option></optgroup>' +
      '<optgroup label="Nhập điểm"><option value="my-yes">Tôi đã nhập điểm</option><option value="my-no">Tôi chưa nhập điểm</option><option value="ms-both">Đã full điểm (2 GT)</option></optgroup>';
    var extra = [].filter.call(org.options, function (o) { return o.value && /nộp/i.test(o.text); });
    if (extra.length) h += '<optgroup label="Nộp bài (lọc của trang)">' + extra.map(function (o) { return '<option value="o:' + escH(o.value) + '">' + escH(o.text.trim()) + '</option>'; }).join('') + '</optgroup>';
    h += '<optgroup label="Công cụ GT2" id="e360x-afg" hidden><option value="af" id="e360x-af">Auto fill</option></optgroup>';
    sel.innerHTML = h;
    org.insertAdjacentElement('afterend', sel); org.classList.add('e360x-hidden-org');
    var saved = sessionStorage.getItem(FLT_KEY) || '';
    if (org.value && [].some.call(sel.options, function (o) { return o.value === 'o:' + org.value; })) saved = 'o:' + org.value;
    if ([].some.call(sel.options, function (o) { return o.value === saved; })) sel.value = saved;
    sel.addEventListener('change', function () {
      var v = sel.value;
      if (v === 'af') { sel.value = sel.e360xPrev || ''; afRun(); return; }
      sel.e360xPrev = v; sessionStorage.setItem(FLT_KEY, v);
      var want = v.indexOf('o:') === 0 ? v.slice(2) : '';
      if (org.value !== want) { org.value = want; org.dispatchEvent(new Event('change', { bubbles: true })); }   // lọc nộp bài: để trang tự lọc như cũ
      rowFilter();
    });
    rowFilter();
  }
  function rowForPc(n) {
    var rows = document.querySelectorAll('#checkInTable > tbody > tr');
    var re = new RegExp('USB\\s*:?\\s*0*' + n + '\\b', 'i');
    for (var i = 0; i < rows.length; i++) {
      var td = rows[i].children[2];
      if (td && re.test(td.textContent)) return rows[i];
    }
    return null;
  }
  function setupDock() {
    var box = document.getElementById('number-pc-container');
    if (!box || box.dataset.e360xDock) return;
    box.dataset.e360xDock = '1';
    var peek = document.createElement('div');
    peek.id = 'e360x-peek';
    peek.innerHTML = '<div class="pk-img"><img alt=""></div><div class="pk-name"></div><div class="pk-meta"></div>';
    document.body.appendChild(peek);
    var pImg = peek.querySelector('img'), pName = peek.querySelector('.pk-name'), pMeta = peek.querySelector('.pk-meta');
    var items = [], mx = null, raf = 0, current = null;
    function collect() { items = Array.prototype.slice.call(box.querySelectorAll('a.circle')); }
    function frame() {
      raf = 0;
      if (!items.length) collect();
      var n = items.length, i;
      if (!n) return;
      // Tâm gốc từng nút (offsetLeft không bị ảnh hưởng bởi transform) -> không bị "rung" do phản hồi vòng
      var bx = box.getBoundingClientRect().left, x = mx === null ? null : mx - bx;
      var sc = new Array(n), w = items[0].offsetWidth || 34, k = -1, best = 1e9;
      for (i = 0; i < n; i++) {
        var cx = items[i].offsetLeft + items[i].offsetWidth / 2;
        var d = x === null ? 1e9 : Math.abs(x - cx);
        // hàng bị xuống dòng: chỉ phóng to nút cùng hàng với nút gần chuột nhất
        sc[i] = 1;
        if (d < best) { best = d; k = i; }
      }
      // Chuột ở vùng trống (xa các số) thì không phóng to
      if (best > w * 0.9) k = -1;
      // Nút đang rê: to hẳn; 2 nút kề bên: to hơn một chút; còn lại giữ nguyên
      if (x !== null && k >= 0) {
        sc[k] = 1.7;
        for (i = Math.max(0, k - 2); i <= Math.min(n - 1, k + 2); i++) {
          if (i === k || items[i].offsetTop !== items[k].offsetTop) continue;
          sc[i] = Math.abs(i - k) === 1 ? 1.15 : 1.05;
        }
      }
      for (i = 0; i < n; i++) {
        var shift = 0, j;
        if (k >= 0 && i !== k && items[i].offsetTop === items[k].offsetTop) {
          // đẩy các nút hai bên ra để nhường chỗ cho nút được phóng to (giống Dock)
          var dir = i < k ? -1 : 1, a = Math.min(i, k), b = Math.max(i, k);
          shift = (sc[k] - 1) * items[k].offsetWidth / 2 + (sc[i] - 1) * items[i].offsetWidth / 2;
          for (j = a + 1; j < b; j++) shift += (sc[j] - 1) * items[j].offsetWidth;
          shift *= dir;
        }
        var s = sc[i];
        var tf = (s === 1 && !shift) ? '' : 'translateX(' + shift.toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
        if ((items[i].e360xTf || '') !== tf) { items[i].e360xTf = tf; if (tf) items[i].style.setProperty('transform', tf, 'important'); else items[i].style.removeProperty('transform'); }
        var zi = i === k && x !== null ? '3' : '';
        if (items[i].style.zIndex !== zi) items[i].style.zIndex = zi;
        items[i].classList.toggle('e360x-hot', i === k && x !== null);
      }
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
    // Rê vào 1 SV: làm nổi đường nối + các bạn cùng nhóm, mờ các nhóm khác
    function linkHl(g) {
      var svg = document.getElementById('e360x-dock-links'); g = g || '';
      if (box.dataset.e360xHl === g) return; box.dataset.e360xHl = g;
      if (svg) { svg.classList.toggle('has-hl', !!g); [].forEach.call(svg.children, function (x) { x.classList.toggle('is-hl', x.getAttribute('data-g') === g); }); }
      box.querySelectorAll('a.circle').forEach(function (it) { it.classList.toggle('e360x-mate', !!g && it.dataset.e360xG === g); });
    }
    function showPeek(a) {
      if (current === a) return;
      current = a;
      var n = parseInt((a.getAttribute('data-no') || a.textContent).trim(), 10);
      var tr = rowForPc(n);
      if (!tr) { peek.classList.remove('is-on'); return; }
      var img = tr.querySelector('.imgAvatar');
      var src = img && img.naturalWidth ? img.currentSrc || img.src : '';
      peek.classList.toggle('no-img', !src);
      if (src) pImg.src = src; else pImg.removeAttribute('src');
      var name = (tr.children[3] && tr.children[3].innerText || '').trim();
      var mssv = ((tr.children[2] && tr.children[2].textContent || '').match(/[A-Za-z]{2}\d+/) || [''])[0];
      var score = (tr.children[9] && tr.children[9].innerText.match(/ASM\s*:\s*([^\s🔄]+)/i) || [])[1] || 'N/A';
      var att = tr.querySelector('.e360x-opt.is-on[data-k]:not([data-k=note]):not([data-k=clear])');
      pName.textContent = name;
      pMeta.innerHTML = '';
      var m1 = document.createElement('span'); m1.textContent = 'Máy ' + n + ' · ' + mssv;
      var m2 = document.createElement('b'); m2.textContent = 'Điểm: ' + score;
      m2.className = score === 'N/A' ? 'pk-na' : 'pk-ok';
      pMeta.appendChild(m1); pMeta.appendChild(m2);
      var sign = (a.getAttribute('data-title') || '').match(/Ký\s*(\d+)\s*\/\s*(\d+)/);
      if (sign) { var m4 = document.createElement('span'); m4.className = 'pk-sign' + (sign[1] === '0' ? ' pk-nosign' : ''); m4.textContent = 'Ký ' + sign[1] + '/' + sign[2]; pMeta.appendChild(m4); }
      if (att) { var m3 = document.createElement('i'); m3.textContent = att.textContent.trim(); m3.className = 'pk-att pk-' + att.dataset.k; pMeta.appendChild(m3); }
      var r = a.getBoundingClientRect();
      var left = Math.min(window.innerWidth - 190, Math.max(10, r.left + r.width / 2 - 90));
      peek.style.left = left + 'px';
      peek.style.top = (r.bottom + 14) + 'px';
      peek.classList.add('is-on');
    }
    box.addEventListener('mousemove', function (e) {
      mx = e.clientX; schedule();
      var a = e.target.closest && e.target.closest('a.circle');
      if (a) showPeek(a);
      else { current = null; peek.classList.remove('is-on'); }
      linkHl(a && a.dataset.e360xG);
    });
    box.addEventListener('mouseleave', function () {
      mx = null; current = null; schedule(); linkHl('');
      peek.classList.remove('is-on');
    });
    // Màn hình cảm ứng (tablet): chạm giữ rồi trượt ngón tay dọc dãy số -> phóng to + xem nhanh như rê chuột;
    // nhấc tay thì 1,5 giây sau tự ẩn. Chạm nhanh vẫn hoạt động như bấm bình thường.
    var touching = false, hideT = 0;
    function touchAt(e) {
      clearTimeout(hideT);
      mx = e.clientX; schedule();
      var el = document.elementFromPoint(e.clientX, e.clientY);
      var a = el && el.closest && el.closest('#number-pc-container a.circle');
      if (a) showPeek(a);
    }
    function touchEnd() {
      if (!touching) return;
      touching = false;
      hideT = setTimeout(function () { mx = null; current = null; schedule(); peek.classList.remove('is-on'); }, 1500);
    }
    box.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      touching = true;
      if (box.hasPointerCapture && box.hasPointerCapture(e.pointerId)) box.releasePointerCapture(e.pointerId);
      touchAt(e);
    });
    box.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse' && touching) touchAt(e); });
    box.addEventListener('pointerup', touchEnd);
    box.addEventListener('pointercancel', touchEnd);
    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' && !box.contains(e.target) && peek.classList.contains('is-on')) { clearTimeout(hideT); mx = null; current = null; schedule(); peek.classList.remove('is-on'); }
    }, true);
    // Bấm số máy: trang trượt tới sinh viên đó -> khi trượt xong, ảnh + tên nổi lên nhẹ một chút để dễ nhận ra
    box.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a.circle');
      if (!a) return;
      var tr = rowForPc(parseInt((a.getAttribute('data-no') || a.textContent).trim(), 10));
      if (!tr) return;
      // Tự trượt để sinh viên nằm GIỮA phần nhìn thấy (trừ thanh tiêu đề cố định ở trên)
      e.preventDefault();
      var hb = Math.max(0, box.getBoundingClientRect().bottom);
      var r = tr.getBoundingClientRect();
      var top = window.scrollY + r.top - hb - (window.innerHeight - hb - r.height) / 2;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      flashRowAfterScroll(tr);
    });
    var dmT = 0;
    new MutationObserver(function () { items = []; clearTimeout(dmT); dmT = setTimeout(dockMarks, 60); }).observe(box, { childList: true });
    // trang chỉ đổi thuộc tính ô (số bài ký trong data-title) -> cập nhật lại ngay
    new MutationObserver(function () { clearTimeout(dmT); dmT = setTimeout(dockMarks, 60); }).observe(box, { subtree: true, attributes: true, attributeFilter: ['data-title'] });
    window.addEventListener('resize', function () { clearTimeout(dmT); dmT = setTimeout(dockLinks, 120); });
  }

  function flashRowAfterScroll(tr) {
    var last = -1, still = 0, t0 = Date.now();
    function tick() {
      var y = tr.getBoundingClientRect().top;
      if (Math.abs(y - last) < 1) still++; else still = 0;
      last = y;
      if (still >= 4 || Date.now() - t0 > 2500) {   // đứng yên ~4 khung hình = đã trượt xong
        // Phóng to CHỮ tên (bọc trong span), không phóng cả ô -> nền ô không bị lòi ra ngoài dòng
        var td = tr.children[3];
        if (td && !td.querySelector('.e360x-nm')) {
          var sp = document.createElement('span'); sp.className = 'e360x-nm';
          while (td.firstChild) sp.appendChild(td.firstChild);
          td.appendChild(sp);
        }
        tr.classList.remove('e360x-flash'); void tr.offsetWidth;
        tr.classList.add('e360x-flash');
        clearTimeout(tr._e360xFlash);
        tr._e360xFlash = setTimeout(function () { tr.classList.remove('e360x-flash'); }, 2600);
        return;
      }
      requestAnimationFrame(tick);
    }
    setTimeout(function () { requestAnimationFrame(tick); }, 80);
  }

  // ===== Mọi trang: hộp thông báo/xác nhận đang mở -> Enter = đồng ý (nút chính), Esc = hủy/đóng =====
  function setupModalKeys() {
    window.addEventListener('keydown', function (e) {
      if ((e.key !== 'Enter' && e.key !== 'Escape') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.isComposing) return;
      var modals = visibleModals();
      if (!modals.length) return;
      var top = modals[modals.length - 1];
      // Đang gõ trong ô nhập của chính hộp đó (form) thì để Enter hoạt động bình thường
      var a = document.activeElement;
      if (e.key === 'Enter' && a && top.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|number|search|email|tel|password)?$/i.test(a.type)) || a.isContentEditable)) return;
      var btn = e.key === 'Enter'
        ? top.querySelector('[data-role=ok], .modal-footer .btn-primary, .modal-footer .btn-success, .modal-footer .btn-danger')
        : top.querySelector('[data-role=cancel], [data-role=close], [data-dismiss=modal], .modal-header .close');
      if (!btn) return;
      e.preventDefault(); e.stopImmediatePropagation();
      btn.click();
    }, true);
  }

  function init() {
    setupModalKeys();
    setupSkin();
    if (/\/InputScore/i.test(location.pathname)) setupScoreHotkeys();
    retryBrokenNow();
    window.addEventListener('load', retryBrokenNow);
    if (EMBED) return; // trong panel: chỉ cần CSS
    hookInputScore();
    setFavicon();
    if (document.getElementById('checkInTable') || /\/proctor\/checkin/i.test(location.pathname)) { if (window === window.top) setTimeout(function () { try { warmStart(); } catch (e) { } }, 1500); }
    document.addEventListener('change', function (e) {
      if (e.target && e.target.type === 'radio') {
        var tr = e.target.closest('#checkInTable tbody tr');
        if (tr) markRow(tr);
      }
    });
    setupDock();
    setupLangToggle();
    setupPicker();
    setupRanking();
    setupNoteSuggest();
    setupGroups();
    setupCheckinInfo();
    nsScopeCa();
    setupDefaults();
    // Nút ngôn ngữ + màu sắc chuyển xuống cột trái, cùng hàng với Đăng xuất
    (function () {
      var sw = document.querySelector('.main-header .logo-lang-switch');
      var lo = document.querySelector('.sidebar-menu a[href*="Logout"]');
      if (!sw || !lo || document.getElementById('e360x-tools')) return;
      var li = lo.parentElement; li.id = 'e360x-tools'; li.appendChild(sw);   // cùng hàng với Đăng xuất
    })();
    setupScrollBottom();
    setupAvatarView();
    // Nhấn logo trường → về trang chủ (Ca thi)
    document.addEventListener('click', function (e) {
      var img = e.target.closest && e.target.closest('.main-header .logo-img, .main-header .logo-mini img');
      if (img && !(e.ctrlKey || e.metaKey)) location.href = '/Proctor/Index';
      else if (img) window.open('/Proctor/Index', '_blank');
    });
    setupColToggles();
    showExtVersion();
    translateVi();
    var trT = 0;
    new MutationObserver(function () { clearTimeout(trT); trT = setTimeout(translateVi, 80); }).observe(document.body, { childList: true, subtree: true });
    if (/ProctorRequest/i.test(location.pathname)) {
      setupRequestPage();
      var rf = document.querySelector('section.content .box-footer');
      if (rf && !rf.dataset.e360xReq) rf.dataset.e360xReq = '0';   // không sắp xếp được thì hiện lại phần gốc
    }
    if (/\/Proctor\/(Index)?\/?$/i.test(location.pathname)) setupPlanCols();
    if (/\/Proctor\/Schedule/i.test(location.pathname)) {
      setupSchedulePage();
      if (!document.getElementById('e360x-sched')) root.classList.remove('e360x-sched-page');
    }
    setupStatusFilter();
    if (gtHooks.length) setupGt();
    var hdr = document.querySelector('.content-header-big');
    if (hdr && window.ResizeObserver) new ResizeObserver(measureHeader).observe(hdr);
    if (document.getElementById('checkInTable') || /\/proctor\/checkin/i.test(location.pathname)) {
      var clT = 0, relock = function () { clearTimeout(clT); clT = setTimeout(colLock, 150); };
      window.addEventListener('resize', relock);
      new MutationObserver(function () { if (colSt) relock(); }).observe(root, { attributes: true, attributeFilter: ['class'] });
      (function watchT(n) { var t = document.getElementById('checkInTable'); if (t) new MutationObserver(relock).observe(t, { attributes: true, attributeFilter: ['class'] }); else if (n < 50) setTimeout(function () { watchT(n + 1); }, 200); })(0);
    }
    measureHeader();

    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'e360x-toggle';
    btn.addEventListener('click', toggle);
    document.body.appendChild(btn);
    updateBtn();
    setupUpdater();

    document.addEventListener('keydown', function (e) {
      if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.key === 't' || e.key === 'T')) { e.preventDefault(); toggle(); }
    });

    processAll();
    var queue = new Set(), scheduled = false;
    function flush() {
      scheduled = false;
      var rows = Array.from(queue); queue.clear();
      rows.forEach(function (tr) { if (tr.isConnected) processRow(tr); });
      soonRun();
      bootDone();
    }
    // main.js sửa tại chỗ phần có id trong ô (ký/điểm/lựa chọn) -> trang trí lại dòng đó
    document.addEventListener('e360x-patched', function (e) {
      var tr = e.target.closest && e.target.closest('tr'); if (tr) { queue.add(tr); if (!scheduled) { scheduled = true; requestAnimationFrame(flush); } }
    });
    new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var rec = recs[i], tg = rec.target;
        if (tg.closest && tg.closest('#e360x-panel, #e360x-toggle, .checkin-window-panel')) continue;
        var tr = tg.closest && tg.closest('tr');
        if (tr) queue.add(tr);
        rec.addedNodes.forEach(function (n) {
          if (n.nodeType !== 1) return;
          if (n.tagName === 'TR') queue.add(n);
          else if (n.tagName === 'TABLE' || n.tagName === 'TBODY' || n.firstElementChild) {
            n.querySelectorAll('tbody > tr').forEach(function (r) { queue.add(r); });
          }
        });
      }
      if (queue.size && !scheduled) { scheduled = true; requestAnimationFrame(flush); }
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
