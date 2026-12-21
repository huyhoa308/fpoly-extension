// Tự đăng nhập gv.poly bằng phiên Google sẵn có: chọn lại cơ sở đã dùng lần trước rồi bấm nút "Google".
// Không lưu hay điền mật khẩu. Bên Google vẫn do trình duyệt/người dùng xử lý như khi bấm tay.
(() => {
  const form = document.querySelector('form[action*="/dang-nhap"]');
  const sel = form && form.querySelector('select[name="campus_id"]');
  const btn = form && form.querySelector('#btn_login_google');
  if (!sel || !btn) return;

  // Ghi nhớ cơ sở mỗi khi người dùng tự bấm đăng nhập
  btn.addEventListener('click', (e) => {
    if (e.isTrusted && sel.value) chrome.storage.local.set({ loginCampus: sel.value });
  }, true);

  chrome.storage.local.get(['loginCampus', 'loginTry']).then(({ loginCampus, loginTry }) => {
    if (!loginCampus || ![...sel.options].some(o => o.value === loginCampus)) return;   // chưa biết cơ sở: chờ người dùng đăng nhập tay lần đầu
    sel.value = loginCampus;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    // Chống lặp: vừa thử trong 3 phút mà vẫn quay về trang đăng nhập thì để người dùng tự làm
    if (loginTry && Date.now() - loginTry < 180000) return;

    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:99999;background:#f27024;color:#fff;font:600 14px system-ui,Segoe UI,sans-serif;padding:10px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.2)';
    bar.textContent = 'Trợ lý GV Poly: đang tự đăng nhập… ';
    const stop = document.createElement('a');
    stop.textContent = 'Huỷ'; stop.href = '#'; stop.style.cssText = 'color:#fff;text-decoration:underline;margin-left:6px';
    bar.append(stop);
    document.body.append(bar);

    const t = setTimeout(async () => {
      await chrome.storage.local.set({ loginTry: Date.now() });
      btn.click();
    }, 1500);
    stop.onclick = (e) => { e.preventDefault(); clearTimeout(t); bar.remove(); };
  });
})();
