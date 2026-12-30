# IFS KPI — kế hoạch ổn định trước nghiệm thu
Ngày 30/12/2026. Quy tắc: 77 KPI nguồn năm 2027 không sửa/xóa, không nộp dữ liệu thử lên CSDL chính thức, không cấp tài khoản chính thức, không thay đổi audience, không kích hoạt dịch vụ tính phí. GitHub công khai chỉ chứa danh mục giả lập và mã nguồn chung; catalog thật và bí mật ở môi trường riêng.
 
## Giai đoạn 1 — bảo vệ dữ liệu, xác thực (v0.7.0)
- [x] Đối chiếu nguồn Excel trên môi trường riêng: 77 mục/6 đơn vị/84 tiêu chí; kiểm tra biên mục tiêu toàn catalog. Hai mục chưa định lượng giữ nguyên, không tự diễn giải; cần Viện chốt cách đo trước sử dụng.
- [x] Chặn sửa/lưu trữ KPI nguồn 2027 đối với cả Dev và Owner tại API, UI thông báo; vẫn cho phép báo cáo khi năm mở. Các năm sao chép/KPI mới vẫn quản trị được. Bản sao lưu phải khớp cả nội dung, mục tiêu, active và định danh KPI nguồn.
- [x] Bắt buộc lastReportId ở backend; chống ghi đè cũ, idempotency; API revision trả actorId; UI loại bỏ dữ liệu tab cũ khi tài khoản đã đổi/phiên hết hiệu lực. Header actor của UI là ràng buộc chống nhầm phiên, không phải xác thực.
- [x] Nhật ký đăng nhập local thành công/thất bại (trong hạn mức), đăng xuất và tải minh chứng; không ghi mật khẩu. Ẩn thông tin tài khoản Drive ở vai trò thường; file KPI đã lưu trữ chỉ admin đọc.
- [x] 15/15 kiểm thử trên CSDL SQLite riêng mô phỏng D1; import lại Excel khớp hoàn toàn. Không thay đổi CSDL thật.
- Phản biện: vẫn cần thử ingress xác thực Sites khi có phương án mở online được phép; login local chưa MFA, chưa tự đổi mật khẩu, log giới hạn 1.000 mục trên UI; không giả định audit xác định cá nhân khi chia sẻ account. Chưa nghiệm thu bên ngoài.

## Giai đoạn 2 — backup và vận hành (v0.8.0)
- [x] Kiểm SHA-256 nội dung trước tải; kiểm tra metadata lại trước ghi báo cáo; manifest theo trang, bản file theo UUID, công cụ verify-evidence.mjs đối chiếu trên ổ lưu độc lập. Kiểm thử khôi phục trên SQLite D1-compatible trống.
- [x] Cảnh báo bản sao quá 7 ngày, số câu lệnh khôi phục; có sẵn health/quota Drive. Kiểm thử giả lập upload gián đoạn rồi thử lại, file bị mất/thay nội dung, 6 đơn vị gửi đồng thời và retry xung đột; 17/17 test đạt.
- [ ] Thiết lập bản sao thực tế ở vị trí độc lập do Viện cho phép; lịch định kỳ chỉ nếu chắc chắn miễn phí. Không tạo thêm dịch vụ/không chuyển dữ liệu ra khỏi kho được phép.
- Phản biện: manifest theo trang là danh sách tại thời điểm xuất, cần sao lưu lúc ngừng cập nhật và đối chiếu tổng số; tải từng file không phải sao chép tự động. Snapshot vẫn giới hạn 4 MiB và 45 câu lệnh khôi phục, nay có cảnh báo rõ; không tuyên bố DR toàn diện. Chưa kiểm tra trên D1 thật riêng biệt, không ghi đè DB hiện tại.

## Giai đoạn 3 — nghiệp vụ và UX
- [ ] Báo cáo theo năm/đơn vị, phân biệt KPI đạt theo báo cáo với yêu cầu bổ sung; kiểm tra nội dung CSV.
- [ ] Nhân bản năm không sao chép báo cáo; quy trình nhập Excel, đối chiếu và công bố bản mới. Giao diện điện thoại và trải nghiệm lỗi mạng.

## Giai đoạn 4 — nghiệm thu
- [ ] Kiểm thử staging nhiều thiết bị, truy cập ngoài allowlist, kiểm tra không thể giả mạo identity/IDOR. Không mở chính thức trước khi cậu nghiệm thu.
- [ ] Tài liệu triển khai, phục hồi, bàn giao; nguồn và kế hoạch GitHub. Chính sách 0 đồng, kiểm tra quota. Chưa cấp tài khoản chính thức.
