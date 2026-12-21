// Bảng "Chọn tài khoản" của Google khi đăng nhập gv.poly: tự bấm tài khoản @fe.edu.vn.
// Chỉ chạy khi chính Trợ lý GV Poly vừa bấm đăng nhập (trong 2 phút) và trang đang đăng nhập vào gv.poly.
// Không đụng tới mật khẩu, mã xác minh hay màn hình cấp quyền: những bước đó để người dùng tự làm.
(() => {
  if (!location.href.includes('gv.poly.edu.vn')) return;
  chrome.storage.local.get('loginTry').then(({ loginTry }) => {
    if (!loginTry || Date.now() - loginTry > 120000) return;
    let n = 0;
    const iv = setInterval(() => {
      if (++n > 20) return clearInterval(iv);
      if (document.querySelector('input[type="password"]')) return clearInterval(iv);
      const acc = [...document.querySelectorAll('[data-identifier]')]
        .filter(e => /@fe\.edu\.vn$/i.test(e.getAttribute('data-identifier') || ''));
      if (acc.length !== 1) return;   // không có hoặc có nhiều tài khoản fe: để người dùng tự chọn
      clearInterval(iv);
      chrome.storage.local.remove('loginTry');
      acc[0].click();
    }, 500);
  });
})();
