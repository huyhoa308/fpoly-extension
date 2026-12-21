// Chạy trong "thế giới" của chính trang gv.poly (world: MAIN) để tải dữ liệu y như trang tự tải
// (gọi từ vùng riêng của extension thì Cloudflare của trang trả 403).
// Chỉ nhận yêu cầu GET tới đường dẫn /teacher/... cùng trang; kết quả gửi lại cho sync.js qua postMessage.
(() => {
  if (window.top !== window || window.__ddPageFetch) return;
  window.__ddPageFetch = true;
  window.addEventListener('message', async (ev) => {
    const m = ev.data;
    if (ev.source !== window || !m || m.dd !== 'req' || typeof m.path !== 'string') return;
    if (!(m.path.startsWith('/teacher/') || m.path === '/admin')) return;
    const res = { dd: 'res', id: m.id };
    try {
      const r = await fetch(m.path, {
        credentials: 'include',
        headers: m.json ? { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json' } : {}
      });
      res.status = r.status;
      res.body = await r.text();
    } catch (e) {
      res.status = 0;
      res.error = String(e && e.message || e);
    }
    window.postMessage(res, location.origin);
  });
})();
