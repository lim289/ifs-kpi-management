# Kế hoạch phát triển IFS KPI
Cập nhật 30/12/2026 — v0.4.0. Mục tiêu: hệ thống KPI cấp viện, quản lý theo năm; không phát sinh chi phí mới.

## Hoàn thành
- [x] Dashboard và cấu trúc 77 KPI/6 đơn vị (public demo dùng dữ liệu giả lập).
- [x] Worker + D1, phân quyền tại máy chủ, append-only audit và lịch sử lũy kế.
- [x] Owner qua định danh đã xác thực; Dev/Viện/Đơn vị có tên đăng nhập do quản trị cấp.
- [x] Owner/Dev/Viện báo cáo, nộp minh chứng, nhận xét, yêu cầu bổ sung; đơn vị đọc tất cả KPI, ghi và truy cập tệp trong đơn vị mình.
- [x] Google Drive OAuth scope drive.file, credential mã hóa, xác minh đúng tài khoản, tạo thư mục gốc và health check.
- [x] 11/11 kiểm thử tự động, build thành công; QA live KPI riêng, trở về 77 KPI.

## Nghiệm thu trước khi mở cho Viện
- [ ] Tệp test phi nhạy cảm: upload thật một/nhiều tệp, lưu đúng thư mục, tải xuống và đối chiếu size/hash; kiểm tra sai đơn vị.
- [ ] Kiểm thử live tài khoản riêng Dev/Viện/đơn vị, logout, reset, lock, thu hồi session và truy cập ngoài allowlist.
- [ ] Chốt cổng đăng nhập/site audience với Owner; chưa mở public hệ thống đang chạy.
- [ ] Kiểm tra file CSV tải xuống, bổ sung XLSX nếu cần.
- [ ] Rà KPI chưa định lượng, công thức và quy trình báo cáo; theo dõi quota/tải, phân trang.
- [ ] Backup DB và Drive, khôi phục thử, chính sách lưu giữ/bàn giao hợp lệ. File Drive không bất biến tuyệt đối với chủ sở hữu/admin.
- [ ] Hướng dẫn sử dụng, tạo tài khoản chính thức sau nghiệm thu.
- [ ] Chốt chi phí/hạn mức hosting trước khi mở chính thức. Không bật billing, trial trả phí, VM, Cloud SQL, Cloud Storage hoặc dịch vụ trả phí. Nếu hạn mức hết, dừng và chọn phương án miễn phí được phê duyệt.

## Quy tắc source control
Public repository chỉ lưu mã nguồn, migration, test, tài liệu, demo catalog và cấu hình mẫu. Không commit thông tin nội bộ/secret/backup dữ liệu. Source thực tế trên hosting có catalog được phép sử dụng và runtime secrets riêng; không dùng public demo để ghi đè production. Mọi thay đổi có commit/changelog, test trước triển khai.


## Cập nhật v0.5.1
- Tự đặt/đặt lại mật khẩu: hoàn tất; 12/12 kiểm thử tự động đạt.
- Drive live: nộp và đọc lại 2 tệp thử đạt.
- Đăng nhập Dev/Viện/đơn vị live, kiểm tra hiển thị chức năng theo vai trò; chặn cập nhật chéo, đổi/reset mật khẩu, khóa tài khoản QA: đạt.
- KPI test đã lưu trữ. 77 chỉ tiêu chính thức được giữ nguyên.
- Cổng truy cập hosting vẫn riêng tư. Cần Owner duyệt phương án cho các đơn vị truy cập thực tế, thử mọi vai trò ngoài allowlist, backup/restore và tệp lớn; không mở ra ngoài lúc nghiệm thu.

## Cập nhật v0.6.0
- Hoàn tất tên đăng nhập @ và dấu chấm; tự đồng bộ 30 giây và cảnh báo kết quả cũ.
- Đã kiểm thử khôi phục DB độc lập; 2 bản sao mã hóa thật đã lưu Drive và kiểm chứng.
- Tệp gần giới hạn 19 MiB nộp/đọc lại đạt, 21 MiB bị từ chối. Kiểm thử hai vai trò chia sẻ dữ liệu QA trên Site.
- 77 KPI chính thức giữ nguyên; không cấp tài khoản chính thức. Cần chốt phương án mở quyền cổng hosting cho các đơn vị, kiểm tra tải CSV xuống đĩa ngoài kết nối hiện tại, phương án sao lưu độc lập tệp gốc/lịch sao lưu nếu cần.
