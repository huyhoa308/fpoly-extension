// Chạy trong trang (world MAIN) để thay hàm RefreshData của trang Điểm danh/Nộp bài.
// Trang gốc: mỗi lần chọn Có mặt/Vắng... là xóa cả bảng (destroy) rồi tải lại -> màn hình nháy, ảnh/nhóm/nhận xét dựng lại.
// Ở đây: lấy dữ liệu mới ngầm, chỉ cập nhật những dòng có giá trị đổi; có gì bất thường thì dùng lại cách cũ của trang.
(function () {
  if (!/\/Proctor\/Checkin/i.test(location.pathname)) return;
  var tries = 0;
  (function hook() {
    var $ = window.jQuery;
    if (typeof window.RefreshData !== 'function' || !$ || !$.fn || !$.fn.dataTable) {
      if (++tries < 100) setTimeout(hook, 100);
      return;
    }
    if (window.RefreshData.e360x) return;
    var orig = window.RefreshData;
    var VOL = /image|avatar/i;   // link ảnh đổi mỗi lần tải (timestamp/checksum): không tính là thay đổi
    function sig(d) {
      var o = {};
      Object.keys(d || {}).sort().forEach(function (k) { if (!VOL.test(k)) o[k] = d[k]; });
      return JSON.stringify(o);
    }
    function soft(silent) {
      var fb = silent ? function () {} : orig;   // tự làm mới ngầm: lệch dữ liệu thì bỏ qua, không tải lại cả bảng
      var dt = $('#checkInTable').DataTable();
      var s = dt.settings()[0], aj = s && s.ajax;
      var params = dt.ajax.params && dt.ajax.params();
      if (!aj || !aj.url || !params) return fb();
      var token = $('input[name="__RequestVerificationToken"]', $('#__AjaxAntiForgeryForm')).val();
      var f1 = document.getElementById('CheckInOutFilter'), f2 = document.getElementById('CheckInStatus');
      var data = $.extend({}, params, {
        checkInOutFilter: f1 ? f1.value : '', checkInStatus: f2 ? f2.value : -1, __RequestVerificationToken: token
      });
      $.ajax({ type: 'POST', url: aj.url, data: data, dataType: 'json' }).done(function (json) {
        var list = json && json.data;
        if (!Array.isArray(list)) return fb();
        var rows = dt.rows(), cur = {};
        rows.every(function () { var d = this.data(); if (d) cur[d.ID] = this; });
        if (list.length !== rows.count() || list.some(function (d) { return !cur[d.ID]; })) return fb();
        try { if (typeof window.updateCheckInMeta === 'function') window.updateCheckInMeta(json); } catch (e) {}
        list.forEach(function (d) {
          var r = cur[d.ID], old = r.data();
          if (sig(old) === sig(d)) return;
          // giữ link ảnh cũ để không tải lại ảnh
          Object.keys(d).forEach(function (k) { if (VOL.test(k) && old[k] != null) d[k] = old[k]; });
          patchRow(dt, s, r, d);
        });
        if (!silent) $('.divProcessing').hide();
      }).fail(function () { fb(); });
    }
    // Chỉ thay nội dung những ô có kết quả hiển thị khác (ảnh, nút, nhận xét ở ô khác giữ nguyên -> không chớp)
    function patchRow(dt, s, r, d) {
      var idx = r.index(), ao = s.aoData[idx], tr = r.node();
      if (!ao || !tr) return r.data(d);
      var n = s.aoColumns.length, before = [], i;
      for (i = 0; i < n; i++) before.push(String(dt.cell(idx, i).render('display')));
      ao._aData = d; ao._aSortData = null; ao._aFilterData = null; ao._sFilterRow = null;
      for (i = 0; i < n; i++) {
        var h = String(dt.cell(idx, i).render('display'));
        if (h === before[i]) continue;
        var td = dt.cell(idx, i).node(); if (td && !patchCell(td, before[i], h)) td.innerHTML = h;
      }
      try { if (typeof window.syncCheckInRowBackground === 'function') window.syncCheckInRowBackground(tr, d); } catch (e) {}
    }
    // Ô chỉ khác ở phần có id (ký, điểm, ghi chú, lựa chọn...): sửa đúng phần đó tại chỗ,
    // giữ nguyên phần tiện ích đã trang trí (ảnh, ô nhóm, khen/chê) -> không dựng lại cả ô.
    function frag(h) { var d = document.createElement('div'); d.innerHTML = h; return d; }
    function idEls(root) {   // phần tử có id ngoài cùng (không nằm trong phần tử có id khác)
      return [].filter.call(root.querySelectorAll('[id]'), function (e) { var p = e.parentElement; while (p && p !== root) { if (p.id) return false; p = p.parentElement; } return true; });
    }
    function patchCell(td, oldH, newH) {
      if (!td.querySelector('[class*="e360x"]')) return false;   // ô chưa trang trí: thay cả ô như cũ
      var a = frag(oldH), b = frag(newH), ea = idEls(a), eb = idEls(b);
      if (ea.length !== eb.length || !eb.length) return false;
      var pairs = [];
      for (var k = 0; k < eb.length; k++) {
        if (ea[k].id !== eb[k].id || ea[k].tagName !== eb[k].tagName) return false;
        if (ea[k].outerHTML === eb[k].outerHTML) continue;
        if (eb[k].tagName === 'TEXTAREA' || eb[k].querySelector('textarea')) return false;   // ô nhận xét đổi: để dựng lại (khen/chê đọc lại từ đầu)
        var live = td.querySelector('#' + CSS.escape(eb[k].id));
        if (!live || live.tagName !== eb[k].tagName) return false;
        pairs.push([live, eb[k]]);
      }
      // phần còn lại (ngoài các phần có id) phải giống hệt
      ea.forEach(function (e) { e.replaceWith(document.createElement('x-id')); });
      eb.forEach(function (e) { e.replaceWith(document.createElement('x-id')); });
      if (a.innerHTML !== b.innerHTML) return false;
      pairs.forEach(function (p) {
        var live = p[0], ne = p[1];
        [].forEach.call(ne.attributes, function (at) {
          if (at.name === 'class') {
            var keep = live.className.split(/\s+/).filter(function (c) { return /^e360x-/.test(c); });
            var cls = (at.value + ' ' + keep.join(' ')).trim();
            if (live.className !== cls) live.className = cls;
          } else if (live.getAttribute(at.name) !== at.value) live.setAttribute(at.name, at.value);
        });
        [].slice.call(live.attributes).forEach(function (at) {
          if (!ne.hasAttribute(at.name) && !/^(data-e360x|class$)/.test(at.name)) live.removeAttribute(at.name);
        });
        if (live.tagName === 'INPUT') { live.checked = ne.hasAttribute('checked'); if (ne.hasAttribute('value') && live !== document.activeElement) live.value = ne.getAttribute('value'); }
        else if (live.innerHTML !== ne.innerHTML) live.innerHTML = ne.innerHTML;
      });
      if (pairs.length) td.dispatchEvent(new CustomEvent('e360x-patched', { bubbles: true }));   // báo tiện ích trang trí lại dòng
      return true;
    }
    window.RefreshData = function () {
      try { soft(); } catch (e) { orig(); }
    };
    window.RefreshData.e360x = true;

    // Tự cập nhật ngầm mỗi 15 giây (chỉ đọc): nhóm, nhận xét, điểm... GT kia vừa lưu hiện ra mà không cần F5.
    // Bỏ qua khi tab ẩn, tiện ích tắt, đang gõ, đang mở hộp thoại/panel hoặc đang kéo thả.
    setInterval(function () {
      var root = document.documentElement, a = document.activeElement;
      if (document.hidden || !root.classList.contains('e360x-on')) return;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox') return;
      if (document.querySelector('.modal.in, #e360x-panel.is-open, .pk-it.is-drag, .divProcessing:not([style*="none"])')) return;
      try { soft(true); } catch (e) {}
    }, 15000);

    // Dãy số máy: trang xóa và dựng lại toàn bộ (html) mỗi lần làm mới -> ô số chớp trắng.
    // Ở đây: lấy HTML trang định dựng, so với ô hiện có, chỉ đổi thuộc tính/nội dung ô nào khác (giữ lớp e360x-* của tiện ích).
    (function hookCircles(n) {
      if (typeof window.renderNumberCircles !== 'function') { if (n < 100) setTimeout(function () { hookCircles(n + 1); }, 100); return; }
      if (window.renderNumberCircles.e360x) return;
      var origR = window.renderNumberCircles;
      function keyOf(el) { return el.getAttribute('data-no') || el.textContent.trim(); }
      function morph(box, html) {
        var tmp = document.createElement('div'); tmp.innerHTML = html;
        var nw = [].slice.call(tmp.children), old = [].slice.call(box.children), byKey = {};
        // so theo số máy (không theo vị trí): tiện ích có thể xếp lại thứ tự ô theo nhóm
        old.forEach(function (e) { byKey[e.tagName + '#' + keyOf(e)] = e; });
        if (nw.length !== old.length || nw.some(function (e) { return !byKey[e.tagName + '#' + keyOf(e)]; })) return false;   // khác danh sách: để trang dựng lại như cũ
        nw.forEach(function (ne) {
          var oe = byKey[ne.tagName + '#' + keyOf(ne)];
          [].forEach.call(ne.attributes, function (at) {
            if (at.name === 'class') {
              var keep = oe.className.split(/\s+/).filter(function (c) { return /^e360x-/.test(c) || c === 'active'; });
              var cls = (at.value + ' ' + keep.join(' ')).trim().split(/\s+/).filter(function (c, k, a) { return c && a.indexOf(c) === k; }).join(' ');
              if (oe.className !== cls) oe.className = cls;
            } else if (at.name === 'style') {
              // style có cả biến CSS của tiện ích (--grp-c, transform): chỉ đổi từng thuộc tính của trang, không ghi đè cả chuỗi
              for (var si = 0; si < ne.style.length; si++) {
                var pn = ne.style[si], pv = ne.style.getPropertyValue(pn), pr = ne.style.getPropertyPriority(pn);
                if (oe.style.getPropertyValue(pn) !== pv || oe.style.getPropertyPriority(pn) !== pr) oe.style.setProperty(pn, pv, pr);
              }
            } else if (oe.getAttribute(at.name) !== at.value) oe.setAttribute(at.name, at.value);
          });
          [].slice.call(oe.attributes).forEach(function (at) {
            if (!ne.hasAttribute(at.name) && !/^(data-e360x|aria-label|class$|style$)/.test(at.name)) oe.removeAttribute(at.name);
          });
          if (oe.innerHTML !== ne.innerHTML) oe.innerHTML = ne.innerHTML;
        });
        return true;
      }
      window.renderNumberCircles = function (data) {
        var box = document.getElementById('number-pc-container'), $ = window.jQuery;
        if (!box || !box.children.length || !$) return origR.apply(this, arguments);
        var realHtml = $.fn.html, captured = null;
        $.fn.html = function (v) {
          if (arguments.length && this.length === 1 && this[0] === box && typeof v === 'string') { captured = v; return this; }
          return realHtml.apply(this, arguments);
        };
        var res;
        try { res = origR.apply(this, arguments); } finally { $.fn.html = realHtml; }
        var ok = false;
        if (captured !== null) { try { ok = morph(box, captured); } catch (e) { ok = false; } }
        return ok || captured === null ? res : origR.apply(this, arguments);
      };
      window.renderNumberCircles.e360x = true;
    })(0);
    var btn = document.getElementById('btnCheckInOutFilter');
    if (btn) btn.onclick = function () { orig(); };   // đổi bộ lọc thì vẫn tải lại cả bảng như cũ
  })();
})();
