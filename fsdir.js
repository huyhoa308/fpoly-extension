// Thư mục lưu file do người dùng tự chọn (File System Access), nhớ qua các lần mở trong IndexedDB.
const FSDIR = (() => {
  const db = () => new Promise((res, rej) => {
    const r = indexedDB.open('tlgv', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  async function get() {
    const d = await db();
    return new Promise(res => { const q = d.transaction('kv').objectStore('kv').get('root'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
  }
  async function set(h) {
    const d = await db();
    return new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(h, 'root'); t.oncomplete = res; });
  }
  async function choose() {
    const h = await showDirectoryPicker({ id: 'tlgv-root', mode: 'readwrite' });
    await set(h);
    return h;
  }
  // Thư mục đã chọn còn tồn tại không (có thể đã bị xóa, đổi tên, hoặc rút ổ đĩa)
  async function check(h) {
    try { for await (const k of h.keys()) { void k; break; } } catch (e) {
      const err = new Error('Không tìm thấy thư mục "' + h.name + '" (có thể đã bị xóa hoặc đổi tên). Vào ⚙ Cài đặt → 📁 Chọn thư mục… để chọn lại.');
      err.missing = true; throw err;
    }
  }
  // Lấy thư mục gốc có quyền ghi; chưa chọn thì hỏi chọn (phải gọi từ một cú bấm)
  async function root(askIfMissing) {
    let h = await get();
    if (!h) return askIfMissing ? choose() : null;
    if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted' &&
      (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return null;
    await check(h);
    return h;
  }
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120) || '_';
  async function dir(base, parts) {
    let d = base;
    for (const p of parts) d = await d.getDirectoryHandle(safe(p), { create: true });
    return d;
  }
  async function exists(d, name) { try { await d.getFileHandle(name); return true; } catch (e) { return false; } }
  async function write(d, name, data) {
    const f = await d.getFileHandle(name, { create: true });
    const w = await f.createWritable(); await w.write(data); await w.close();
  }
  // Lưu một file (Blob) vào thư mục đã chọn; chưa chọn thì tải về như bình thường
  async function saveOrDownload(parts, name, blob) {
    const r = await root(false).catch(e => { if (e.missing) alert(e.message + '\n\nLần này file được tải về thư mục Downloads.'); return null; });
    if (r) { await write(await dir(r, parts), safe(name), blob); return (r.name + '/' + parts.map(safe).join('/') + '/' + safe(name)); }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return '';
  }
  return { get, choose, check, root, dir, exists, write, safe, saveOrDownload };
})();
