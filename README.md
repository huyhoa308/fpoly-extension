# Trợ lý GV Poly

Tiện ích Chrome / Edge cho giảng viên FPT Polytechnic: điểm danh trên **gv.poly.edu.vn** và coi thi trên **e360.poly.edu.vn**. Hai phần bật/tắt riêng trong Cài đặt.

- Mỗi lần mở gv.poly là tự cập nhật điểm danh các lớp đang dạy
- Lọc sinh viên **đã quá / sắp quá / cảnh báo** theo % vắng và số buổi còn được nghỉ
- Nhắc điểm danh khi đến giờ dạy và khi sắp hết ca
- Xuất lịch dạy + coi thi ra file `.ics` (Google Calendar, Outlook), xuất CSV
- Trang coi thi e360 gọn: bảng nhập điểm trượt, phím tắt, lịch coi thi nhóm theo ngày, gom nhóm yêu cầu
- Nút **⬆ Cập nhật** một chạm khi có bản mới

👉 **Trang cài đặt:** https://huyhoa308.github.io/fpoly-extension/

## Cài đặt (Windows)

1. Tải [`CaiDat.bat`](https://huyhoa308.github.io/fpoly-extension/CaiDat.bat) và chạy (Windows cảnh báo thì chọn *More info → Run anyway*).
2. Trong trang `chrome://extensions` vừa mở: bật **Chế độ dành cho nhà phát triển**.
3. Bấm **Tải tiện ích đã giải nén**, dán đường dẫn (đã chép sẵn) bằng `Ctrl+V`, Enter, **Chọn thư mục**.

Đang dùng tiện ích coi thi e360 cũ: cài xong thì **Xoá** tiện ích cũ để không chạy trùng (tùy chỉnh giao diện e360 vẫn giữ).

Cài thủ công: tải [zip](https://codeload.github.com/huyhoa308/fpoly-extension/zip/refs/heads/main), giải nén ra thư mục cố định rồi làm bước 2–3.

## Riêng tư

Phần điểm danh chỉ **đọc** dữ liệu từ gv.poly.edu.vn bằng phiên đăng nhập của bạn và lưu trong trình duyệt trên máy bạn. Không có máy chủ trung gian.

## Phát hành bản mới

Tăng `version` trong `manifest.json` rồi đẩy lên nhánh `main`. Extension của mọi người tự thấy bản mới (kiểm tra 6 giờ/lần, hoặc bấm vào số phiên bản) và cập nhật bằng một chạm.

---
Phần coi thi e360 (thư mục `e360/`) dựa trên [E360 Proctor Theme](https://github.com/ngaymajahve093/e360-proctor-theme) của ngaymajahve093, dùng với sự đồng ý của tác giả.

Tiện ích không chính thức, không liên kết với FPT Polytechnic.
