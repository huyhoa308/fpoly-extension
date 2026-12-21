// Trên gv.poly.edu.vn/admin: đọc bảng "Lịch thi 7 ngày tới" (Giám thị / Giám thị 2), lưu để trang e360 hiện tên giám thị coi cùng
(function () {
  function key(d, cls, room, ca) {
    return [d, cls, room, ca].map(function (s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); }).join('|');
  }
  function run() {
    var t = [].filter.call(document.querySelectorAll('table'), function (x) { return x.tHead && /Giám thị 2/.test(x.tHead.textContent); })[0];
    if (!t || !t.tBodies[0]) return false;
    var map = {}, me = '';
    [].forEach.call(t.tBodies[0].rows, function (tr) {
      var c = tr.cells; if (c.length < 9) return;
      var a = c[7].textContent.trim(), b = c[8].textContent.trim();
      var mine = c[7].querySelector('.text-info') ? 1 : c[8].querySelector('.text-info') ? 2 : 0;
      if (mine === 1) me = a; else if (mine === 2) me = b;
      map[key(c[1].textContent.trim(), c[2].textContent, c[4].textContent, c[6].textContent)] = [a, b];
    });
    chrome.storage.local.get('e360x-gt', function (r) {
      var old = (r && r['e360x-gt'] && r['e360x-gt'].map) || {}, lim = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
      Object.keys(old).forEach(function (k) { if (!(k in map) && k.slice(0, 10) >= lim && Array.isArray(old[k])) map[k] = old[k]; });
      chrome.storage.local.set({ 'e360x-gt': { ts: Date.now(), me: me, map: map, v: 2 } }, function () {
        try { chrome.runtime.sendMessage({ type: 'e360x-gt-done' }); } catch (e) { }
      });
    });
    return true;
  }
  if (!run()) { var n = 0, iv = setInterval(function () { if (run() || ++n > 20) clearInterval(iv); }, 500); }
})();
