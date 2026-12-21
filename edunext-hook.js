// Chạy trong trang EduNext (world MAIN): đọc lại dữ liệu JSON mà chính trang vừa tải về
// (môn, lớp, bài tập, bài nộp) rồi chuyển cho edunext.js. Không tự gọi máy chủ, không sửa gì.
(() => {
  if (window.__tlgvHook) return;
  window.__tlgvHook = 1;
  const WANT = /\/(class\/home\/lecturer|class\/list-class|assignment\/get-assignment-clr|submission\/get-submission)$/;
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, u) {
    try {
      const url = new URL(String(u), location.href);
      const path = url.hostname === 'edunext-gw.fpl.edu.vn' ? (url.pathname.split('/api/v1')[1] || '') : '';
      if (WANT.test(path)) {
        const q = Object.fromEntries(url.searchParams);
        this.addEventListener('load', () => {
          if (this.status !== 200) return;
          try { window.postMessage({ __tlgv: 'en', path, q, page: location.pathname + location.search, data: JSON.parse(this.responseText) }, location.origin); } catch (e) { }
        });
      }
    } catch (e) { }
    return open.apply(this, arguments);
  };
  // Chuyển trang trong ứng dụng (không tải lại) theo yêu cầu của edunext.js khi đang tự cập nhật
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__tlgv !== 'go') return;
    history.pushState({}, '', e.data.url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
})();
