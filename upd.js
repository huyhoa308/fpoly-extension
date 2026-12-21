// Nút phiên bản / cập nhật (dùng chung cho popup và trang báo cáo)
function setupUpdateButton(btn) {
  const show = (r) => {
    btn.hidden = false;
    btn.disabled = false;
    if (!r || r.error) {
      btn.classList.remove('new');
      btn.textContent = 'v' + chrome.runtime.getManifest().version;
      btn.title = (r && r.error) || 'Bấm để kiểm tra bản mới';
      return;
    }
    if (r.hasUpdate) {
      btn.classList.add('new');
      btn.textContent = '⬆ Cập nhật v' + r.latest;
      btn.title = 'Đang dùng v' + r.current + '. Bấm để tự tải bản mới nhất.';
    } else {
      btn.classList.remove('new');
      btn.textContent = 'v' + r.current;
      btn.title = 'Đang dùng bản mới nhất. Bấm để kiểm tra lại.';
    }
    btn.dataset.has = r.hasUpdate ? '1' : '';
  };

  btn.onclick = async () => {
    btn.disabled = true;
    if (btn.dataset.has) {
      btn.textContent = 'Đang cập nhật…';
      const r = await chrome.runtime.sendMessage({ type: 'doUpdate' });
      if (r && r.ok) { btn.textContent = '✓ Đã lên v' + r.version + ', đang tải lại…'; return; }
      btn.disabled = false;
      btn.textContent = '⬆ Thử lại';
      alert((r && r.error) || 'Cập nhật không thành công');
      return;
    }
    btn.textContent = 'Đang kiểm tra…';
    const r = await chrome.runtime.sendMessage({ type: 'checkUpdate', force: true });
    show(r);
    if (r && !r.error && !r.hasUpdate) {
      btn.textContent = '✓ Mới nhất v' + r.current;
      setTimeout(() => show(r), 2500);
    }
  };

  chrome.runtime.sendMessage({ type: 'checkUpdate' }).then(show, () => show(null));
}
